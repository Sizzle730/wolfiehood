import 'server-only';

import { withTransaction } from '@/db/db';
import { lockAccount, resetPortfolio, persistFill, readTradeInputs } from '@/lib/dal/portfolio';
import { MAX_TRADE_SHARES, type TradeFill, type TradeRequest } from '@/lib/tradingRules';

type TradeRejection = 'session' | 'stock' | 'quote' | 'cash' | 'shares' | 'positionLimit';
type TradeResult = { ok: true; fill: TradeFill } | { ok: false; reason: TradeRejection };

export async function placeTrade(userId: string, trade: TradeRequest): Promise<TradeResult> {
    return withTransaction(async (tx) => {
        if (!(await lockAccount(tx, userId))) return { ok: false, reason: 'session' };

        const inputs = await readTradeInputs(tx, userId, trade);
        if (!inputs) return { ok: false, reason: 'stock' };
        if (inputs.price === null) return { ok: false, reason: 'quote' };
        if (trade.side === 'BUY') {
            if (!inputs.affordable) return { ok: false, reason: 'cash' };
            if (inputs.heldShares + trade.shares > MAX_TRADE_SHARES) return { ok: false, reason: 'positionLimit' };
        } else if (trade.shares > inputs.heldShares) {
            return { ok: false, reason: 'shares' };
        }

        const fill = await persistFill(tx, userId, trade, inputs.price, inputs.heldShares);
        return { ok: true, fill };
    });
}

export async function startOver(userId: string): Promise<boolean> {
    return withTransaction(async (tx) => {
        if (!(await lockAccount(tx, userId))) return false;
        await resetPortfolio(tx, userId);
        return true;
    })
}