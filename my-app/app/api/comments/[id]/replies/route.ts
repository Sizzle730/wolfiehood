import { findCommentAccess, insertReply } from "@/lib/dal/discussions";
import { UUID_PATTERN } from "@/lib/definitions";
import { parseContent } from "@/lib/discussionRules";
import { readJsonBody } from "@/lib/requestBody";
import { getViewer } from "@/lib/session";

export async function POST(request: Request, { params }: RouteContext<'/api/comments/[id]/replies'>) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return Response.json({ message: 'The comment ID is not a valid UUID'}, { status: 400});
    }

    const read = await readJsonBody(request);
    if (!read.ok) {
        return read.response;
    }

    const parsedContent = parseContent(read.body);
    if (!parsedContent.ok) {
        return Response.json({ message: parsedContent.message }, { status: 400 });
    }

    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401 });
        }

        const access = await findCommentAccess(viewer.id, id);
        if (access === null) {
            return Response.json({ message: 'The comment could not be found.' }, { status: 404 });
        }

        const reply = await insertReply(viewer.id, id, parsedContent.content);
        return Response.json(reply, { status: 201 });

    } catch (error) {
        console.log('Could not post the reply: ', error);
        return Response.json({ message: 'Could not post your reply. Please try again. '}, { status: 500 });
    }
}