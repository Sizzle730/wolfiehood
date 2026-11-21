/**
 * db.ts
 *
 * The one connection to PostgreSQL, shared by every Server Component, Server
 * Action and Route Handler.
 *
 * A POOL keeps a handful of open connections and lends one to each query, so
 * a request never waits for a new connection to be made, and two requests at
 * once never share one. It is made the first time it is needed, from
 * DATABASE_URL in .env (Next reads .env by itself).
 *
 * Every query here is PARAMETERIZED: the SQL has $1, $2 where values go, and
 * the values travel separately. Never build SQL by pasting user input into a
 * string.
 */
import pg, { type PoolClient, type QueryResultRow } from 'pg';

// A DATE column comes back as a JavaScript Date by default, at midnight in
// the server's time zone, which is exactly the off-by-one-day bug DateUtil
// warns about. 1082 is PostgreSQL's code for the date type: keep it as the
// YYYY-MM-DD string it already is.
pg.types.setTypeParser(1082, (value) => value);

/**
 * In development Next reloads modules every time a file is saved, which would
 * make a new pool, and new connections, every time. Keeping the pool on
 * globalThis, which survives reloading, means there is only ever one.
 */
const globalForDb = globalThis as unknown as { pool?: pg.Pool };

/** points every later query at this database (the scripts and tests use it) */
export function connectDatabase(connectionString: string) {
    globalForDb.pool = new pg.Pool({ connectionString });
    // a connection that dies while sitting idle in the pool would otherwise
    // be an unhandled error that stops the whole server; the pool replaces it
    globalForDb.pool.on('error', (error) => console.error('PostgreSQL connection lost:', error.message));
}

export async function closeDatabase() {
    await globalForDb.pool?.end();
    globalForDb.pool = undefined;
}

function currentPool(): pg.Pool {
    if (globalForDb.pool === undefined) {
        const url = process.env.DATABASE_URL;
        if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
        connectDatabase(url);
    }
    return globalForDb.pool!;
}

/**
 * Runs one SQL statement. <Row> says what each row will look like, which
 * TypeScript takes on trust: it cannot see inside the SQL.
 */
export async function query<Row extends QueryResultRow>(sql: string, values: unknown[] = []): Promise<Row[]> {
    const result = await currentPool().query<Row>(sql, values);
    return result.rows;
}

/**
 * Runs work as one TRANSACTION: every statement in it happens, or none does.
 * work is given its own client, and must use it rather than query(), because
 * a transaction belongs to one connection.
 */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await currentPool().connect();
    try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}