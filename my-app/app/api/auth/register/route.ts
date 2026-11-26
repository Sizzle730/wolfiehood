import { validateRegistration, hasErrors, normalizeEmail } from "@/lib/accountRules";
import { createAccount, findByEmail } from "@/lib/dal/accounts";
import { hashPassword } from "@/lib/passwords";
import { error } from "console";
import { NextResponse } from "next/server";
import { normalize } from "path";
import { emitWarning } from "process";

export async function POST(request: Request) {
    const formData = await request.formData();

    const avatarEntry = formData.get('avatar');
    let avatarFile: File | null = null;
    if (avatarEntry instanceof File && avatarEntry.size > 0) {
        avatarFile = avatarEntry;
    }

    const input = {
        email: String(formData.get('email') ?? ''),
        username: String(formData.get('username') ?? ''),
        password: String(formData.get('password') ?? ''),
        confirmPassword: String(formData.get('confirmPassword') ?? ''),
        avatar: avatarFile
    };

    const fieldErrors = validateRegistration(input);
    if (hasErrors(fieldErrors)) {
        return NextResponse.json({ 
            error: { code: 'VALIDATION_FAILED', message: 'Some fields are invalid', fields: fieldErrors } },
            { status: 400 });
    }

    const email = normalizeEmail(input.email);
    if (await findByEmail(email) !== null) {
        return NextResponse.json({
            error: { code: 'EMAIL_TAKEN', message: 'There is already an account with that email address', fields: { email: 'There is already an account with that email address' } } },
            { status: 409 });
    }
    
    let avatar: { data: Buffer; type: string } | null = null;
    if (avatarFile !== null) {
        avatar = { data: Buffer.from(await avatarFile.arrayBuffer()), type: avatarFile.type };
    }

    const username = input.username.trim();
    const userId = await createAccount({
        email,
        username,
        passwordHash: await hashPassword(input.password),
        avatar
    });

    let avatarUrl: string | null = null;
    if (avatar !== null) {
        avatarUrl = `/api/users/${userId}/avatar`;
    }
    return NextResponse.json({ id: userId, username, avatarUrl }, { status: 201 });
    
}