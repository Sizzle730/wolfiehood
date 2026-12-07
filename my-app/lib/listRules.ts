import { UUID_PATTERN } from "./definitions";

export const LIST_SORTS = ['date', 'likes', 'comments', 'owner', 'stockCount'] as const;
export type ListSort = (typeof LIST_SORTS)[number];
export type SortDirection  = 'asc' | 'desc';
export type ListScope = 'browse' | 'myDrafts';

export const LIST_PAGE_SIZE = 20;

export interface ListQuery {
    owner: string;
    symbol: string;
    scope: ListScope;
    sort: ListSort;
    direction: SortDirection;
    page: number;
    pageSize: number;
}

export const DEFAULT_LIST_QUERY: ListQuery = {
    owner: '',
    symbol: '',
    scope: 'browse',
    sort: 'date',
    direction: 'desc',
    page: 1,
    pageSize: LIST_PAGE_SIZE,
};

export interface ListCardSummary {
    id: string;
    title: string;
    owner: {
        id: string;
        username: string;
        avatarUrl: string | null;
    };
    description: string | null;
    publishedAt: string | null;
    updatedAt: string;
    previewSymbols: string[];
    stockCount: number;
    likeCount: number;
    commentCount: number;
}

export interface ListSearchPage {
    rows: ListCardSummary[];
    total: number;
    page: number;
    pageSize: number;
}

export const SORT_OPTIONS: { label: string; sort: ListSort; direction: SortDirection }[] = [
    { label: 'Date (New-Old)', sort: 'date', direction: 'desc' },
    { label: 'Date (Old-New)', sort: 'date', direction: 'asc' },
    { label: 'Likes (Hi-Lo)', sort: 'likes', direction: 'desc' },
    { label: 'Likes (Lo-Hi)', sort: 'likes', direction: 'asc' },
    { label: 'Comments (Hi-Lo)', sort: 'comments', direction: 'desc' },
    { label: 'Comments (Lo-Hi)', sort: 'comments', direction: 'asc' },
    { label: 'Owner (A-Z)', sort: 'owner', direction: 'asc' },
    { label: 'Owner (Z-A)', sort: 'owner', direction: 'desc' },
    { label: 'Number of stocks (Hi-Lo)', sort: 'stockCount', direction: 'desc' },
    { label: 'Number of stocks (Lo-Hi)', sort: 'stockCount', direction: 'asc' },
];

export function hasListFilters(query: ListQuery): boolean {
    return query.owner !== '' || query.symbol !== '';
}

type ParseResult = { ok: true; query: ListQuery } | { ok: false; message: string };

export function parseListQuery(params: URLSearchParams): ParseResult {
    const query: ListQuery = { ... DEFAULT_LIST_QUERY };

    query.owner = (params.get('owner') ?? '').trim();
    query.symbol = (params.get('symbol') ?? '').trim().toUpperCase();

    const sort = params.get('sort');
    if (sort !== null) {
        if (!(LIST_SORTS as readonly string[]).includes(sort)) {
            return { ok: false, message: `sort must be one of ${LIST_SORTS.join(', ')}`};
        }
        query.sort = sort as ListSort;
    }

    const direction = params.get('direction');
    if (direction !== null) {
        if (direction !== 'asc' && direction !== 'desc') {
            return { ok: false, message: 'direction must be asc or desc'};
        }
        query.direction = direction;
    }

    const scope = params.get('scope');
    if (scope !== null) {
        if (scope !== 'browse' && scope !== 'myDrafts') {
            return { ok: false, message: 'scope must be browse or myDrafts'};
        }
        query.scope = scope;
    }

    const page = params.get('page');
    if (page !== null) {
        const pageNumber = Number(page);
        if (!Number.isInteger(pageNumber) || pageNumber < 1) {
            return { ok: false, message: 'page must be an integer and at least 1'};
        }
        query.page = pageNumber;
    }

    const pageSize = params.get('pageSize');
    if (pageSize !== null) {
        const sizeNumber = Number(pageSize);
        if (!Number.isInteger(sizeNumber) || sizeNumber < 1 || sizeNumber > 100) {
            return { ok: false, message: 'pageSize must be an integer, at least 1, and less than or equal to 100'};
        }
        query.pageSize = sizeNumber;
    }
    
    return { ok: true, query };
}

