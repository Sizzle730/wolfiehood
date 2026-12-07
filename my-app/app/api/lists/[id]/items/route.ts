import { addStockToDraft, findVisibileListById } from '@/lib/dal/lists';
import { UUID_PATTERN } from '@/lib/definitions';
import { parseFirstListItem } from '@/lib/listRules';
import { readJsonBody } from '@/lib/requestBody';
import { getViewer } from '@/lib/session';

const errors = {
    notFound: { status: 404, message: 'The list could not be found.' },
    notOwner: { status: 403, message: 'Only the owner can edit this list.' },
    published: { status: 409, message: 'This list has already been published.' },
    unknownStock: { status: 404, message: 'The stock could not be found.' },
    duplicate: { status: 409, message: 'This draft already contains this stock.' },
} as const;

export async function POST(request: Request, { params }: RouteContext<'/api/lists/[id]/items'>): Promise<Response> {
    try {
        const viewer = await getViewer();
        if (!viewer) return Response.json({ message: 'A valid signed-in session is required.' }, { status: 401 });

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) return Response.json({ message: 'The list ID is not a valid UUID.' }, { status: 400 });

        const read = await readJsonBody(request);
        if (!read.ok) return read.response;

        const item = parseFirstListItem(read.body);
        if (!item) return Response.json({ message: 'Supply a valid stock and rating.' }, { status: 400 });

        const result = await addStockToDraft(viewer.id, id, item);
        if (result !== 'saved') {
            const { message, status } = errors[result];
            return Response.json({ message }, { status });
        }

        const draft = await findVisibileListById(viewer.id, id);
        if (!draft) return Response.json({ message: 'The list could not be found.' }, { status: 404 });

        return Response.json(draft, { status: 201 });
    } catch (error) {
        console.error('Could not add a stock to the draft:', error);
        return Response.json({ message: 'Could not add the stock to the draft.' }, { status: 500 });
    }
}