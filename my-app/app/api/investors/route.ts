import { searchInvestors } from "@/lib/dal/investors";
import { parseInvestorSearch } from "@/lib/investorSearch";

export async function GET(request: Request) {
    const headers = { 'Cache-Control': 'no-store' };
    const options = parseInvestorSearch(new URL(request.url).searchParams);
    if (!options) return Response.json({ message: 'Invalid investor search, sort, or paging parameters.' }, { status: 400, headers });

    try {
        return Response.json(await searchInvestors(options), { headers });
    } catch (error) {
        console.error('Could not load investors:', error);
        return Response.json({ message: 'Could not load investors.' }, { status: 500, headers });
    }
}