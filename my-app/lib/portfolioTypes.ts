import type { TradeFill } from "./tradingRules";

export interface PortfolioSummary {
    cash: string;
    holdingsValue: string;
    equity: string;
    totalReturn: number;
    asOf: string | null;
}

export interface PortfolioPosition {
    securityId: string;
    symbol: string;
    shares: number;
    avgCost: string;
    close: string;
    dayChangePercent: number | null;
    value: string;
    gainPercent: number;
}

export interface TradeHistoryPage {
    rows: (TradeFill & { symbol: string; total: string })[];
    total: number;
    page: number;
    pageSize: number;
}

export interface PortfolioResponse {
    summary: PortfolioSummary;
    positions: PortfolioPosition[];
    tradePage: TradeHistoryPage;
}