import {
  BarChart3,
  Briefcase,
  CalendarCheck,
  Clock,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type { WorkspaceService } from './services';

export const serviceMeta: Record<WorkspaceService, { desc: string; Icon: typeof Users }> = {
  HR: { desc: 'Employee records, departments, and organization management.', Icon: Users },
  RECRUITMENT: { desc: 'Job postings, applications, and AI-assisted resume parsing.', Icon: Briefcase },
  ATTENDANCE: { desc: 'Timekeeping, work schedules, and attendance monitoring.', Icon: Clock },
  PAYROLL: { desc: 'Salary computation, deductions, and payslips.', Icon: Wallet },
  LEAVE: { desc: 'Leave requests, balances, and policies.', Icon: CalendarCheck },
  ESS: { desc: 'Self-service portal for attendance, leave, and payslips.', Icon: UserCheck },
  ANALYTICS: { desc: 'Workforce reports and decision support.', Icon: BarChart3 },
};
