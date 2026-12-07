import { UUID_PATTERN } from "./definitions";

export const STARTING_CASH = 100_000;
export const MAX_TRADE_SHARES = 2_147_483_647;
export type TradeSide = 'BUY' | 'SELL';

export interface TradeRequest {
    securityId: string;
    side: TradeSide;
    shares: number;
}

export interface TradeFill extends TradeRequest {
    id: string;
    price: string;
    tradedAt: string;
}

export function parseTradeRequest(body: unknown): TradeRequest | null {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
    if (Object.keys(body).some((key) => !['securityId', 'side', 'shares'].includes(key))) return null;

    const { securityId, side, shares } = body as Record<string, unknown>;
    if (typeof securityId !== 'string' || !UUID_PATTERN.test(securityId)) return null;
    if (side !== 'BUY' && side !== 'SELL') return null;
    if (typeof shares !== 'number' || !Number.isInteger(shares) || shares < 1 || shares > MAX_TRADE_SHARES) return null;

    return { securityId, side, shares };
}