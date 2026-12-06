export const serviceLabels = {
  HR: 'Human Resource Management',
  RECRUITMENT: 'Recruitment Management',
  ATTENDANCE: 'Attendance Management',
  PAYROLL: 'Payroll Management',
  LEAVE: 'Leave Management',
  ESS: 'Employee Self-Service',
  ANALYTICS: 'Workforce Analytics',
} as const;

export type WorkspaceService = keyof typeof serviceLabels;
export const workspaceServices = Object.keys(serviceLabels) as WorkspaceService[];

export function requiredServices(selected: readonly WorkspaceService[]) {
  const services = new Set<WorkspaceService>(['HR', ...selected]);
  if (services.has('PAYROLL') || services.has('LEAVE')) services.add('ATTENDANCE');
  return workspaceServices.filter(service => services.has(service));
}

// An empty access list identifies organizations provisioned before modular access.
export function hasWorkspaceService(services: readonly string[] | undefined, service: WorkspaceService) {
  return !services?.length || services.includes(service);
}

const routes: [RegExp, WorkspaceService][] = [
  [/^\/(dashboard\/hiring|careers|api\/(resumes|onboarding-documents))(\/|$)/, 'RECRUITMENT'],
  [/^\/(dashboard\/settings\/email-integration|api\/email-integration)(\/|$)/, 'HR'],
  [/^\/(dashboard\/attendance|employee\/attendance|attendance-kiosk|api\/(attendance|reports\/attendance))(\/|$)/, 'ATTENDANCE'],
  [/^\/(dashboard\/payroll|employee\/payroll)(\/|$)/, 'PAYROLL'],
  [/^\/(dashboard\/leave|employee\/leave|api\/leave-documents)(\/|$)/, 'LEAVE'],
  [/^\/(dashboard\/analytics|api\/reports\/analytics)(\/|$)/, 'ANALYTICS'],
  [/^\/(employee|dashboard\/my-ess|activate\/employee)(\/|$)/, 'ESS'],
];

export function workspaceRouteAllowed(services: readonly string[] | undefined, path: string) {
  return routes.every(([route, service]) => !route.test(path) || hasWorkspaceService(services, service));
}
