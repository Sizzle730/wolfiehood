import { query } from "@/db/db";
import { ListCardSummary, listTitle } from "../listRules";
import { InvestorSearchOptions } from "../investorSearch";
import { PublicHolding, PublicInvestorProfile, PublicPortfolio, type InvestorSearchPage } from "../investorTypes";
import { readPortfolio } from "./portfolio";
import { STARTING_CASH } from "../tradingRules";

interface PublishedListRow {
    id: string;
    description: string | null;
    published_at: Date;
    updated_at: Date;
    preview_symbols: string[];
    stock_count: number;
    like_count: number;
    comment_count: number;
}

export async function readPublicProfile(investorId: string, viewerId: string | null): Promise<PublicInvestorProfile | null> {
    const [user] = await query<{ id: string; username: string; has_avatar: boolean; share_portfolio: boolean }>(`
        SELECT id, username, (avatar IS NOT NULL) AS has_avatar, share_portfolio
        FROM users
        WHERE id = $1`, [investorId]
    );

    if (!user) {
        return null;
    }

    let avatarUrl: string | null = null;
    if (user.has_avatar) {
        avatarUrl = `/api/users/${user.id}/avatar`;
    }

    const rows = await query<PublishedListRow>(`
        SELECT l.id,
            l.description,
            l.published_at,
            l.updated_at,
            ARRAY(SELECT s.symbol
                    FROM list_items li
                    JOIN securities s ON s.id = li.security_id
                    WHERE li.list_id = l.id
                    ORDER BY li.position_index
                    LIMIT 3) AS preview_symbols,
            (SELECT COUNT(*)::int FROM list_items li WHERE li.list_id = l.id) AS stock_count,
            (SELECT COUNT(*)::int FROM list_likes ll WHERE ll.list_id = l.id) AS like_count,
            (SELECT COUNT(*)::int FROM comments c WHERE c.list_id  = l.id) AS comment_count
        FROM lists l
        WHERE l.owner_id = $1
        AND l.published_at IS NOT NULL
        ORDER BY l.published_at DESC, l.id DESC`,
        [investorId]
    );

    const publishedLists: ListCardSummary[] = [];
    for (const row of rows) {
        const publishedAt = row.published_at.toISOString();
        publishedLists.push({
            id: row.id,
            title: listTitle(publishedAt),
            owner: { id: user.id, username: user.username, avatarUrl },
            description: row.description,
            publishedAt,
            updatedAt: row.updated_at.toISOString(),
            previewSymbols: row.preview_symbols,
            stockCount: row.stock_count,
            likeCount: row.like_count,
            commentCount: row.comment_count,
        });
    }

    const profile: PublicInvestorProfile = {
        id: user.id,
        username: user.username,
        avatarUrl,
        publishedLists,
    };

    const isOwnProfile = viewerId !== null && viewerId === user.id;
    if (user.share_portfolio || isOwnProfile) {
        const portfolio = await findPublicPortfolio(user.id);
        if (portfolio !== undefined) {
            profile.portfolio = portfolio;
        }
    }

    return profile;
}

async function findPublicPortfolio(userId: string): Promise<PublicPortfolio | undefined> {
    const portfolio = await readPortfolio(userId, { tradePage: 1, tradePageSize: 1 });
    if (!portfolio) {
        return undefined;
    }
    const holdings: PublicHolding[] = [];
    for (const position of portfolio.positions) {
        holdings.push({
            symbol: position.symbol,
            shares: position.shares,
            avgCost: position.avgCost,
            close: position.close,
            dayChangePercent: position.dayChangePercent,
            value: position.value,
            gainPercent: position.gainPercent,
        });
    }

    return { totalReturn: portfolio.summary.totalReturn, holdings };
}

const sortColumns = {
    totalReturn: 'gain',
    publishedListCount: 'published_count',
    username: 'LOWER(username)',
} as const;


export async function searchInvestors({ q, sort, direction, page, pageSize }: InvestorSearchOptions): Promise<InvestorSearchPage> {
    const order = `${sortColumns[sort]} ${direction === 'ascending' ? 'ASC' : 'DESC'} NULLS LAST, LOWER(username) ASC, id ASC`;
    const [result] = await query<Pick<InvestorSearchPage, 'rows' | 'total'>>(`
        WITH matching AS (
            SELECT id, username, cash, share_portfolio, avatar IS NOT NULL AS has_avatar
            FROM users
            WHERE $1::text IS NULL OR STRPOS(LOWER(username), LOWER($1)) > 0
        ),
        held AS (
            SELECT p.user_id, p.security_id, p.shares
            FROM positions AS p
            JOIN matching AS m ON m.id = p.user_id AND m.share_portfolio
        ),
        quotes AS (
            SELECT h.security_id, latest.close_price
            FROM (SELECT DISTINCT security_id FROM held) AS h
            CROSS JOIN LATERAL (
                SELECT close_price
                FROM daily_prices
                WHERE security_id = h.security_id
                ORDER BY date DESC
                LIMIT 1
            ) AS latest
        ),
        holdings AS (
            SELECT h.user_id, SUM(h.shares * q.close_price) AS value
            FROM held AS h
            JOIN quotes AS q USING (security_id)
            GROUP BY h.user_id
        ),
        published AS (
            SELECT l.owner_id, COUNT(*)::int AS count
            FROM lists AS l
            JOIN matching AS m ON m.id = l.owner_id
            WHERE l.published_at IS NOT NULL
            GROUP BY l.owner_id
        ),
        scored AS (
            SELECT m.id, m.username, m.has_avatar, COALESCE(p.count, 0) AS published_count, CASE WHEN m.share_portfolio THEN m.cash + COALESCE(h.value, 0) - $4::numeric END AS gain
            FROM matching AS m
            LEFT JOIN holdings AS h ON h.user_id = m.id
            LEFT JOIN published AS p ON p.owner_id = m.id
        ),
        requested_page AS (
            SELECT *
            FROM scored
            ORDER BY ${order}
            LIMIT $3::int OFFSET (($2::bigint - 1) * $3::int)
        )
        SELECT (SELECT COUNT(*)::int FROM matching) AS total,
               COALESCE(jsonb_agg(
                   jsonb_build_object(
                       'id', id,
                       'username', username,
                       'avatarUrl', CASE WHEN has_avatar THEN '/api/users/' || id::text || '/avatar' END,
                       'publishedListCount', published_count
                   ) || CASE WHEN gain IS NULL THEN '{}'::jsonb
                             ELSE jsonb_build_object('totalReturn', (gain / $4::numeric)::double precision)
                        END
                   ORDER BY ${order}
               ), '[]'::jsonb) AS rows
        FROM requested_page
    `, [q, page, pageSize, STARTING_CASH]);

    return { ...result, page, pageSize };
}
