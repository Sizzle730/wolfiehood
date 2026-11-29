import { Client } from "pg";
import { closeDatabase, connectDatabase } from "../../db/db";
import { runMigrations } from "../../db/migrate";

export default async function setup() {
    const schema = process.env.WOLFIEHOOD_E2E_SCHEMA;
    if (!schema || !/^e2e_[0-9a-f]{32}$/.test(schema)) throw new Error('Invalid test schema.');

    const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
    await client.connect();

    const tearDown = async () => {
        try {
            await client.query(`DROP SCHEMA "${schema}" CASCADE`);
        } finally {
            await client.end();
        }
    };

    try {
        await client.query(`CREATE SCHEMA "${schema}"`)
    } catch(error) {
        await client.end();
        throw error;
    };

    try {
        connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
        await runMigrations();
        return tearDown;
    } catch(error) {
        await tearDown();
        throw error;
    } finally {
        await closeDatabase();
    }
}