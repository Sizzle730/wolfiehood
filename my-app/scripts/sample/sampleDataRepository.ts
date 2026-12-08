import { Pool, PoolClient } from "pg";
import { GeneratedData, HistoricalCloses } from "./sampleTypes";
import { STARTING_CASH } from "@/lib/tradingRules";

export async function requireEmptyUsers(tx: PoolClient): Promise<void> {
    const result = await tx.query<{ has_users: boolean }>(
        'SELECT EXISTS (SELECT 1 FROM users) AS has_users'
    );

    if (result.rows[0].has_users) {
        throw new Error('There are already users. Run npm run sample:reset to start over.');
    }
}

export async function clearUserData(tx: PoolClient): Promise<void> {
    await tx.query('TRUNCATE users CASCADE');
}

export async function readHistoricalCloses(tx: PoolClient, poolSize: number): Promise<HistoricalCloses> {
    const stockResult = await tx.query<{ id: string; symbol: string }>(`
        SELECT s.id, s.symbol
        FROM securities AS s
        WHERE EXISTS (
            SELECT 1 FROM daily_prices AS p
            WHERE p.security_id = s.id
            AND p.date = (SELECT MAX(date) FROM daily_prices)
        )
        ORDER BY s.is_dow30 DESC, s.is_sp500 DESC, s.market_cap DESC NULLS LAST, s.symbol ASC
        LIMIT $1`,
        [poolSize]
    );

    if (stockResult.rows.length === 0) {
        throw new Error('There is no market data. Run npm import:universe and npm import:prices first.')
    }

    const ids = stockResult.rows.map((row) => row.id);
    const symbols = stockResult.rows.map((row) => row.symbol);

    const priceResult = await tx.query<{ security_id: string; date: string; close: string }>(`
        SELECT security_id, date::text AS date, close_price::text AS close
        FROM daily_prices
        WHERE security_id = ANY($1::uuid[]) AND close_price > 0
        ORDER BY date ASC, security_id ASC`,
        [ids]
    );

    const dates: string[] = [];
    const dayIndexByDate = new Map<string, number>();

    for (const row of priceResult.rows) {
        if (!dayIndexByDate.has(row.date)) {
            dayIndexByDate.set(row.date, dates.length);
            dates.push(row.date);
        }
    }

    const stockIndexById = new Map<string, number>();
    ids.forEach((id, index) => stockIndexById.set(id, index));

    const closes: (number | null)[][] = ids.map(() => new Array(dates.length).fill(null));
    const closeTexts: (string | null)[][] = ids.map(() => new Array(dates.length).fill(null));

    for (const row of priceResult.rows) {
        const stock = stockIndexById.get(row.security_id)!;
        const day = dayIndexByDate.get(row.date)!;
        closes[stock][day] = Number(row.close);
        closeTexts[stock][day] = row.close;
    }

    const latestClose = closes.map((row) => {
        for (let day = row.length - 1; day >= 0; day--) {
            const close = row[day];
            if (close !== null) {
                return close;
            }
        }
        return 1;
    });

    return { ids, symbols, dates, closes, closeTexts, latestClose };
}

