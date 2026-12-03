export const registrationActivationSelection = {
  email: true, verifiedAt: true, workspaceApplication: { select: { status: true, notificationStatus: true } },
} as const;

export function workspaceAccountActivated(user: { organization: { companyRegistration: {
  workspaceApplication: { status: string; notificationStatus: string | null } | null;
} | null } }) {
  const application = user.organization.companyRegistration?.workspaceApplication;
  return !application || (application.status === 'APPROVED' && application.notificationStatus === 'SENT');
}
