import { ListCardSummary } from "./listRules";

export const STARTING_CASH = 100000;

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