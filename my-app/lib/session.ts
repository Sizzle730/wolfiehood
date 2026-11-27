import 'server-only';

import { errors, jwtVerify, SignJWT } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { findById } from './dal/accounts';

const SESSION_COOKIE = 'session';
const SESSION_SECONDS = 24 * 60 * 60;
const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function sessionKey() {
    const secret = process.env.SESSION_SECRET;
    if (!secret) throw new Error('SESSION_SECRET is missing from the environment.')
    return new TextEncoder().encode(secret);
}

export async function createSession(userId: string) {
    const token = await new SignJWT()
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuedAt()
        .setExpirationTime(`${SESSION_SECONDS}s`)
        .sign(sessionKey());
    
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE, token, {
        httpOnly:true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: SESSION_SECONDS,
    });
}

export const getViewer = cache(async () => {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (!token) return null;

    const key = sessionKey();
    let userId: string | undefined;

    try {
        const { payload } = await jwtVerify(token, key, {
            algorithms: ['HS256'],
            requiredClaims: ['sub', 'exp'],
        });
        userId = payload.sub;
    } catch(error) {
        if (error instanceof errors.JOSEError) return null;
        throw error;
    }

    return userId && UUID_PATTERN.test(userId) ? findById(userId) : null;
})

export async function requireUser() {
    const viewer = await getViewer();
    if (!viewer) redirect('/login');
    return viewer;
}