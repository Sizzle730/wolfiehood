
export const TRENDING_LIMIT = 25;

export interface TrendingRow {
    rank: number;
    symbol: string;
    score: number;
    investorCount: number;
    bullishCount: number;
    bearishCount: number;
    close: string | null;
    dayChangePercent: number | null;
}
