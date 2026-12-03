import 'server-only';
import { query } from '@/db/db';
import { hasListFilters, ListQuery, ListSearchPage, listTitle, ListCardSummary} from '../listRules';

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
    const whereClause = conditions.join(' AND ');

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
                (SELECT COUNT(*)::int FROM list_likes ll WHERE Lll.list_id = l.id) AS like_count,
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

export async function insertDraft(ownerId: string): Promise<{ id: string; updatedAt: string }> {
    const [row] = await query<{ id: string; updated_at: Date }>(
        'INSERT INTO lists (owner_id) VALUES ($1) RETURNING id, updated_at',
        [ownerId]);
    return { id: row.id, updatedAt: row.updated_at.toISOString() };
}
