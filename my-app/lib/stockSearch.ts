import type { StockSearchOptions } from "@/lib/marketTypes";

export class StockSearchInputError extends Error {}

function readValue(params: URLSearchParams, name: string): string | null {
    const values = params.getAll(name);
    if (values.length === 0) return null;

    const value = values[0].trim();
    if (values.length !== 1 || value.length === 0 || value.includes('\0')) {
        throw new StockSearchInputError(`${name} must have one nonempty value.`);
    }

    return value;
}

function readChoice<T extends string>(params: URLSearchParams, name: string, choices: readonly T[]): T | null {
    const value = readValue(params, name);
    if (value === null) return null;

    const choice = choices.find((allowed) => allowed === value);
    if (choice === undefined) {
        throw new StockSearchInputError(`${name} must be one of ${choices.join(', ')}.`);
    }

    return choice;
}

function readPrice(params: URLSearchParams, name: string): number | null {
    const value = readValue(params, name);
    if (value === null) return null;

    const price = Number(value);
    if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(price)) {
        throw new StockSearchInputError(`${name} must be a nonnegative number.`);
    }

    return price;
}

function readPositiveInteger(params: URLSearchParams, name: string, fallback: number): number {
    const value = readValue(params, name);
    if (value === null) return fallback;

    const number = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 1) {
        throw new StockSearchInputError(`${name} must be a positive integer.`);
    }

    return number;
}

export function parseStockSearch(params: URLSearchParams): StockSearchOptions {
    const minPrice = readPrice(params, 'minPrice');
    const maxPrice = readPrice(params, 'maxPrice');
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
        throw new StockSearchInputError('minPrice must be less than or equal to maxPrice');
    }

    const pageSize = readPositiveInteger(params, 'pageSize', 25);
    if (pageSize > 100) {
        throw new StockSearchInputError('pageSize must be 100 or less');
    }

    return {
        q: readValue(params, 'q'),
        index: readChoice(params, 'index', ['SP500', 'DOW30', 'NASDAQ']),
        sector: readValue(params, 'sector'),
        type: readChoice(params, 'type', ['STOCK', 'ETF']),
        minPrice,
        maxPrice,
        sort: readChoice(params, 'sort', ['symbol', 'name', 'price', 'dayChangePercent', 'volume']) ?? 'symbol',
        direction: readChoice(params, 'direction', ['asc', 'desc']) ?? 'asc',
        page: readPositiveInteger(params, 'page', 1),
        pageSize
    };
}

export function marketSearchHref(options: StockSearchOptions): string {
    const defaults: Record<string, string | number> = {
        sort: 'symbol',
        direction: 'asc',
        page: 1,
        pageSize: 25,
    };
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(options)) {
        if (value !== null && value !== defaults[name]) {
            params.set(name, String(value));
        }
    }

    const query = params.toString();
    return query ? `/markets?${query}` : '/markets'
}