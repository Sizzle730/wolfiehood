export type MarketIndex = 'SP500' | 'DOW30' | 'NASDAQ';
export type StockSort = 'symbol' | 'name' | 'price' | 'dayChangePercent' | 'volume';

export interface StockSearchRow {
    id: string;
    symbol: string;
    companyName: string;
    exchange: string | null;
    sector: string | null;
    close: string | null;
    dayChangePercent: number | null;
    volume: string | null;
    securityType?: 'STOCK' | 'ETF' | null;
};

export interface StockSearchOptions {
    q: string | null;
    index: MarketIndex | null;
    sector: string | null;
    type: 'STOCK' | 'ETF' | null;
    minPrice: number | null;
    maxPrice: number | null;
    sort: StockSort;
    direction: 'asc' | 'desc';
    page: number;
    pageSize: number;
}

export interface StockSearchPage {
    rows: StockSearchRow[];
    total: number;
    page: number;
    pageSize: number;
}

export interface StockDetail {
    id: string;
    symbol: string;
    companyName: string;
    exchange: string | null;
    sector: string | null;
    subIndustry: string | null;
    indexMemberships: MarketIndex[];
    market: {
        asOf: string;
        close: string;
        dayChangePercent: number | null;
        open: string | null;
        dayHigh: string | null;
        dayLow: string | null;
        volume: string | null;
        averageVolume: string | null;
        fiftyTwoWeekHigh: string | null;
        fiftyTwoWeekLow: string | null;
        marketCap: string | null;
        peRatio: number | null;
    } | null;
    returns: {
        oneWeek: number | null;
        oneMonth: number | null;
        threeMonths: number | null;
        sixMonths: number | null;
        oneYear: number | null;
    };
    fundamentals: {
        fiscalYear: number | null;
        revenue: string | null;
        netIncome: string | null;
        eps: string | null;
        assets: string | null;
        liabilities: string | null;
        equity: string | null;
    } | null;
    ratingSummary: {
        strongBuy: number;
        buy: number;
        hold: number;
        sell: number;
        strongSell: number;
        averageTargetPrice: string | null;
    };
}

export interface MarketIndexSummary {
    index: MarketIndex;
    dayChangePercent: number | null;
    advancers: number;
    decliners: number;
    comparedMembers: number
}

export interface MarketSectorSummary {
    sector: string;
    dayChangePercent: number | null;
}

export interface MarketOverview {
    asOf: string | null;
    indexSummaries: MarketIndexSummary[];
    sectorSummaries: MarketSectorSummary[];
    gainers: StockSearchRow[];
    losers: StockSearchRow[];
    mostActive: StockSearchRow[];
}