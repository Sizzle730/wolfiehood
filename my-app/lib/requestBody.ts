
type BodyResult = { ok: true; body: unknown } 
                | { ok: false; response: Response };

export async function readJsonBody(request: Request): Promise<BodyResult> {
    const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
        const response = Response.json({ message: 'Request must be sent as application/json'}, { status: 415 });
        return { ok: false, response };
    }

    let body: unknown;
    try {
        body = await request.json();
        return { ok: true, body };
    } catch {
        const response = Response.json({ message: 'The request body is not valid JSON'}, { status: 400 });
        return { ok: false, response };
    }
}

export function readLiked(body: unknown): boolean | null {
    if (typeof body !== 'object' || body === null) {
        return null;
    }

    const liked = (body as Record<string, unknown>).liked;
    if (typeof liked !== 'boolean') {
        return null;
    }
    return liked;
}