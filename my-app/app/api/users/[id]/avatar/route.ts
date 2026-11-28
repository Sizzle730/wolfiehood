import { findAvatar } from "@/lib/dal/accounts";
import { AVATAR_TYPES, UUID_PATTERN } from "@/lib/definitions";
import { headers } from "next/headers";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) return new Response(null, { status: 404 });

    const row = await findAvatar(id);
    if (!row || !AVATAR_TYPES.includes(row.avatar_type)) return new Response(null, { status: 404 });

    return new Response(new Uint8Array(row.avatar), {
        headers: {
            'Content-Type': row.avatar_type,
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}