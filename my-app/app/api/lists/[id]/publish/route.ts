import { handleDraftWrite } from "@/lib/draftRequest";

export async function POST(request: Request, { params }: RouteContext<'/api/lists/[id]/publish'>) {
    const { id } = await params;
    return handleDraftWrite(request, id, true);
}