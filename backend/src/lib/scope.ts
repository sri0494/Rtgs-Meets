<<<<<<< HEAD
import type { Prisma } from '@prisma/client';
import type { AuthContext } from './request';

/** Row-level visibility for invitations. Employees never see each other's submissions. */
export function intakeScope(actor: AuthContext): Prisma.IntakeWhereInput {
  switch (actor.role) {
    case 'SUPER_ADMIN':
      return {};
    case 'ADMIN':
      return { OR: [{ departmentId: actor.departmentId }, { submittedBy: { reportsToId: actor.id } }] };
=======
import { IntakeStatus, type Prisma } from '@prisma/client';
import type { AuthContext } from './request';

/**
 * Row-level visibility for submissions.
 * Super Admin / Admin: all. Manager: own, same department, or employees reporting to them. Employee: own only.
 */
export function intakeScope(actor: AuthContext): Prisma.IntakeWhereInput {
  // Other people's drafts (not yet submitted) are private to their author.
  const submittedOnly: Prisma.IntakeWhereInput = { OR: [{ submittedById: actor.id }, { status: { notIn: [IntakeStatus.DRAFT, IntakeStatus.PROCESSING] } }] };
  switch (actor.role) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
      return submittedOnly;
    case 'MANAGER':
      return { AND: [submittedOnly, { OR: [{ submittedById: actor.id }, { departmentId: actor.departmentId }, { submittedBy: { reportsToId: actor.id } }] }] };
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    default:
      return { submittedById: actor.id };
  }
}

export function employeeScope(actor: AuthContext): Prisma.EmployeeWhereInput {
  switch (actor.role) {
    case 'SUPER_ADMIN':
      return {};
    case 'ADMIN':
<<<<<<< HEAD
=======
      return { OR: [{ role: { in: ['EMPLOYEE', 'MANAGER'] } }, { id: actor.id }] };
    case 'MANAGER':
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
      return { OR: [{ reportsToId: actor.id }, { id: actor.id }] };
    default:
      return { id: actor.id };
  }
}

<<<<<<< HEAD
export const isReviewer = (a: AuthContext): boolean => a.role === 'SUPER_ADMIN' || a.role === 'ADMIN';
=======
/** Anyone who is not a plain employee (Manager, Admin, Super Admin). */
export const isStaff = (a: AuthContext): boolean => a.role !== 'EMPLOYEE';
export const isReviewer = isStaff;
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
