import { findVisibleLists, insertDraft } from "@/lib/dal/lists";
import { ListCardSummary, listTitle, parseListQuery } from "@/lib/listRules";
import { getViewer } from "@/lib/session";

export async function GET(request: Request) {
    const parsed = parseListQuery(new URL(request.url).searchParams);
    if (!parsed.ok) {
        return Response.json({ message: parsed.message }, { status: 400 });
    }

    try {
        const viewer = await getViewer();

        if (parsed.query.scope === 'myDrafts' && viewer === null) {
            return Response.json({ message: 'You must be signed in. '}, { status: 401 });
        }

        const viewerId = viewer === null ? null : viewer.id;
        const page = await findVisibleLists(viewerId, parsed.query);
        return Response.json(page);
    } catch (error) {
        console.log('Could not load lists: ', error);
        return Response.json( { message: 'Could not load the lists. Please try again.' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
        return Response.json({ message: 'Send the request as application/json.' }, { status: 415 });
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ message: 'The request body is not valid JSON '}, { status: 400 });
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return Response.json({ message: 'The request body must be a JSON object' }, {status: 400 });
    }
    
    try {
        const viewer = await getViewer();
        if (!viewer) {
            return Response.json({ message: 'You must be signed in'}, { status: 401 });
        }

        const draft = await insertDraft(viewer.id);

        const card: ListCardSummary = {
            id: draft.id,
            title: listTitle(null),
            owner: { id: viewer.id, username: viewer.username, avatarUrl: viewer.avatarUrl },
            description: null,
            publishedAt: null,
            updatedAt: draft.updatedAt,
            previewSymbols: [],
            stockCount: 0,
            likeCount: 0,
            commentCount: 0,
        };
        return Response.json(card, { status: 201 });
    } catch (error) {
        console.log('Could not create a draft: ', error);
        return Response.json({ message: 'Could not create the list. Please try again.'}, {status: 500 });
    }
}