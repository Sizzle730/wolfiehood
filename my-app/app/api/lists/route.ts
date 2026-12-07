import { findVisibleLists, insertDraft } from "@/lib/dal/lists";
import { ListCardSummary, listTitle, parseListQuery, parseFirstListItem } from "@/lib/listRules";
import { getViewer } from "@/lib/session";
import { readJsonBody } from '@/lib/requestBody';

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
    try {
        const viewer = await getViewer();
        if (!viewer) return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401 });

        const read = await readJsonBody(request);
        if (!read.ok) return read.response;

        const body = read.body;
        if (typeof body !== 'object' || body === null || Array.isArray(body) || Object.keys(body).some((key) => key !== 'firstItem')) {
            return Response.json({ message: 'Supply an empty object or a firstItem.' }, { status: 400 });
        }

        const input = (body as Record<string, unknown>).firstItem;
        const firstItem = input === undefined ? undefined : parseFirstListItem(input);
        if (firstItem === null) return Response.json({ message: 'Supply a valid stock and rating for firstItem.' }, { status: 400 });

        const draft = await insertDraft(viewer.id, firstItem);
        if (!draft) return Response.json({ message: 'The stock could not be found.' }, { status: 404 });

        const card: ListCardSummary = {
            id: draft.id,
            title: listTitle(null),
            owner: { id: viewer.id, username: viewer.username, avatarUrl: viewer.avatarUrl },
            description: null,
            publishedAt: null,
            updatedAt: draft.updatedAt,
            previewSymbols: draft.previewSymbols,
            stockCount: draft.previewSymbols.length,
            likeCount: 0,
            commentCount: 0,
        }
        return Response.json(card, { status: 201 });
    } catch (error) {
        console.error('Could not create a draft:', error);
        return Response.json({ message: 'Could not create the list. Please try again.' }, { status: 500 });
    }
}