import 'server-only';
import { query, withTransaction } from '@/db/db';
import { hasListFilters, ListQuery, ListSearchPage, listTitle, ListCardSummary, ListItemDetail, Rating, ListDetail, LikeState, DraftSnapshot} from '../listRules';
import { previousTradingSession } from './market';
import { TrendingRow } from '../trendingTypes';
import type { PoolClient } from 'pg';
import type { FirstListItemInput } from '../listRules';

const SORT_COLUMNS: Record<ListQuery['sort'], string> = {
    date: 'sort_date',
    likes: 'like_count',
    comments: 'comment_count',
    owner: 'owner_sort',
    stockCount: 'stock_count',
};

interface ListCardRow {
    id: string;
    description: string | null;
    published_at: Date | null;
    updated_at: Date;
    owner_id: string;
    owner_name: string;
    owner_has_avatar: boolean;
    preview_symbols: string[];
    stock_count: number;
    like_count: number;
    comment_count: number;
}

export async function findVisibleLists(viewerId: string | null, listQuery: ListQuery): Promise<ListSearchPage> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    function addValue(value: unknown): string {
        values.push(value);
        return `$${values.length}`;
    }

    if (listQuery.scope === 'myDrafts') {   // if no search params
        if (viewerId === null) {
            conditions.push(`FALSE`); 
        }
        else {      
            conditions.push(`l.owner_id = ${addValue(viewerId)} AND l.published_at IS NULL`);  // if user is a guest show only published lists
        }
    }
    else if (!hasListFilters(listQuery)) {
        if (viewerId !== null) {
            conditions.push(`l.owner_id = ${addValue(viewerId)}`);
        } 
        else {
            conditions.push('l.published_at IS NOT NULL');
        }
    }
    else {  // if there are search params
        if (viewerId !== null) {
            conditions.push(`l.published_at IS NOT NULL OR l.owner_id = ${addValue(viewerId)}`);    // show only published lists of other users or drafts of the current user
        }
        else {
            conditions.push('l.published_at IS NOT NULL');
        }

        if (listQuery.owner !== '') {
            conditions.push(`u.username ILIKE ${addValue(`%${listQuery.owner}%`)}`);
        }
        if (listQuery.symbol !== '') {
            conditions.push(
                `EXISTS (SELECT 1
                            FROM list_items li
                            JOIN securities s ON s.id = li.security_id
                            WHERE li.list_id = l.id AND s.symbol = ${addValue(listQuery.symbol)})`
            );
        }
    }
    const whereClause = conditions.map((condition) => `(${condition})`).join(' AND ');

    const [countRow] = await query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
            FROM lists l
            JOIN users u ON u.id = l.owner_id
            WHERE ${whereClause}`, values
    );

    const sortColumn = SORT_COLUMNS[listQuery.sort];
    const direction = listQuery.direction === 'asc' ? 'ASC' : 'DESC';
    const limit = addValue(listQuery.pageSize);
    const offset = addValue((listQuery.page - 1) * listQuery.pageSize);

    const rows = await query<ListCardRow>(
        `SELECT l.id,
                l.description,
                l.published_at,
                l.updated_at,
                u.id AS owner_id,
                u.username AS owner_name,
                (u.avatar IS NOT NULL) AS owner_has_avatar,
                lower(u.username) AS owner_sort,
                COALESCE(l.published_at, l.updated_at) AS sort_date,
                ARRAY(SELECT s.symbol
                        FROM list_items li
                        JOIN securities s ON s.id = li.security_id
                        WHERE li.list_id = l.id
                        ORDER BY li.position_index 
                        LIMIT 3) AS preview_symbols,
                (SELECT COUNT(*)::int FROM list_items li WHERE li.list_id = l.id) AS stock_count,
                (SELECT COUNT(*)::int FROM list_likes ll WHERE ll.list_id = l.id) AS like_count,
                (SELECT COUNT(*)::int FROM comments c WHERE c.list_id = l.id) AS comment_count
                FROM lists l
                JOIN users u ON u.id = l.owner_id
                WHERE ${whereClause}
                ORDER BY ${sortColumn} ${direction}, id ASC
                LIMIT ${limit} OFFSET ${offset}`, 
                values
    );

    const cards: ListCardSummary[] = [];
    for (const row of rows) {
        const publishedAt = row.published_at === null ? null : row.published_at.toISOString();
        cards.push({
            id: row.id,
            title: listTitle(publishedAt),
            owner: {
                id: row.owner_id,
                username: row.owner_name,
                avatarUrl: row.owner_has_avatar ? `/api/users/${row.owner_id}/avatar` : null,
            },
            description: row.description,
            publishedAt,
            updatedAt: row.updated_at.toISOString(),
            previewSymbols: row.preview_symbols,
            stockCount: row.stock_count,
            likeCount: row.like_count,
            commentCount: row.comment_count,
        });
    }
    return { rows: cards, total: countRow.total, page: listQuery.page, pageSize: listQuery.pageSize };
}

async function readSecuritySymbol(client: PoolClient, securityId: string): Promise<string | null> {
    const { rows: [security] } = await client.query<{ symbol: string }>(
        'SELECT symbol FROM securities WHERE id = $1 FOR KEY SHARE',
        [securityId],
    );
    return security?.symbol ?? null;
}

async function appendDraftItem(client: PoolClient, listId: string, item: FirstListItemInput): Promise<boolean> {
    const result = await client.query(`
        INSERT INTO list_items (list_id, security_id, rating, position_index)
        SELECT $1::uuid, $2::uuid, $3::smallint, COALESCE(MAX(position_index) + 1, 0)
        FROM list_items
        WHERE list_id = $1
        ON CONFLICT (list_id, security_id) DO NOTHING
    `, [listId, item.securityId, item.rating]);
    return result.rowCount === 1;
}

export async function insertDraft(ownerId: string, firstItem?: FirstListItemInput) {
    return withTransaction(async (client) => {
        const symbol = firstItem ? await readSecuritySymbol(client, firstItem.securityId) : null;
        if (firstItem && symbol === null) return null;

        const { rows: [row] } = await client.query<{ id: string; updated_at: Date }>(
            'INSERT INTO lists (owner_id) VALUES ($1) RETURNING id, updated_at',
            [ownerId],
        );
        if (firstItem) await appendDraftItem(client, row.id, firstItem);

        return {
            id: row.id,
            updatedAt: row.updated_at.toISOString(),
            previewSymbols: symbol === null ? [] : [symbol],
        };
    });
}

export async function findListAccess(viewerId: string | null, listId: string): Promise<{ ownerId: string; isPublished: boolean } | null> {
    const [row] = await query<{ owner_id: string; is_published: boolean }>(
        `SELECT owner_id, (published_at IS NOT NULL) AS is_published
            FROM lists
            WHERE id = $1
            AND (published_at IS NOT NULL OR owner_id = $2)`,
            [listId, viewerId]
    );
    
    if (!row) {
        return null;
    }
    return { ownerId: row.owner_id, isPublished: row.is_published };
}

export interface ListItemRow {
    security_id: string;
    symbol: string;
    company_name: string;
    rating: number;
    close: string | null;
    day_change_percent: number | null;
    target_price: string | null;
    note: string | null;
    position_index: number;
}

async function findListItems(listId: string): Promise<ListItemDetail[]> {
    const rows = await query<ListItemRow>(
        `SELECT li.security_id,
                s.symbol,
                s.company_name,
                li.rating,
                latest.close_price::text AS close,
                ((latest.close_price - prior_bar.close_price) * 100 / NULLIF(prior_bar.close_price, 0))::double precision
                    AS day_change_percent,
                li.target_price::text AS target_price,
                li.note,
                li.position_index
            FROM list_items li
            JOIN securities s ON s.id = li.security_id
            LEFT JOIN LATERAL (
                SELECT date, close_price
                FROM daily_prices
                WHERE security_id = s.id
                ORDER BY date DESC
                LIMIT 1
                ) AS latest ON true
                 LEFT JOIN LATERAL (${previousTradingSession}) AS previous ON true
                 LEFT JOIN daily_prices prior_bar
                    ON prior_bar.security_id = s.id AND prior_bar.date = previous.date
                WHERE li.list_id = $1
                ORDER BY li.position_index`,
                [listId]
    );

    const items: ListItemDetail[] = []
    for (const row of rows) {
        items.push({
            securityId: row.security_id,
            symbol: row.symbol,
            companyName: row.company_name,
            rating: row.rating as Rating,
            close: row.close,
            dayChangePercent: row.day_change_percent,
            targetPrice: row.target_price,
            note: row.note,
            positionIndex: row.position_index,
        });
    }
    return items;
}

export async function findVisibileListById(viewerId: string | null, listId: string): Promise<ListDetail | null> {
    const [row] = await query<ListCardRow>(
        `SELECT l.id,
                l.description,
                l.published_at,
                l.updated_at,
                u.id AS owner_id,
                u.username AS owner_name,
                (u.avatar IS NOT NULL) AS owner_has_avatar,
                ARRAY(SELECT s.symbol
                        FROM list_items li
                        JOIN securities s ON s.id = li.security_id
                        WHERE li.list_id = l.id
                        ORDER BY li.position_index 
                        LIMIT 3) AS preview_symbols,
                (SELECT COUNT(*)::int FROM list_items li WHERE li.list_id = l.id) AS stock_count,
                (SELECT COUNT(*)::int FROM list_likes ll WHERE ll.list_id = l.id) AS like_count,
                (SELECT COUNT(*)::int FROM comments c WHERE c.list_id = l.id) AS comment_count
                FROM lists l
                JOIN users u ON u.id = l.owner_id
                WHERE l.id = $1
                AND (l.published_at IS NOT NULL OR l.owner_id = $2)`, 
                [listId, viewerId]
    );

    if (!row) {
        return null;
    }

    let publishedAt: string | null = null;
    if (row.published_at !== null) {
        publishedAt = row.published_at.toISOString();
    }

    let avatarUrl: string | null = null;
    if (row.owner_has_avatar) {
        avatarUrl = `/api/users/${row.owner_id}/avatar`;
    }

    const items = await findListItems(listId);

    let liked = false;
    if (viewerId !== null) {
        const [likeRow] = await query<{ liked: boolean }>(
            'SELECT EXISTS (SELECT 1 FROM list_likes WHERE list_id = $1 AND user_id = $2) AS liked',
            [listId, viewerId]
        );
        liked = likeRow.liked;
    }

    const isSignedIn = viewerId !== null;
    const isOwner = isSignedIn && viewerId === row.owner_id;
    const isDraft = publishedAt === null;

    return {
        id: row.id,
        title: listTitle(publishedAt),
        owner: { id: row.owner_id, username: row.owner_name, avatarUrl },
        description: row.description,
        publishedAt,
        updatedAt: row.updated_at.toISOString(),
        previewSymbols: row.preview_symbols,
        stockCount: row.stock_count,
        likeCount: row.like_count,
        commentCount: row.comment_count,
        items,
        liked,
        permissions: {
            canEdit: isOwner && isDraft,
            canDelete: isOwner,
            canCopy: isSignedIn,
            canLike: isSignedIn,
        },
    }
}

export async function deleteList(listId: string): Promise<void> {
    await query('DELETE FROM lists WHERE id = $1', [listId]);
}

export async function copyList(ownerId: string, sourceListId: string): Promise<string> {
    return withTransaction(async (client) => {
        const newList = await client.query<{ id: string }>(
            `INSERT INTO lists (owner_id, description)
            SELECT $1, description FROM lists WHERE id = $2
            RETURNING id`,
            [ownerId, sourceListId]
        );
        const newListId = newList.rows[0].id;

        await client.query(
            `INSERT INTO list_items (list_id, security_id, rating, target_price, note, position_index)
            SELECT $1, security_id, rating, target_price, note, position_index
                FROM list_items
                WHERE list_id = $2`,
                [newListId, sourceListId]
        );
        return newListId;
    });
}

export async function setListLike(userId: string, listId: string, liked: boolean): Promise<LikeState> {
    if (liked) {
        await query(
            'INSERT INTO list_likes (user_id, list_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [userId, listId]
        );
    }
    else {
        await query(
            'DELETE FROM list_likes WHERE user_id = $1 AND list_id = $2',
        [userId, listId])
    }

    const [countRow] = await query<{ like_count: number }>(
        'SELECT COUNT(*)::int AS like_count FROM list_likes WHERE list_id = $1',
        [listId]
    );

    return { liked, likeCount: countRow.like_count };
}

export type DraftWriteResult = 'saved' | 'notFound' | 'notOwner' | 'published' | 'unknownStock';

async function lockVisibleList(client: PoolClient, ownerId: string, listId: string) {
    const { rows: [list] } = await client.query<{ owner_id: string; published_at: Date | null }>(
        `SELECT owner_id, published_at
         FROM lists
         WHERE id = $1 AND (published_at IS NOT NULL OR owner_id = $2)
         FOR UPDATE`,
        [listId, ownerId]
    );
    return list ?? null;
}

export async function addStockToDraft(ownerId: string, listId: string, item: FirstListItemInput): Promise<DraftWriteResult | 'duplicate'> {
    return withTransaction(async (client) => {
        const list = await lockVisibleList(client, ownerId, listId);
        if (!list) return 'notFound';
        if (list.owner_id !== ownerId) return 'notOwner';
        if (list.published_at !== null) return 'published';
        if (await readSecuritySymbol(client, item.securityId) === null) return 'unknownStock';
        if (!(await appendDraftItem(client, listId, item))) return 'duplicate';
        await client.query('UPDATE lists SET updated_at = clock_timestamp() WHERE id = $1', [listId]);
        return 'saved';
    });
}

export async function writeDraft(ownerId: string, listId: string, snapshot: DraftSnapshot, publish: boolean): Promise<DraftWriteResult> {
    return withTransaction(async (client) => {
        const list = await lockVisibleList(client, ownerId, listId);
        if (!list) {
            return 'notFound';
        }
        if (list.owner_id !== ownerId) {
            return 'notOwner';
        }
        if (list.published_at !== null) {
            return 'published';
        }

        const securityIds: string[] = [];
        for (const item of snapshot.items) {
            securityIds.push(item.securityId);
        }

        const existing = await client.query<{ count: number }>(
            'SELECT COUNT(*)::int AS count FROM securities WHERE id = ANY($1::uuid[])',
            [securityIds]
        );
        if (existing.rows[0].count !== securityIds.length) {
            return 'unknownStock';
        }

        await client.query(
            'UPDATE lists SET description = $1, updated_at = now() WHERE id = $2',
            [snapshot.description, listId]
        );

        await client.query('DELETE FROM list_items WHERE list_id = $1', [listId]);

        for (let index = 0; index < snapshot.items.length; index++) {
            const item = snapshot.items[index];
            await client.query(
                `INSERT INTO list_items (list_id, security_id, rating, target_price, note, position_index)
                VALUES ($1, $2, $3, $4, $5, $6)`,
                [
                    listId,
                    item.securityId,
                    item.rating,
                    item.targetPrice,
                    item.note,
                    index,
                ]
            );
        }

        if (publish) {
            await client.query('UPDATE lists SET published_at = now() WHERE id = $1', [listId]);
        }

        return 'saved';
    })
}

interface TrendingQueryRow {
    symbol: string;
    score: number;
    investor_count: number;
    bullish_count: number;
    bearish_count: number;
    close: string | null;
    day_change_percent: number | null;
}

export async function rankTrending(limit: number): Promise<TrendingRow[]> {
    const rows = await query<TrendingQueryRow>(
        `WITH opinions AS (
            SELECT DISTINCT ON (l.owner_id, li.security_id)
                l.owner_id,
                li.security_id,
                li.rating
            FROM list_items li
            JOIN lists l ON l.id = li.list_id
            WHERE l.published_at IS NOT NULL
            ORDER BY l.owner_id, li.security_id, l.published_at DESC, l.id DESC
        ),
        scores AS (
            SELECT security_id,
                SUM(rating)::int AS score,
                COUNT(*)::int AS investor_count,
                COUNT(*) FILTER (WHERE rating > 0)::int AS bullish_count,
                COUNT(*) FILTER (WHERE rating < 0)::int AS bearish_count
            FROM opinions
            GROUP BY security_id
        ),
        ranked AS (
            SELECT scores.*, s.symbol
            FROM scores
            JOIN securities s ON s.id = scores.security_id
            ORDER BY scores.score DESC, s.symbol ASC
            LIMIT $1
        )
        SELECT ranked.symbol,
               ranked.score,
               ranked.investor_count,
               ranked.bullish_count,
               ranked.bearish_count,
               latest.close_price::text AS close,
               ((latest.close_price - prior_bar.close_price) * 100 / NULLIF(prior_bar.close_price, 0))::double precision AS day_change_percent
        FROM ranked
        LEFT JOIN LATERAL (
            SELECT date, close_price
            FROM daily_prices
            WHERE security_id = ranked.security_id
            ORDER BY date DESC
            LIMIT 1)
            AS latest ON true
        LEFT JOIN LATERAL (${previousTradingSession}) AS previous ON true
        LEFT JOIN daily_prices prior_bar
            ON prior_bar.security_id = ranked.security_id AND prior_bar.date = previous.date
        ORDER BY ranked.score DESC, ranked.symbol ASC`,
        [limit]
    );

    const trending: TrendingRow[] = [];
    for (let index = 0; index < rows.length; index++) {
        const row = rows[index];
        trending.push({
            rank: index + 1,
            symbol: row.symbol,
            score: row.score,
            investorCount: row.investor_count,
            bullishCount: row.bullish_count,
            bearishCount: row.bearish_count,
            close: row.close,
            dayChangePercent: row.day_change_percent,
        });
    }
    return trending;
}