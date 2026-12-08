
export const DEFAULT_SEED = 316;
export const DAY_MS = 1000 * 60 * 60 * 24;

export const SHARED_PASSWORD = 'password';

export interface SampleSize {
    users: number;
    lists: number;
    comments: number;
    replies: number;
    trades: number;
    listLikes: number;
    commentLikes: number;
    replyLikes: number;
    stockPool: number;  // the total number of stocks that are traded and talked about
    maxListsPerUser: number;
}

export const SAMPLE_SIZES: Record<'full' | 'small', SampleSize> = {
    full: {
        users: 500, lists: 2000, comments: 20000, replies: 5000, trades: 50000,
        listLikes: 5000, commentLikes: 5000, replyLikes: 1000, stockPool: 200, maxListsPerUser: 20
    },
    small: { // for e2e tests
        users: 20, lists: 60, comments: 200, replies: 50, trades: 600,
        listLikes: 100, commentLikes: 80, replyLikes: 20, stockPool: 30, maxListsPerUser: 5
    },
};

export interface SampleConfig { // example: npm run sample:generate -- --seed=730 --size=small --reference-date=2026-12-01
    seed: number;
    sizeName: 'full' | 'small';
    size: SampleSize;
    referenceDate: string | null;
}

export function readSampleConfig(options: string[]): SampleConfig {
    let seed = DEFAULT_SEED;
    let sizeName: 'full' | 'small' = 'full';
    let referenceDate: string | null = null;

    for (const option of options) {
        if (option.startsWith('--seed=')) {
            seed = Number(option.slice(7));
            if (!Number.isInteger(seed)) {
                throw new Error('--seed must be an integer');
            }
        }
        else if (option.startsWith('--size=')) {
            const value = option.slice(7);
            if (value !== 'full' && value !== 'small') {
                throw new Error('--size must be either full or small');
            }
            sizeName = value;
        }
        else if (option.startsWith('--reference-date=')) {
            const value = option.slice(17);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
                throw new Error('--reference-date must be in YYYY-MM-DD format');
            }
            referenceDate = value;
        }
        else {
            throw new Error(`Unknown option ${option}. Maybe check spaces?`);
        }
    }

    return { seed, sizeName, size: SAMPLE_SIZES[sizeName], referenceDate };
}

export interface HistoricalCloses {
    ids: string[];
    symbols: string[];
    dates: string[];
    closes: (number | null)[][];    // closes[stock][day]
    closeTexts: (string | null)[][];
    latestClose: number[];
}

export interface SampleUser {
    id: string;
    email: string;
    username: string;
    passwordHash: string;
    sharePortfolio: boolean;
    createdAt: number;
}

export interface TradeRow {
    id: string;
    userId: string;
    securityId: string;
    side: 'BUY' | 'SELL';
    shares: number;
    price: string;
    tradedAt: number;
}

export interface PositionRow {
    userId: string;
    securityId: string;
    shares: number;
    avgCost: string;
}

export interface ListRow {
    id: string;
    ownerId: string;
    description: string | null;
    updatedAt: number;
    publishedAt: number | null;
}

export interface ListItemRow {
    listId: string;
    securityId: string;
    rating: number;
    targetPrice: string | null;
    note: string | null;
    positionIndex: number;
}

export interface CommentRow {
    id: string;
    authorId: string;
    securityId: string | null;
    listId: string | null;
    content: string;
    edited: boolean;
    createdAt: number;
}

export interface ReplyRow {
    id: string;
    commentId: string;
    authorId: string;
    content: string;
    edited: boolean;
    createdAt: number;
}

export type Pair = [string, string];    // for likes

export interface GeneratedData {
    users: SampleUser[];
    trades: TradeRow[];
    positions: PositionRow[];
    lists: ListRow[];
    items: ListItemRow[];
    listLikes: Pair[];
    comments: CommentRow[];
    replies: ReplyRow[];
    commentLikes: Pair[];
    replyLikes: Pair[];
}

export interface SampleSummary {
    users: number;
    lists: number;
    comments: number;
    replies: number;
    trades: number;
    likes: number;
}
