import { z } from 'zod';

export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type PageInput = z.infer<typeof pageSchema>;
export const skipTake = (p: PageInput): { skip: number; take: number } => ({ skip: (p.page - 1) * p.pageSize, take: p.pageSize });
