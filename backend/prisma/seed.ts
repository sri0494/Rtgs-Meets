import { PrismaClient, Role, AccountStatus } from '@prisma/client';
import argon2 from 'argon2';
import { z } from 'zod';

const schema = z.object({
  SEED_SUPERADMIN_EMAIL: z.string().email(),
  SEED_SUPERADMIN_NAME: z.string().min(2),
  SEED_SUPERADMIN_PASSWORD: z.string().min(12),
});

async function main(): Promise<void> {
  const env = schema.parse(process.env);
  const prisma = new PrismaClient();
  try {
    if ((await prisma.employee.count({ where: { role: Role.SUPER_ADMIN } })) > 0) {
      console.log('Super Admin already exists; nothing to do.');
      return;
    }
    const dept = await prisma.department.upsert({
      where: { code: 'RTGS' },
      update: {},
      create: { code: 'RTGS', name: 'Real Time Governance Society' },
    });
    const email = env.SEED_SUPERADMIN_EMAIL.toLowerCase();
    await prisma.employee.create({
      data: {
        employeeCode: 'RTGS-SA-001',
        name: env.SEED_SUPERADMIN_NAME,
        designation: 'Super Administrator',
        departmentId: dept.id,
        email,
        username: email,
        passwordHash: await argon2.hash(env.SEED_SUPERADMIN_PASSWORD, { type: argon2.argon2id }),
        role: Role.SUPER_ADMIN,
        status: AccountStatus.ACTIVE,
      },
    });
    console.log(`Super Admin created: ${email}. Change the password after first login.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
