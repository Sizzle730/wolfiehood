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

export async function resetPortfolio(tx: PoolClient, userId: string): Promise<void> {
    await tx.query('DELETE FROM positions WHERE user_id = $1', [userId]);
    await tx.query('DELETE FROM trades WHERE user_id = $1', [userId]);
    await tx.query('UPDATE users SET cash = $2 WHERE id = $1', [userId, STARTING_CASH]);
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
        WITH valued_positions AS (
            SELECT p.security_id, s.symbol, p.shares, p.avg_cost, latest.close_price,
                   p.shares * latest.close_price AS value,
                   ((latest.close_price / p.avg_cost - 1) * 100)::double precision AS gain_percent,
                   ((latest.close_price - prior.close_price) * 100 / NULLIF(prior.close_price, 0))::double precision AS day_change_percent
            FROM positions as p
            JOIN securities as s ON s.id = p.security_id
            LEFT JOIN LATERAL (
                SELECT date, close_price
                FROM daily_prices
                WHERE security_id = p.security_id
                ORDER BY date DESC
                LIMIT 1
            ) AS latest ON true
            LEFT JOIN LATERAL (${previousTradingSession}) AS previous ON true
            LEFT JOIN daily_prices AS prior ON prior.security_id = p.security_id AND prior.date = previous.date
            WHERE p.user_id = $1
        ),
        totals AS (
            SELECT COALESCE(SUM(value), 0) AS holdings_value
            FROM valued_positions
        ),
        history AS (
            SELECT t.id, t.security_id, t.side, t.shares, t.price, t.traded_at, s.symbol
            FROM trades as t
            JOIN securities AS s ON s.id = t.security_id
            WHERE t.user_id = $1
            ORDER BY t.traded_at DESC, t.id DESC
            LIMIT $3::integer OFFSET (($2::bigint - 1) * $3::integer)
        )
        SELECT jsonb_build_object(
                'cash', trim_scale(u.cash)::text,
                'holdingsValue', trim_scale(totals.holdings_value)::text,
                'equity', trim_scale(u.cash + totals.holdings_value)::text,
                'totalReturn', ((u.cash + totals.holdings_value) / $4::numeric - 1)::double precision,
                'asOf', (SELECT date::text FROM daily_prices ORDER BY date DESC LIMIT 1)
            ) AS summary,
            COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'securityId', security_id, 'symbol', symbol, 'shares', shares,
                    'avgCost', trim_scale(avg_cost)::text, 'close', close_price::text,
                    'dayChangePercent', day_change_percent, 'value', trim_scale(value)::text,
                    'gainPercent', gain_percent
                ) ORDER BY symbol)
                FROM valued_positions
            ), '[]'::jsonb) AS positions,
            jsonb_build_object(
                'rows', COALESCE((
                    SELECT jsonb_agg(jsonb_build_object(
                        'id', id, 'securityId', security_id, 'symbol', symbol,
                        'side', side, 'shares', shares, 'price', price::text,
                        'total', trim_scale(price * shares)::text, 'tradedAt', traded_at
                    ) ORDER BY traded_at DESC, id DESC)
                    FROM history
                ), '[]'::jsonb),
                'total', (SELECT COUNT(*)::integer FROM trades WHERE user_id = $1),
                'page', $2::bigint, 'pageSize', $3::integer
            ) AS "tradePage"
        FROM users as u
        CROSS JOIN totals
        WHERE u.id = $1
    `, [userId, tradePage, tradePageSize, STARTING_CASH]);

    if (portfolio?.positions.some(({ close }) => close === null)) {
        throw new Error('A portfolio position is missing its closing price.')
    }
    return portfolio ?? null
}