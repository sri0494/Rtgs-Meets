import { defineConfig } from 'vitest/config';

// Safe dummy values so modules that read config can be imported in unit tests without a real database.
export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/test',
      DIRECT_URL: 'postgresql://user:pass@localhost:5432/test',
      JWT_ACCESS_SECRET: 'test-secret-test-secret-test-secret-123456',
      CORS_ORIGIN: 'http://localhost:5173',
      APP_URL: 'http://localhost:5173',
    },
  },
});
