'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db/prisma';
import { requireOrganizationFeature } from '@/features/subscriptions/entitlements';
import { getDocumentStaffContext } from './document-access';
import { canManageJobs } from '@/lib/permissions/rbac';
import { localStorageProvider } from '@/lib/storage';
import { extractResumeText, type ExtractionResult } from '@/lib/ai/extract-text';
import { parseResumeWithAI, ResumeParserError, type ParsedResumeData } from '@/lib/ai/parse-resume';
import { scoreCandidateMatch, type MatchDetail, type JobRequirementInput } from '@/lib/ai/match-candidate';
import { resolveJobMatchRequirements } from '@/lib/ai/job-match-requirements';

/**
 * Parse a resume document using AI and store structured results.
 * Also scores the candidate against the job's requirements.
 *
 * Idempotent: re-parsing overwrites previous results for the same document.
 */
export async function parseResumeAction(
  documentId: string
): Promise<
  | { success: true; matchScore: number | null; skillsCount: number; analysis: ParsedResumeData & { matchScore: number | null; matchDetails: MatchDetail[]; parsedAt: string; parseError: null }; requirements: JobRequirementInput[] }
  | { error: string }
> {
  const user = await getDocumentStaffContext();
  if (!user || !canManageJobs(user)) {
    return { error: 'Unauthorized to parse resumes.' };
  }

  try { await requireOrganizationFeature(user.organizationId, 'aiResumeParsing'); }
  catch { return { error: 'AI resume parsing requires an active plan that includes this feature.' }; }

  // 1. Load document with tenant verification
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      application: {
        include: {
          job: {
            include: {
              structuredReqs: true,
            },
          },
        },
      },
    },
  });

  if (!document || !document.application) {
    return { error: 'Document not found or access denied.' };
  }

  // Multi-tenant check
  if (document.application.job.organizationId !== user.organizationId) {
    return { error: 'Document not found or access denied.' };
  }

  // 2. Read file from storage
  let fileBuffer: Buffer;
  try {
    const { buffer } = await localStorageProvider.get(document.storageKey);
    fileBuffer = buffer;
  } catch {
    return { error: 'Failed to read resume file from storage.' };
  }

  // 3. Extract text
  let extractionResult: ExtractionResult;
  try {
    extractionResult = await extractResumeText(fileBuffer, document.fileType);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unknown extraction error';
    return { error: `Failed to extract text from resume: ${message}` };
  }

  // CRITICAL: NEVER call Gemini if extraction did not succeed with usable text
  if (extractionResult.extractionStatus !== 'SUCCESS') {
    const errorCode = `TEXT_EXTRACTION_${extractionResult.extractionStatus}`;
    const userMessage =
      extractionResult.warning ||
      'Could not extract readable text from the resume.';

    // Store error in ParsedResume for audit/debugging
    await prisma.parsedResume.upsert({
      where: { documentId },
      create: {
        documentId,
        rawText: '',
        parseError: `${errorCode}: ${userMessage}`,
        skills: [],
        education: [],
        workExperience: [],
        certifications: [],
        languages: [],
      },
      update: {
        rawText: '',
        matchScore: null,
        matchDetails: [],
        parseError: `${errorCode}: ${userMessage}`,
      },
    });

    return { error: userMessage };
  }

  const rawText = extractionResult.text;

  // 4. Parse with AI
  let parsedData;
  try {
    parsedData = await parseResumeWithAI(rawText);
  } catch (err) {
    let errorCode = 'RESUME_PARSE_ERROR';
    let errorMessage = 'AI parsing failed. Please try again.';

    if (err instanceof ResumeParserError) {
      errorCode = err.code;
      errorMessage =
        err.code === 'GEMINI_API_ERROR'
          ? 'AI service is currently busy or experiencing high demand. Please try again in a moment.'
          : err.message;
    } else if (err instanceof Error) {
      errorMessage = err.message;
    }

    const logMessage = `${errorCode}: ${err instanceof Error ? err.message : String(err)}`;

    // Store the error for debugging
    await prisma.parsedResume.upsert({
      where: { documentId },
      create: {
        documentId,
        rawText,
        parseError: logMessage,
        skills: [],
        education: [],
        workExperience: [],
        certifications: [],
        languages: [],
      },
      update: {
        rawText,
        matchScore: null,
        matchDetails: [],
        parseError: logMessage,
      },
    });

    return { error: errorMessage };
  }

  // 5. Score against job requirements
  const requirements = resolveJobMatchRequirements(document.application.job);

  const matchResult = scoreCandidateMatch(parsedData, requirements, document.application.job.title);

  // 6. Upsert parsed resume record
  const parsedAt = new Date();
  const upsertData = {
    documentId,
    parsedAt,
    rawText,
    summary: parsedData.summary,
    skills: JSON.parse(JSON.stringify(parsedData.skills)) as unknown as
      | import('@prisma/client').Prisma.InputJsonValue,
    education: JSON.parse(JSON.stringify(parsedData.education)) as unknown as
      | import('@prisma/client').Prisma.InputJsonValue,
    workExperience: JSON.parse(
      JSON.stringify(parsedData.workExperience)
    ) as unknown as import('@prisma/client').Prisma.InputJsonValue,
    certifications: JSON.parse(
      JSON.stringify(parsedData.certifications)
    ) as unknown as import('@prisma/client').Prisma.InputJsonValue,
    languages: JSON.parse(JSON.stringify(parsedData.languages)) as unknown as
      | import('@prisma/client').Prisma.InputJsonValue,
    totalExperienceYears: parsedData.totalExperienceYears,
    matchScore: matchResult.matchScore,
    matchDetails: JSON.parse(
      JSON.stringify(matchResult.matchDetails)
    ) as unknown as import('@prisma/client').Prisma.InputJsonValue,
  };

  await prisma.parsedResume.upsert({
    where: { documentId },
    create: upsertData,
    update: { ...upsertData, parseError: null },
  });

  // 7. Revalidate
  revalidatePath(
    `/dashboard/hiring/applicants/${document.applicationId}`
  );

  return {
    success: true,
    matchScore: matchResult.matchScore,
    skillsCount: parsedData.skills.length,
    analysis: { ...parsedData, ...matchResult, parsedAt: parsedAt.toISOString(), parseError: null },
    requirements,
  };
}

