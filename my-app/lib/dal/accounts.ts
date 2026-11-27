import 'server-only';
import { query } from "@/db/db";

export interface NewAccount {
    email: string;
    username: string;
    passwordHash: string;
    avatar: { data: Buffer; type: string } | null;
}

export interface AccountLoginRow {
    id: string;
    username: string;
    password_hash: string;
}

export async function findById(id: string): Promise<{ id: string; username: string } | null> {
    const [row] = await query<{ id: string; username: string }>(
        'SELECT id, username FROM users WHERE id = $1',
        [id],
    );

    return row ?? null;
}

export async function findByEmail(email: string): Promise<AccountLoginRow | null> {
    const [row] = await query<AccountLoginRow>(
        'SELECT id, username, password_hash FROM users WHERE email = $1', [email]);
    
    return row ?? null;
}

export async function createAccount(account: NewAccount): Promise<string> {
    const [row] = await query<{ id: string }>(
        `INSERT INTO users (email, username, password_hash, avatar, avatar_type)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [account.email, account.username, account.passwordHash, account.avatar?.data ?? null, account.avatar?.type ?? null]);
    
    return row.id;
}
