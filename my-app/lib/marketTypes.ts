export type MarketIndex = 'SP500' | 'DOW30' | 'NASDAQ';

export interface StockSearchRow {
    id: string;
    symbol: string;
    companyName: string;
    exchange: string | null;
    sector: string | null;
    close: string | null;
    dayChangePercent: number | null;
    volume: string | null;
};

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