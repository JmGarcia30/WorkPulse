export function proposedNotice(name: string, contact: string | null) {
  return [
    name + ' collects the identity, contact details, cover letter, resume, qualifications and supporting documents you provide to assess your application, communicate hiring decisions and administer recruitment. If hired, necessary recruitment information is linked to your employment record.',
    'Authorized hiring and HR personnel process this information. WorkPulse provides the recruitment system and storage; access is restricted by organization and role. Appropriate access controls protect records, but no online service can guarantee absolute security. The organization must identify any additional service providers, recipients, international transfers and applicable processing grounds in its approved notice.',
    'Retention depends on application outcome, employment links, approved organization policy and applicable preservation obligations. A review date is not a deletion date. Legal holds, employment, payroll and statutory obligations may require continued preservation. This version of WorkPulse does not automatically delete or anonymize records or uploaded documents.',
    'Contact ' + (contact || name + HR_CONTACT) + ' to ask about access, correction, retention, applicable rights or privacy concerns. The organization must confirm its privacy contact, response procedure, legal grounds and any optional processing before approving this notice.',
    'Acknowledging this notice confirms that you have read it. It is separate from consent for optional processing such as talent pooling or marketing. No such optional processing is authorized by this acknowledgment.',
  ].join('\n\n');
}
const HR_CONTACT = ' HR to obtain the designated privacy contact';
