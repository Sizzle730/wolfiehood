import { findComment, findThread, insertComment, targetIsVisible } from "@/lib/dal/discussions";
import { UUID_PATTERN } from "@/lib/definitions";
import { CommentSort, DiscussionTarget, parseContent } from "@/lib/discussionRules";
import { readJsonBody } from "@/lib/requestBody";
import { getViewer } from "@/lib/session";

type TargetResult = { ok: true; target: DiscussionTarget } 
                  | { ok: false; message: string };
                
function readTarget(listId: unknown, securityId: unknown): TargetResult {
    const hasList = listId !== null && listId !== undefined;
    const hasStock = securityId !== null && securityId !== undefined;

    if (hasList === hasStock) {
        return { ok: false, message: 'Give exactly one of either listId and securityId.' };
    }

    if (hasList) {
        if (typeof listId !== 'string' || !UUID_PATTERN.test(listId)) {
            return { ok: false, message: 'ListId is not valid.' };
        }
        return { ok: true, target: { kind: 'list', id: listId } };
    }

    if (typeof securityId !== 'string' || !UUID_PATTERN.test(securityId)) {
        return { ok: false, message: 'SecurityId is not valid.' };
    }

    return { ok: true, target: { kind: 'stock', id: securityId } };
}

export async function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    const parsedTarget = readTarget(params.get('listId'), params.get('securityId'));
    if (!parsedTarget.ok) {
        return Response.json({ message: parsedTarget.message }, { status: 400 });
    }

    let sort: CommentSort = 'newest';
    const sortParam = params.get('sort');
    if (sortParam !== null) {
        if (sortParam !== 'newest' && sortParam !== 'mostLiked') {
            return Response.json({ message: 'Sort must be newest or mostLiked.' }, { status: 400 });
        }
        sort = sortParam;
    }

    try {
        const viewer = await getViewer();
        const viewerId = viewer === null ? null : viewer.id;
        const targetVisible = await targetIsVisible(viewerId, parsedTarget.target);

        if (!targetVisible) {
            return Response.json({ message: 'The stock or list could not be found.' }, { status: 404 });
        }
        const comments = await findThread(viewerId, parsedTarget.target, sort);
        return Response.json({ comments });
    } catch (error) {
        console.log('Could not load the comments:', error);
        return Response.json({ message: 'Could not load the comments. Please try again.' }, { status: 500});
    }
}

export async function POST(request: Request) {
    const read = await readJsonBody(request);
    if (!read.ok) {
        return read.response;
    }

    const parsedContent = parseContent(read.body);
    if (!parsedContent.ok) {
        return Response.json({ message: parsedContent.message }, { status: 400 });
    }

    const body = read.body as Record<string, unknown>;
    const parsedTarget = readTarget(body.listId, body.securityId);
    if (!parsedTarget.ok) {
        return Response.json({ message: parsedTarget.message }, { status: 400 });
    }

    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401 });
        }
        const targetVisible = await targetIsVisible(viewer.id, parsedTarget.target);
        if (!targetVisible) {
            return Response.json({ message: 'The stock or list could not be found.' }, { status: 404 });
        }

        const commentId = await insertComment(viewer.id, parsedTarget.target, parsedContent.content);
        const comment = await findComment(viewer.id, commentId);

        return Response.json(comment, { status: 201 });
    } catch (error) {
        console.log('Could not post the comment:', error);
        return Response.json({ message: 'Could not post the comment. Please try again.' }, { status: 500 });
    }
}