export function ListQueryToSearch(query: ListQuery): string {
    const params = new URLSearchParams();
    
    if (query.owner !== '') {
        params.set('owner', query.owner);
    }
    if (query.symbol !== '') {
        params.set('symbol', query.symbol);
    }
    if (query.scope !== DEFAULT_LIST_QUERY.scope) {
        params.set('scope', query.scope);
    }
    if (query.sort !== DEFAULT_LIST_QUERY.sort) {
        params.set('sort', query.sort);
    }
    if (query.direction !== DEFAULT_LIST_QUERY.direction) {
        params.set('direction', query.direction);
    }
    if (query.page !== 1) {
        params.set('page', String(query.page));
    }
    
    const text = params.toString();
    if (text == '') {
        return '';
    }
    return `?${text}`;
}

const TITLE_FORMAT = new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
});

const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York',
});

export function listTitle(publishedAt: string | null): string {
    if (publishedAt === null) {
        return 'Draft';
    }
    return TITLE_FORMAT.format(new Date(publishedAt));
}

export function formatDay(isoDateTime: string): string {
    return DAY_FORMAT.format(new Date(isoDateTime));
}

export type Rating = -2 | -1 | 0 | 1 | 2;

export const RATING_LABELS: Record<Rating, string> = {
    2: 'Strong Buy',
    1: 'Buy',
    0: 'Hold',
    [-1]: 'Sell',
    [-2]: 'Strong Sell',
};

export interface ListItemDetail {
    securityId: string;
    symbol: string;
    companyName: string;
    rating: Rating;
    close: string | null;
    dayChangePercent: number | null;
    targetPrice: string | null;
    note: string | null;
    positionIndex: number;
}

export interface ListPermissions {
    canEdit: boolean;
    canDelete: boolean;
    canCopy: boolean;
    canLike: boolean;
}

export interface ListDetail extends ListCardSummary {
    items: ListItemDetail[];
    liked: boolean;
    permissions: ListPermissions;
}

export interface LikeState {
    liked: boolean;
    likeCount: number;
}

