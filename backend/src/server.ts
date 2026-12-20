import { createApp } from './app';
import { bootstrapSuperAdmin } from './bootstrap';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';

async function main(): Promise<void> {
  await bootstrapSuperAdmin().catch((err) => logger.error({ err }, 'bootstrap failed'));
  const server = createApp().listen(env.PORT, () => logger.info(`RTGS API listening on :${env.PORT}`));

  const shutdown = (signal: string): void => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
void main();
