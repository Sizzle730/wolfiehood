import { randomUUID } from "node:crypto";
import nextEnv from '@next/env';
import { defineConfig } from '@playwright/test';

nextEnv.loadEnvConfig(process.cwd());

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) throw new Error('Set TEST_DATABASE_URL to a separate PostgreSQL database.');

const database = new URL(testDatabaseUrl);
if (process.env.DATABASE_URL) {
    const development = new URL(process.env.DATABASE_URL);
    if (database.host === development.host && database.pathname === development.pathname) {
        throw new Error('Use a separate PostgreSQL database for TEST_DATABASE_URL.');
    }
}

const schema = process.env.WOLFIEHOOD_E2E_SCHEMA ??= `e2e_${randomUUID().replaceAll('-', '')}`;
database.searchParams.set('options', `-c search_path=${schema}`);
process.env.WOLFIEHOOD_E2E_DATABASE_URL = database.href;

const baseURL = 'http://127.0.0.1:3100';

export default defineConfig({
    testDir: './tests/e2e',
    globalSetup: './tests/e2e/setup.ts',
    workers: 1,
    use: {
        baseURL,
        launchOptions: {
            executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
            ignoreDefaultArgs: ['--disable-back-forward-cache'],
        },
    },
    webServer: {
        command: 'npm run dev -- --hostname 127.0.0.1 --port 3100',
        url: baseURL,
        reuseExistingServer: false,
        env: {
            DATABASE_URL: database.href,
            SESSION_SECRET: 'wolfiehood-playwright-test-only-key',
            BCRYPT_ROUNDS: '4',
            NEXT_TELEMETRY_DISABLED: '1',
        }
    }
})