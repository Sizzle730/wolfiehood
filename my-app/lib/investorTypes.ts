import { ListCardSummary } from "./listRules";

export interface PublicHolding {
    symbol: string;
    shares: number;
    avgCost: string;
    close: string;
    dayChangePercent: number | null;
    value: string;
    gainPercent: number;
}

export interface PublicPortfolio {
    totalReturn: number;
    holdings: PublicHolding[];
}

export interface PublicInvestorProfile {
    id: string;
    username: string;
    avatarUrl: string | null;
    publishedLists: ListCardSummary[];
    portfolio?: PublicPortfolio;
}

export interface InvestorSearchRow {
    id: string;
    username: string;
    avatarUrl: string | null;
    publishedListCount: number;
    totalReturn?: number;
}

export interface InvestorSearchPage {
    rows: InvestorSearchRow[];
    total: number;
    page: number;
    pageSize: number;
}