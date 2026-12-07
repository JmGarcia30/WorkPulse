import type { RequirementType } from '@prisma/client';
import type { ParsedResumeData } from './parse-resume';

export interface JobRequirementInput {
  id: string;
  name: string;
  type: RequirementType;
  description: string | null;
  isRequired: boolean;
}

export interface MatchDetail {
  requirementId: string;
  requirementName: string;
  requirementType: RequirementType;
  isRequired: boolean;
  matched: boolean;
  confidence: 'high' | 'medium' | 'low';
  evidence: string;
  evidenceVersion?: 2;
}

export interface MatchResult {
  matchScore: number | null; // null means no configured, assessable requirements
  matchDetails: MatchDetail[];
}

/** Match complete normalized words, not arbitrary substrings or generic partial overlap. */
function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

function containsPhrase(item: string, requirement: string): boolean {
  const haystack = normalize(item);
  const needle = normalize(requirement);
  return Boolean(needle && haystack && (' ' + haystack + ' ').includes(' ' + needle + ' '));
}

function fuzzyIncludes(items: string[], requirementName: string): {
  matched: boolean;
  evidence: string;
  confidence: 'high' | 'medium' | 'low';
} {
  const evidence = items.find(item => containsPhrase(item, requirementName));
  return evidence
    ? { matched: true, evidence, confidence: 'high' }
    : { matched: false, evidence: '', confidence: 'low' };
}

/**
 * Match a single SKILL requirement against parsed resume data.
 */
function matchSkillRequirement(
  parsed: ParsedResumeData,
  req: JobRequirementInput
): MatchDetail {
  const result = fuzzyIncludes(parsed.skills, req.name);

  return {
    requirementId: req.id,
    requirementName: req.name,
    requirementType: req.type,
    isRequired: req.isRequired,
    matched: result.matched,
    confidence: result.confidence,
    evidence: result.matched
      ? `Skill found: ${result.evidence}`
      : 'Skill not found in resume',
  };
}

/**
 * Match an EDUCATION requirement against parsed resume data.
 */
function matchEducationRequirement(
  parsed: ParsedResumeData,
  req: JobRequirementInput
): MatchDetail {
  const reqLower = normalize(req.name);
  for (const edu of parsed.education) {
    const degreeAndField = `${edu.degree} ${edu.fieldOfStudy}`;
    // A degree level alone cannot satisfy a requirement for a different field.
    const degreeLevel = normalize(educationDegreeType(edu.degree));
    if (containsPhrase(degreeAndField, req.name) ||
        (reqLower !== '' && reqLower === degreeLevel)) {
      return {
        requirementId: req.id,
        requirementName: req.name,
        requirementType: req.type,
        isRequired: req.isRequired,
        matched: true,
        confidence: 'high',
        evidence: `${edu.degree} in ${edu.fieldOfStudy}`,
      };
    }
  }

  return {
    requirementId: req.id,
    requirementName: req.name,
    requirementType: req.type,
    isRequired: req.isRequired,
    matched: false,
    confidence: 'low',
    evidence: 'No matching education found',
  };
}

function educationDegreeType(degree: string): string {
  if (/ph\.?d/i.test(degree)) return 'doctorate';
  if (/master/i.test(degree)) return 'master';
  if (/bachelor/i.test(degree)) return 'bachelor';
  if (/associate/i.test(degree)) return 'associate';
  return degree;
}

/**
 * Match an EXPERIENCE requirement against parsed resume data.
 */
