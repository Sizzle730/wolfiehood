import { readJsonBody } from "@/lib/requestBody";
import { placeTrade } from "@/lib/services/portfolio";
import { getViewer } from "@/lib/session";
import { parseTradeRequest } from "@/lib/tradingRules";
import { parse } from "path";

const errorsLUT = {
    session: { status: 401, message: 'A valid signed-in session is required.' },
    stock: { status: 404, message: 'Stock not found.' },
    quote: { status: 409, message: 'No closing price is available for this trade.' },
    cash: { status: 409, message: 'You do not have enough simulated cash.' },
    shares: { status: 409, message: 'You do not own enough shares.' },
    positionLimit: { status: 409, message: 'This trade exceeds the maximum position size.' }
} as const;

export async function POST(request: Request) {
    try {
        const viewer = await getViewer();
        if (!viewer) return Response.json({ message: errorsLUT.session.message }, { status: errorsLUT.session.status });

        const read = await readJsonBody(request);
        if (!read.ok) return read.response;

        const trade = parseTradeRequest(read.body);
        if (!trade) return Response.json({ message: 'Supply a valid securityId, side, and whole share count.' }, { status: 400 });

        const result = await placeTrade(viewer.id, trade);
        if (!result.ok) {
            const { status, message } = errorsLUT[result.reason];
            return Response.json({ message }, { status });
        }

        return Response.json(result.fill, { status: 201 });
    } catch (error) {
        console.error('Could not complete trade:', error);
        return Response.json({ message: 'Could not complete the trade.' }, { status: 500 });
    }
}