import 'server-only';

import type { PoolClient } from 'pg';
import { query } from '@/db/db';
import { PortfolioPaging } from '@/lib/portfolioPaging';
import { PortfolioResponse } from '@/lib/portfolioTypes';
import { STARTING_CASH, TradeFill, TradeRequest } from '@/lib//tradingRules';
import { previousTradingSession } from './market';

interface TradeInputs {
    price: string | null;
    affordable: boolean | null;
    heldShares: number;
}

export async function lockAccount(tx: PoolClient, userId: string): Promise<boolean> {
    const result = await tx.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    return result.rowCount === 1;
}

export async function readTradeInputs(tx: PoolClient, userId: string, { securityId, shares }: TradeRequest): Promise<TradeInputs | null> {
    const { rows: [inputs] } = await tx.query<TradeInputs>(`
        SELECT CASE WHEN latest.close_price > 0 THEN latest.close_price::text END AS price,
               u.cash >= latest.close_price * $3::integer AS affordable,
               COALESCE(p.shares, 0) AS "heldShares"
        FROM users AS u
        JOIN securities AS s ON s.id = $2
        LEFT JOIN LATERAL (
            SELECT close_price
            FROM daily_prices
            WHERE security_id = s.id
            ORDER BY date DESC
            LIMIT 1
        ) AS latest ON true
        LEFT JOIN positions AS p ON p.user_id = u.id AND p.security_id = s.id
        WHERE u.id = $1
    `, [userId, securityId, shares]);

    return inputs ?? null;
}

export async function persistFill(tx: PoolClient, userId: string, { securityId, side, shares }: TradeRequest, price: string, heldShares: number): Promise<TradeFill> {
    if (side === 'BUY') {
        await tx.query(`
            INSERT INTO positions (user_id, security_id, shares, avg_cost)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (user_id, security_id) DO UPDATE SET
                avg_cost = (positions.shares * positions.avg_cost + EXCLUDED.shares * EXCLUDED.avg_cost)
                           / (positions.shares + EXCLUDED.shares),
                shares = positions.shares + EXCLUDED.shares
        `, [userId, securityId, shares, price]);
    } else if (shares === heldShares) {
        await tx.query('DELETE FROM positions WHERE user_id = $1 AND security_id = $2', [userId, securityId]);
    } else {
        await tx.query(`
            UPDATE positions
            SET shares = shares - $3::integer
            WHERE user_id = $1 AND security_id = $2
        `, [userId, securityId, shares]);
    }

    const cashShares = side === 'BUY' ? -shares : shares;
    await tx.query(
        'UPDATE users SET cash = cash + $2::numeric * $3::integer WHERE id = $1',
        [userId, price, cashShares]
    );

    const { rows: [fill] } = await tx.query<Omit<TradeFill, 'tradedAt'> & { tradedAt: Date }>(`
        INSERT INTO trades (user_id, security_id, side, shares, price, traded_at)
        VALUES ($1, $2, $3, $4, $5, clock_timestamp())
        RETURNING id, security_id AS "securityId", side, shares, price::text, traded_at AS "tradedAt"
    `, [userId, securityId, side, shares, price]);
    return { ...fill, tradedAt: fill.tradedAt.toISOString() };
}

export async function readPortfolio(userId: string, { tradePage, tradePageSize }: PortfolioPaging): Promise<PortfolioResponse> {
    const [portfolio] = await query<PortfolioResponse>(`
        
    `, [userId, tradePage, tradePageSize, STARTING_CASH]);

    if (portfolio?.positions.some(({ close }) => close === null)) {
        throw new Error('A portfolio position is missing its closing price.')
    }
    return portfolio ?? null
}