function matchExperienceRequirement(
  parsed: ParsedResumeData,
  req: JobRequirementInput,
  jobTitle: string,
): MatchDetail {
  const combined = [req.name, req.description || ''].join(' ');
  const yearsMatch = combined.match(/(\d+(?:\.\d+)?)\s*\+?\s*years?/i);
  const rolePhrase = normalize(req.name.replace(/\b\d+(?:\.\d+)?\s*\+?\s*years?\b/gi, ''))
    .replace(/\b(?:at least|minimum|of|in|as|a|an|relevant|prior|professional|work|experience|required|preferred)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  // Generic years of experience must be evidenced in the target role, not an unrelated profession.
  const target = rolePhrase || jobTitle;
  const relevant = parsed.workExperience.filter(w =>
    containsPhrase(w.position, target) || containsPhrase(w.description, target)
  );
  const requiredMonths = yearsMatch ? Math.ceil(Number(yearsMatch[1]) * 12) : 0;
  // Count nonoverlapping dated months only; never substitute AI-estimated total career length.
  const months = new Set<number>();
  const now = new Date();
  const currentMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
  function monthIndex(value: string, start: boolean): number | null {
    if (!start && /^present$/i.test(value.trim())) return currentMonth;
    const match = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/.exec(value.trim());
    if (!match) return null;
    const year = Number(match[1]);
    if (year < 1900 || year > now.getUTCFullYear()) return null;
    return year * 12 + (match[2] ? Number(match[2]) - 1 : start ? 11 : 0);
  }
  for (const entry of relevant) {
    const start = monthIndex(entry.startDate, true);
    const end = monthIndex(entry.endDate, false);
    if (start === null || end === null || start >= currentMonth) continue;
    for (let month = start; month < Math.min(end, currentMonth); month++) months.add(month);
  }
  const matched = relevant.length > 0 && (!yearsMatch || months.size >= requiredMonths);
  return {
    requirementId: req.id,
    requirementName: req.name,
    requirementType: req.type,
    isRequired: req.isRequired,
    matched,
    confidence: matched ? 'high' : 'low',
    evidence: relevant.length === 0
      ? 'No matching role-specific experience evidenced in the resume'
      : yearsMatch
        ? `${months.size} evidenced months in matching roles (requires ${requiredMonths}); verify dates and duties during review`
        : `Relevant experience: ${relevant.map(w => w.position).filter(Boolean).join(', ') || target}`,
  };
}

/**
 * Match a CERTIFICATION requirement against parsed resume data.
 */
function matchCertificationRequirement(
  parsed: ParsedResumeData,
  req: JobRequirementInput
): MatchDetail {
  const result = fuzzyIncludes(parsed.certifications, req.name);

  return {
    requirementId: req.id,
    requirementName: req.name,
    requirementType: req.type,
    isRequired: req.isRequired,
    matched: result.matched,
    confidence: result.confidence,
    evidence: result.matched
      ? `Certification found: ${result.evidence}`
      : 'Certification not found in resume',
  };
}

/**
 * Match an OTHER requirement using generic text search across all fields.
 */
function matchOtherRequirement(
  parsed: ParsedResumeData,
  req: JobRequirementInput
): MatchDetail {
  const allText = [
    ...parsed.skills,
    ...parsed.certifications,
    ...parsed.languages,
    ...parsed.workExperience.map((w) => `${w.position} ${w.description}`),
    ...parsed.education.map((e) => `${e.degree} ${e.fieldOfStudy}`),
  ];

  const result = fuzzyIncludes(allText, req.name);

  return {
    requirementId: req.id,
    requirementName: req.name,
    requirementType: req.type,
    isRequired: req.isRequired,
    matched: result.matched,
    confidence: result.confidence,
    evidence: result.matched
      ? `Related match: ${result.evidence}`
      : 'No matching evidence found',
  };
}

/**
 * Score a parsed resume against a list of job requirements.
 * Returns a 0-100 evidence match score, or null if no criteria exist.
 */
export function scoreCandidateMatch(
  parsed: ParsedResumeData,
  requirements: JobRequirementInput[],
  jobTitle = '',
): MatchResult {
  requirements = requirements.filter(req => normalize(req.name).length > 0);
  if (requirements.length === 0) {
    return { matchScore: null, matchDetails: [] };
  }

  const matchDetails: MatchDetail[] = requirements.map((req) => {
    switch (req.type) {
      case 'SKILL':
        return matchSkillRequirement(parsed, req);
      case 'EDUCATION':
        return matchEducationRequirement(parsed, req);
      case 'EXPERIENCE':
        return matchExperienceRequirement(parsed, req, jobTitle);
      case 'CERTIFICATION':
        return matchCertificationRequirement(parsed, req);
      default:
        return matchOtherRequirement(parsed, req);
    }
  });

  // Calculate weighted score
  // Required requirements carry 2x weight
  let totalWeight = 0;
  let matchedWeight = 0;

  for (const detail of matchDetails) {
    const weight = detail.isRequired ? 2 : 1;
    totalWeight += weight;
    if (detail.matched) {
      // High confidence = full weight, medium = 0.7, low = 0.3
      const confidenceMultiplier =
        detail.confidence === 'high'
          ? 1
          : detail.confidence === 'medium'
          ? 0.7
          : 0.3;
      matchedWeight += weight * confidenceMultiplier;
    }
  }

  const matchScore =
    totalWeight > 0
      ? Math.round((matchedWeight / totalWeight) * 100)
      : 0;

  const maximum = matchDetails.every(detail => detail.matched && detail.confidence === 'high') ? 100 : 99;
  return { matchScore: Math.min(maximum, Math.max(0, matchScore)), matchDetails: matchDetails.map(detail => ({ ...detail, evidenceVersion: 2 as const })) };
}
