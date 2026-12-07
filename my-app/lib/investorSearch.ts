const sorts = ['totalReturn', 'publishedListCount', 'username'] as const;
const directions = ['ascending', 'descending'] as const;
const defaultPageSize = 25;

export interface InvestorSearchOptions {
    q: string | null;
    sort: (typeof sorts)[number];
    direction: (typeof directions)[number];
    page: number;
    pageSize: number;
}

function readChoice<T extends string>(value: string, choices: readonly T[]) {
    return choices.find((choice) => choice === value);
}

function readPage(value: string) {
    return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : 0;
}

export function parseInvestorSearch(params: URLSearchParams): InvestorSearchOptions | null {
    for (const key of ['q', 'sort', 'direction', 'page', 'pageSize']) {
        if (params.getAll(key).length > 1) return null;
    }

    const q = params.get('q')?.trim() ?? null;
    const sort = readChoice(params.get('sort') ?? 'totalReturn', sorts);
    const direction = readChoice(params.get('direction') ?? (sort === 'username' ? 'ascending' : 'descending'), directions);
    const page = readPage(params.get('page') ?? '1');
    const pageSize = readPage(params.get('pageSize') ?? String(defaultPageSize));
    if (q === '' || q?.includes('\0') || !sort || !direction || page < 1 || pageSize < 1 || pageSize > 100) {
        return null;
    }

    return { q, sort, direction, page, pageSize };
}

export function investorsHref({ q, sort, direction, page, pageSize }: InvestorSearchOptions) {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (sort !== 'totalReturn') params.set('sort', sort);
    if (direction !== (sort === 'username' ? 'ascending' : 'descending')) params.set('direction', direction);
    if (page > 1) params.set('page', String(page));
    if (pageSize !== defaultPageSize) params.set('pageSize', String(pageSize));

    const query = params.toString();
    return query ? `/investors?${query}` : '/investors';
}