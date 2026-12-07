import assert from 'node:assert/strict';
import { scoreCandidateMatch, type JobRequirementInput } from '../src/lib/ai/match-candidate';
import type { ParsedResumeData } from '../src/lib/ai/parse-resume';

const blank: ParsedResumeData = { summary: '', skills: [], education: [], workExperience: [], certifications: [], languages: [], totalExperienceYears: null };
const req = (id: string, name: string, type: JobRequirementInput['type']): JobRequirementInput => ({ id, name, type, description: null, isRequired: true });
const it: ParsedResumeData = { ...blank, skills: ['JavaScript', 'IT support'], education: [{ degree: 'Bachelor of Science', fieldOfStudy: 'Information Technology', institution: 'Example', startDate: '2015', endDate: '2019' }], workExperience: [{ position: 'Software Developer', company: 'Example', description: 'Web application development', startDate: '2020-01', endDate: '2025-01' }], totalExperienceYears: 5 };
const cook: ParsedResumeData = { ...blank, skills: ['Food preparation', 'Food safety'], workExperience: [{ position: 'Cook', company: 'Example', description: 'Food preparation', startDate: '2021-01', endDate: '2025-01' }], certifications: ['Food Safety Certificate'] };
const criteria = [req('1', 'Food preparation', 'SKILL'), req('2', '2+ years of experience', 'EXPERIENCE'), req('3', 'Food Safety Certificate', 'CERTIFICATION')];
assert.equal(scoreCandidateMatch(it, [], 'Cook').matchScore, null);
assert.equal(scoreCandidateMatch(it, criteria, 'Cook').matchScore, 0);
assert.equal(scoreCandidateMatch(cook, criteria, 'Cook').matchScore, 100);
assert.equal(scoreCandidateMatch(it, [req('4', 'JavaScript', 'SKILL'), req('5', '2 years of experience', 'EXPERIENCE')], 'Software Developer').matchScore, 100);
assert.equal(scoreCandidateMatch(it, [req('6', 'Bachelor of Science in Culinary Arts', 'EDUCATION')], 'Cook').matchScore, 0);
assert.equal(scoreCandidateMatch({ ...blank, skills: [''] }, criteria, 'Cook').matchScore, 0);
assert.equal(scoreCandidateMatch({ ...blank, skills: ['Cooking software'] }, [req('7', 'Cook', 'SKILL')], 'Cook').matchScore, 0);
assert.ok(scoreCandidateMatch(cook, criteria, 'Cook').matchDetails.every(detail => detail.evidenceVersion === 2));
console.log('Resume matching evidence regression checks passed.');
