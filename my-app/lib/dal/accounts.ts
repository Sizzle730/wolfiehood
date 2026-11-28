import 'server-only';
import { query } from "@/db/db";
import type { Viewer } from '../definitions';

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

export async function findById(id: string): Promise<Viewer | null> {
    const [row] = await query<{ id: string; username: string, has_avatar: boolean }>(
        `SELECT id, username,
                (avatar is NOT NULL AND avatar_type IS NOT NULL) AS has_avatar
         FROM users
         WHERE id = $1`,
        [id],
    );
    if (!row) return null;
    return {
        id: row.id,
        username: row.username,
        avatarUrl: row.has_avatar ? `/api/users/${row.id}/avatar` : null,
    };
}

export async function findAvatar(id: string) {
    const [row] = await query<{ avatar: Buffer; avatar_type: string }>(
        `SELECT avatar, avatar_type
         FROM users
         WHERE id = $1 AND avatar IS NOT NULL AND avatar_type IS NOT NULL`,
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
