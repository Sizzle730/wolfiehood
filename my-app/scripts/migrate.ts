/**
 * migrate.ts
 *
 * npm run migrate: runs any migrations the database has not had yet (see
 * src/db/migrate.ts). npm run seed does this too.
 *
 * loadEnvConfig is how Next itself reads .env, so a script outside the app
 * sees exactly the same settings the app does.
 */
import nextEnv from '@next/env';
import { closeDatabase } from '@/db/db';
import { runMigrations } from '@/db/migrate';

nextEnv.loadEnvConfig(process.cwd());

try {
    const ran = await runMigrations();
    console.log(ran.length === 0 ? 'Already up to date' : `Ran ${ran.join(', ')}`);
} catch (error) {
    console.error(`Migrating failed: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
} finally {
    await closeDatabase();
}