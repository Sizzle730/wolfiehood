export const DEFAULT_TRADE_PAGE_SIZE = 25;

export interface PortfolioPaging {
    tradePage: number;
    tradePageSize: number;
}

function positiveInteger(params: URLSearchParams, name: string, fallback: number): number | null {
    const values = params.getAll(name);
    if (values.length === 0) return fallback;
    if (values.length !== 1 || !/^\d+$/.test(values[0])) return null;

    const value = Number(values[0]);
    return Number.isSafeInteger(value) && value >= 1 ? value : null;
}

export function parsePortfolioPaging(params: URLSearchParams): PortfolioPaging | null {
    const tradePage = positiveInteger(params, 'tradePage', 1);
    const tradePageSize = positiveInteger(params, 'tradePageSize', DEFAULT_TRADE_PAGE_SIZE);
    if (tradePage === null || tradePageSize === null || tradePageSize > 100) return null;
    return { tradePage, tradePageSize };
}

export function portfolioHref(page: number, pageSize: number): string {
    const params = new URLSearchParams();
    if (page !== 1) params.set('tradePage', String(page));
    if (pageSize !== DEFAULT_TRADE_PAGE_SIZE) params.set('tradePageSize', String(pageSize));
    return params.size ? `/portfolio/${params}` : '/portfolio';
}