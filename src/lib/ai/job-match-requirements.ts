import type { JobRequirementInput } from './match-candidate';
import type { RequirementType } from '@prisma/client';

type JobCriteria = {
  structuredReqs?: ReadonlyArray<{ id: string; name: string; type: string; description?: string | null; isRequired: boolean }>;
  qualifications?: string | null;
  requirements?: string | null;
};

function classify(name: string): RequirementType {
  if (/\b(?:experience|\d+\s*\+?\s*years?)\b/i.test(name)) return 'EXPERIENCE';
  if (/\b(?:certificat\w*|licen[cs]\w*|nc\s*(?:i{1,3}|iv|[1-4]))\b/i.test(name)) return 'CERTIFICATION';
  if (/\b(?:degree|bachelor\w*|master\w*|graduate|diploma|high school|college|education)\b/i.test(name)) return 'EDUCATION';
  return 'OTHER';
}

/** The employer's stated criteria, never invented from the title or the candidate's CV. */
export function resolveJobMatchRequirements(job: JobCriteria): JobRequirementInput[] {
  const structured = (job.structuredReqs ?? []).filter(req => req.name.trim());
  if (structured.length) return structured.map(req => ({
    id: req.id, name: req.name, type: req.type as RequirementType,
    description: req.description ?? null, isRequired: req.isRequired,
  }));
  const result: JobRequirementInput[] = [];
  const seen = new Set<string>();
  for (const text of [job.qualifications, job.requirements]) {
    for (const raw of (text ?? '').replace(/<br\s*\/?\s*>|<\/p>|<\/li>/gi, '\n').replace(/<[^>]*>/g, '').split(/\n|;|\s*[•●▪]\s*/)) {
      const original = raw.replace(/^\s*(?:[-*–—]|\d+[.)])\s*/, '').trim();
      if (!original || /^(?:qualifications?|requirements?|required qualifications|preferred qualifications)\s*:?$/i.test(original)) continue;
      if (/^(?:n\/?a|none|not applicable|no (?:specific |additional )?(?:requirements?|qualifications?|experience)(?: required)?|to be discussed|any|open to all)[.!]?$/i.test(original)) continue;
      const name = original.replace(/^(?:must have|must possess|should have|should possess|knowledge of|knowledge in|proficiency in|proficient in|skilled in|ability to|able to)\s+/i, '').replace(/\s+(?:is )?(?:required|preferred|an advantage|a plus)[.!]?$/i, '').replace(/[.!]+$/, '').trim();
      if (!name || name.length > 300 || !/[\p{L}\p{N}]/u.test(name)) continue;
      const key = name.toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ id: 'written:' + key, name, type: classify(name), description: null, isRequired: !/\b(?:preferred|desirable|advantage|a plus|optional)\b/i.test(original) });
      if (result.length >= 50) return result;
    }
  }
  return result;
}