export async function saveGeneratedData(tx: PoolClient, data: GeneratedData): Promise<void> {
    await insertRows(tx, 'users', [
        { name: 'id', type: 'uuid' },
        { name: 'email', type: 'text' },
        { name: 'username', type: 'text' },
        { name: 'password_hash', type: 'text' },
        { name: 'share_portfolio', type: 'boolean' },
        { name: 'created_at', type: 'timestamptz' },
    ], data.users.map((user) => 
        [user.id, user.email, user.username, user.passwordHash, user.sharePortfolio, toIso(user.createdAt)]
    ));

    await insertRows(tx, 'lists', [
        { name: 'id', type: 'uuid' },
        { name: 'owner_id', type: 'uuid' },
        { name: 'description', type: 'text' },
        { name: 'updated_at', type: 'timestamptz' },
        { name: 'published_at', type: 'timestamptz' },
    ], data.lists.map((list) =>
        [list.id, list.ownerId, list.description, toIso(list.updatedAt), toIso(list.publishedAt)]
    ));

    await insertRows(tx, 'list_items', [
        { name: 'list_id', type: 'uuid' },
        { name: 'security_id', type: 'uuid' },
        { name: 'rating', type: 'smallint' },
        { name: 'target_price', type: 'numeric' },
        { name: 'note', type: 'text' },
        { name: 'position_index', type: 'integer' },
    ], data.items.map((item) =>
        [item.listId, item.securityId, item.rating, item.targetPrice, item.note, item.positionIndex]
    ));

    await insertRows(tx, 'list_likes', [
        { name: 'list_id', type: 'uuid' },
        { name: 'user_id', type: 'uuid' },
    ], data.listLikes);

    await insertRows(tx, 'comments', [
        { name: 'id', type: 'uuid' },
        { name: 'author_id', type: 'uuid' },
        { name: 'security_id', type: 'uuid' },
        { name: 'list_id', type: 'uuid' },
        { name: 'content', type: 'text' },
        { name: 'edited', type: 'boolean' },
        { name: 'created_at', type: 'timestamptz' },
    ], data.comments.map((comment) =>
        [comment.id, comment.authorId, comment.securityId, comment.listId, comment.content, comment.edited, toIso(comment.createdAt)]
    ));

    await insertRows(tx, 'replies', [
        { name: 'id', type: 'uuid' },
        { name: 'comment_id', type: 'uuid' },
        { name: 'author_id', type: 'uuid' },
        { name: 'content', type: 'text' },
        { name: 'edited', type: 'boolean' },
        { name: 'created_at', type: 'timestamptz' },
    ], data.replies.map((reply) =>
        [reply.id, reply.commentId, reply.authorId, reply.content, reply.edited, toIso(reply.createdAt)]
    ));
    
    await insertRows(tx, 'comment_likes', [
        { name: 'user_id', type: 'uuid' },
        { name: 'comment_id', type: 'uuid' },
    ], data.commentLikes);

    await insertRows(tx, 'reply_likes', [
        { name: 'user_id', type: 'uuid' },
        { name: 'reply_id', type: 'uuid' },
    ], data.replyLikes);

    await insertRows(tx, 'trades', [
        { name: 'id', type: 'uuid' },
        { name: 'user_id', type: 'uuid' },
        { name: 'security_id', type: 'uuid' },
        { name: 'side', type: 'text' },
        { name: 'shares', type: 'integer' },
        { name: 'price', type: 'numeric' },
        { name: 'traded_at', type: 'timestamptz' },
    ], data.trades.map((trade) =>
        [trade.id, trade.userId, trade.securityId, trade.side, trade.shares, trade.price, toIso(trade.tradedAt)]
    ));

    await insertRows(tx, 'positions', [
        { name: 'user_id', type: 'uuid' },
        { name: 'security_id', type: 'uuid' },
        { name: 'shares', type: 'integer' },
        { name: 'avg_cost', type: 'numeric' },
    ], data.positions.map((position) =>
        [position.userId, position.securityId, position.shares, position.avgCost]
    ));


    await tx.query(`
        UPDATE users AS u
        SET cash = $1::numeric - totals.net_spent
        FROM (
            SELECT user_id,
                SUM(CASE WHEN side = 'BUY' THEN price * shares ELSE -(price * shares) END) AS net_spent
            FROM trades
            GROUP BY user_id
        ) AS totals
        WHERE totals.user_id = u.id`,
        [STARTING_CASH]
    );

}

interface Column {
    name: string;
    type: string;
}

//  sends each column as one array instead of having one INSERT per row
async function insertRows(tx: PoolClient, table: string, columns: Column[], rows: unknown[][]): Promise<void> {
    const CHUNK_SIZE = 5000;

    const columnNames = columns.map((column) => column.name).join(', ');
    const arrayParameters = columns.map((column, index) => `$${index + 1}::${column.type}[]`).join(', ');
    const sql = `INSERT INTO ${table} (${columnNames})
                 SELECT * FROM UNNEST(${arrayParameters})`;
    
    for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
        const chunk = rows.slice(start, start + CHUNK_SIZE);

        const columnArrays = columns.map((_column, columnIndex) => chunk.map((row) => row[columnIndex]));
        await tx.query(sql, columnArrays);
    }
}

function toIso(ms: number | null): string | null {
    if (ms === null) {
        return null;
    }
    return new Date(ms).toISOString();
}