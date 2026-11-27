import { normalizeEmail, validateLogin } from "@/lib/accountRules";
import { findByEmail } from "@/lib/dal/accounts";
import { passwordMatches } from "@/lib/passwords";
import { createSession, getViewer } from "@/lib/session";

const DUMMY_HASH = '$2b$10$QOwuC5tq2xT26OQ7Bjqvuez.L4NfXYRbddMHPtKP2fjiXXqlu6FzW';

export async function POST(request: Request) {
    const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
        return Response.json(
            { message: 'Send login credentials as JSON.' },
            { status: 415 },
        );
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json(
            { message: 'Request body must be valid JSON.' },
            { status: 400 },
        );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => key !== 'email' && key !== 'password')) {
        return Response.json(
            { message: 'Supply an email address and password.' },
            { status: 400 },
        );
    }

    const credentials = body as Record<string, unknown>;
    const input = {
        email: typeof credentials.email === 'string' ? credentials.email : '',
        password: typeof credentials.password === 'string' ? credentials.password : '',
    };

    const fieldErrors = validateLogin(input);
    if (Object.keys(fieldErrors).length > 0) {
        return Response.json(
            { message: 'Check the highlighted fields.', fieldErrors },
            { status: 400 },
        );
    }

    try {
        if (await getViewer()) {
            return Response.json(
                { message: 'You are already signed in.' },
                { status: 409 },
            );
        }

        const user = await findByEmail(normalizeEmail(input.email));
        const matches = await passwordMatches(input.password, user?.password_hash ?? DUMMY_HASH);
        if (!user || !matches) {
            return Response.json(
                { message: 'Invalid email or password.' },
                { status: 401 },
            );
        }

        await createSession(user.id);
        return new Response(null, { status: 204 });
    } catch(error) {
        console.error('Could not complete sign-in:', error);
        return Response.json(
            { message: 'Could not sign in. Please try again.' },
            { status: 500 },
        );
    }
}