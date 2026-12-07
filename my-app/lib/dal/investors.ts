import { query } from "@/db/db";
import { ListCardSummary, listTitle } from "../listRules";
import { PublicHolding, PublicInvestorProfile, PublicPortfolio } from "../investorTypes";
import { readPortfolio } from "./portfolio";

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
