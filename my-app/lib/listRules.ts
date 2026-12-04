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
    scope: 'myDrafts',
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
    dayChangePercent: string | null;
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
