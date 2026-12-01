import { expect, test } from '@playwright/test';
import { closeDatabase, connectDatabase, query } from '../../db/db';

test.beforeAll(() => {
    connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
});

test.beforeEach(async () => {
    await query('TRUNCATE daily_prices, imported_dates');
});

test.afterAll(closeDatabase);

test('Markets shows the empty state before prices are imported', async ({ page }) => {
    await page.goto('/markets');
    await expect(page.getByRole('heading', { name: 'Markets' })).toBeVisible();
    await expect(page.getByText('No closing prices have been imported yet.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Indexes' })).toHaveCount(0);
});

test('Markets shows the latest close, breadth, sectors, and stock rankings', async ({ page }) => {
    await query(`
        INSERT INTO securities
            (symbol, company_name, sector, is_sp500, is_dow30, is_nasdaq)
        VALUES
            ('TESTUP', 'Test Up', 'Technology', true, true, true),
            ('TESTDOWN', 'Test Down', 'Technology', true, false, true),
            ('TESTFLAT', 'Test Flat', 'Health Care', false, true, false),
            ('TESTBUSY', 'Test Busy', 'Technology', false, false, true),
            ('TESTNEW', 'Test New', 'Health Care', true, false, true),
            ('TESTSMALL', 'Test Small', NULL, false, false, true)
        ON CONFLICT (symbol) DO NOTHING
    `);

    await query(`
        INSERT INTO daily_prices
            (security_id, date, open_price, high_price, low_price, close_price, volume)
        SELECT s.id, b.date::date, b.close, b.close, b.close, b.close, b.volume
        FROM (VALUES
            ('TESTUP', '2026-11-25', 100, 10),
            ('TESTUP', '2026-11-27', 110, 1000),
            ('TESTDOWN', '2026-11-25', 200, 10),
            ('TESTDOWN', '2026-11-27', 180, 2000),
            ('TESTFLAT', '2026-11-25', 100, 10),
            ('TESTFLAT', '2026-11-27', 100, 100),
            ('TESTBUSY', '2026-11-25', 10, 10),
            ('TESTBUSY', '2026-11-27', 12, 5000),
            ('TESTNEW', '2026-11-27', 5.12, 3000),
            ('TESTSMALL', '2026-11-25', 0.0100, 10),
            ('TESTSMALL', '2026-11-27', 0.0095, 2500)
        ) AS b(symbol, date, close, volume)
        JOIN securities AS s ON s.symbol = b.symbol
    `);

    await query(`
        INSERT INTO imported_dates (date, row_count)
        VALUES ('2026-11-25', 5), ('2026-11-26', 0),
               ('2026-11-27', 6), ('2026-11-28', 0)
    `);

    await page.goto('/markets');
    await expect(page.locator('time')).toHaveText('November 27, 2026');
    await expect(page.getByText('No closing prices have been imported yet.')).toHaveCount(0);

    const sp500 = page.getByRole('article', { name: 'S&P 500' });
    await expect(sp500).toContainText('0.00%');
    await expect(sp500).toContainText('1 rose');
    await expect(sp500).toContainText('1 fell');
    await expect(page.getByRole('article', { name: 'Dow 30' })).toContainText('+5.00%');
    await expect(page.getByRole('article', { name: 'NASDAQ' })).toContainText('+3.75%');

    const sectors = page.getByRole('region', { name: 'Sectors today' });
    await expect(sectors).toContainText('Technology');
    await expect(sectors).toContainText('+6.67%');

    const gainers = page.getByRole('region', { name: 'Top gainers (S&P 500)' });
    await expect(gainers.getByRole('rowheader')).toHaveText([/^TESTUP/]);

    const losers = page.getByRole('region', { name: 'Top losers (S&P 500)' });
    await expect(losers.getByRole('rowheader')).toHaveText([/^TESTDOWN/]);

    const active = page.getByRole('region', { name: 'Most active' });
    await expect(active.getByRole('rowheader')).toHaveText([
        /^TESTBUSY/, /^TESTNEW/, /^TESTSMALL/, /^TESTDOWN/, /^TESTUP/,
    ]);
    await expect(active.getByText('$0.0095')).toBeVisible();
});