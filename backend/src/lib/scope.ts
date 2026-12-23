import type { Prisma } from '@prisma/client';
import type { AuthContext } from './request';

/** Row-level visibility for invitations. Employees never see each other's submissions. */
export function intakeScope(actor: AuthContext): Prisma.IntakeWhereInput {
  switch (actor.role) {
    case 'SUPER_ADMIN':
      return {};
    case 'ADMIN':
      return { OR: [{ departmentId: actor.departmentId }, { submittedBy: { reportsToId: actor.id } }] };
    default:
      return { submittedById: actor.id };
  }
}

export function employeeScope(actor: AuthContext): Prisma.EmployeeWhereInput {
  switch (actor.role) {
    case 'SUPER_ADMIN':
      return {};
    case 'ADMIN':
      return { OR: [{ reportsToId: actor.id }, { id: actor.id }] };
    default:
      return { id: actor.id };
  }
}

export const isReviewer = (a: AuthContext): boolean => a.role === 'SUPER_ADMIN' || a.role === 'ADMIN';