export function formatPrice(amount: string | null): string {
    if (amount === null) {
        return '-';
    }
    return Number(amount).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function formatPercent(percent: number | null): string {
    if (percent === null) {
        return '-';
    }
    let sign = '';
    if (percent > 0) {
        sign = '+';
    }
    return `${sign}${percent.toFixed(2)}%`;
}

export const RATING_CHOICES: Rating[] = [-2, -1, 0, 1, 2];

export interface FirstListItemInput {
    securityId: string;
    rating: Rating;
}

export function parseFirstListItem(body: unknown): FirstListItemInput | null {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
    if (Object.keys(body).some((key) => key !== 'securityId' && key !== 'rating')) return null;

    const { securityId, rating } = body as Record<string, unknown>;
    if (typeof securityId !== 'string' || !UUID_PATTERN.test(securityId)) return null;

    const validRating = RATING_CHOICES.find((choice) => choice === rating);
    return validRating === undefined ? null : { securityId, rating: validRating };
}

export interface DraftItem {
    securityId: string;
    symbol: string;
    companyName: string;
    rating: Rating;
    targetPrice: string;
    note: string;
}

export interface DraftState {   // modal's copy
    description: string;
    items: DraftItem[];
}

export interface DraftSnapshot {    // request body
    description: string | null;
    items: {
        securityId: string;
        rating: Rating;
        targetPrice: string | null;
        note: string | null;
    }[];
}

const TARGET_PRICE_PATTERN = /^(?=[0-9.]*[1-9])[0-9]+(?:\.[0-9]+)?$/;

export function targetPriceProblem(targetPrice: string) {
    const trimmed = targetPrice.trim();
    if (trimmed === '') {
        return null;
    } 

    if (!TARGET_PRICE_PATTERN.test(trimmed)) {
        return 'Target must be a dollar amount above 0';
    }
    return null;
}

export function toDraftSnapshot(draft: DraftState): DraftSnapshot { // turns modal's copy into request body
    const description = draft.description.trim();
    const items: DraftSnapshot['items'] = [];

    for (const item of draft.items) {
        const targetPrice = item.targetPrice.trim();
        const note = item.note.trim();
        items.push({
            securityId: item.securityId,
            rating: item.rating,
            targetPrice: targetPrice === '' ? null : targetPrice,
            note: note === '' ? null : note,
        });
    }

    return { description: description === '' ? null : description, items };
}

export function toDraftState(list: ListDetail): DraftState {
    const items: DraftItem[] = [];
    
    for (const item of list.items) {
        items.push({
            securityId: item.securityId,
            symbol: item.symbol,
            companyName: item.companyName,
            rating: item.rating,
            targetPrice: item.targetPrice ?? '',
            note: item.note ?? '',
        });
    }
    return { description: list.description ?? '', items };
}

type SnapshotResult = { ok: true; snapshot: DraftSnapshot }
                    | { ok: false; message: string };

export function parseDraftSnapshot(body: unknown, mustHaveItems: boolean): SnapshotResult { // mustHaveItems for when a list is being published
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return { ok: false, message: 'The request body must be a JSON object '};
    }

    const record = body as Record<string, unknown>;

    let description: string | null = null;

    if (typeof record.description === 'string') {
        description = record.description.trim() === '' ? null : record.description.trim();
    }
    else if (record.description !== null) {
        return { ok: false, message: 'description must be text or null' };
    }

    if (!Array.isArray(record.items)) {
        return { ok: false, message: 'items must be an array' };
    }
    if (mustHaveItems && record.items.length === 0) {
        return { ok: false, message: 'A list with no stocks cannot be published.'};
    }

    const items: DraftSnapshot['items'] = [];
    const seenSecurityIds = new Set<string>;

    for (const entry of record.items) {
        if (typeof entry !== 'object' || entry === null) {
            return { ok: false, message: 'Each item must be an object'}
        }
        
        const item = entry as Record<string, unknown>;
        
        if (typeof item.securityId !== 'string' || !/^[0-9a-f-]{36}$/i.test(item.securityId))
        {
            return { ok: false, message: 'Each item needs a valid securityId.'};
        }

        if (seenSecurityIds.has(item.securityId)) {
            return { ok: false, message: 'A stock may appear in a list only once.'};
        }
        seenSecurityIds.add(item.securityId);

        if (!(RATING_CHOICES as unknown[]).includes(item.rating)) {
            return { ok: false, message: 'Each rating must be -2, -1, 0, 1, or 2'};
        }

        let targetPrice: string | null = null;
        if (typeof item.targetPrice === 'string' && item.targetPrice.trim() !== '') {
            if (targetPriceProblem(item.targetPrice) !== null) {
                return { ok: false, message: 'Each target price must be a dollar amount above 0' };
            }
            targetPrice = item.targetPrice.trim();
        }
        else if (item.targetPrice !== undefined && item.targetPrice !== null && item.targetPrice !== '') {
            return { ok: false, message: 'TargetPrice must be text or null'};
        }

        let note: string | null = null;
        if (typeof item.note === 'string' && item.note.trim() !== '') {
            note = item.note.trim();
        }
        else if (item.note !== undefined && item.note !== null && item.note !== '') {
            return { ok: false, message: 'Note must be text or null' };
        }

        items.push({ securityId: item.securityId,
                     rating: item.rating as Rating,
                     targetPrice,
                     note
        });
    }

    return { ok: true, snapshot: { description, items }};

}