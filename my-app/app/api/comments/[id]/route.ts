import { deleteComment, findComment, findCommentAccess, updateCommentContent } from "@/lib/dal/discussions";
import { UUID_PATTERN } from "@/lib/definitions";
import { parseContent } from "@/lib/discussionRules";
import { readJsonBody } from "@/lib/requestBody";
import { getViewer } from "@/lib/session";

export async function PATCH(request: Request, { params }: RouteContext<'/api/comments/[id]'>) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return Response.json({ message: 'The comment ID is not a valid UUID.' }, { status: 400 });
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
            return Response.json({ message: 'You must be signed in.' }, { status: 401 });
        }

        const access = await findCommentAccess(viewer.id, id);
        if (access === null) {
            return Response.json({ message: 'The comment could not be found.' }, { status: 404 });
        }

        if (access.authorId !== viewer.id) {
            return Response.json({ message: 'Only its author can edit this comment.' }, { status: 403});
        }

        await updateCommentContent(id, parsedContent.content);
        const comment = await findComment(viewer.id, id);
        return Response.json(comment);

    } catch (error) {
        console.log('Could not edit the comment:', error);
        return Response.json({ message: 'Could not save your edit. Please try again.' }, { status: 500 });
    }
}

export async function DELETE(_request: Request, { params }: RouteContext<'/api/comments/[id]'>) {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return Response.json({ message: 'The comment ID is not a valid UUID. '}, { status: 400 });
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

        if (access.authorId !== viewer.id) {
            return Response.json({ message: 'Only the author of this comment can delete it.' }, { status: 403 });
        }

        await deleteComment(id);
        return new Response(null, { status: 204});

    } catch(error) {
        console.log('Could not delete the comment:', error);
        return Response.json({ message: 'Could not delete the comment. Please try again.' }, { status: 500 });
    }
}