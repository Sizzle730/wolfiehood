import { expect, test } from '@playwright/test';
import { closeDatabase, connectDatabase, query } from '../../db/db';

test.beforeAll(() => {
    connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
});

test.beforeEach(async () => {
    await query('TRUNCATE daily_prices, imported_dates');
    await query(`
        INSERT INTO securities
            (symbol, company_name, sector, security_type, is_nasdaq)
        VALUES
            ('WFAAA', 'Find Fixture Alpha', 'Technology', 'Stock', true),
            ('WFAAB', 'Find Fixture Beta', 'Technology', 'Stock', true),
            ('WFAAC', 'Find Fixture Gamma', 'Technology', 'Stock', true),
            ('WFETF', 'Find Fixture Fund', 'Technology', 'ETF', true),
            ('WFHEALTH', 'Find Fixture Health', 'Health Care', 'Stock', false)
        ON CONFLICT (symbol) DO NOTHING
    `);
    await query(`
        INSERT INTO daily_prices
            (security_id, date, open_price, high_price, low_price, close_price, volume)
        SELECT s.id, DATE '2026-11-27', f.close, f.close, f.close, f.close, 1000000
        FROM (VALUES
            ('WFAAA', 30), ('WFAAB', 10), ('WFAAC', 20),
            ('WFETF', 25), ('WFHEALTH', 2)
        ) AS f(symbol, close)
        JOIN securities AS s ON s.symbol = f.symbol
    `);
});

test.afterAll(closeDatabase);

test(`a guest can open "Find Stocks" and follow a stock symbol`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Continue as Guest' }).click();

    const search = page.getByRole('region', { name: 'Find Stocks' });
    await expect(search.getByRole('heading', { name: 'Find Stocks' })).toBeVisible();

    const fundRow = search.getByRole('row', { name: /WFETF/ });
    await expect(fundRow.getByText('ETF', { exact: true })).toBeVisible();

    const stock = search.getByRole('link', { name: 'WFAAA', exact: true });
    await expect(stock).toHaveAttribute('href', '/stock/WFAAA');
    await stock.click();
    await expect(page.getByRole('heading', { name: 'WFAAA' })).toBeVisible();
});

test('filters, sorts, pages and clears while preserving browser history', async ({ page }) => {
    await page.goto('/markets?pageSize=2');

    const search = page.getByRole('region', { name: 'Find Stocks' });
    const symbols = search.getByRole('rowheader').getByRole('link');
    await search.getByLabel('Symbol or name').fill('find fixture');
    await search.getByLabel('Index', { exact: true }).selectOption('NASDAQ');
    await search.getByLabel('Sector', { exact: true }).selectOption('Technology');
    await search.getByLabel('Security type').selectOption('STOCK');
    await search.getByLabel('Minimum price').fill('10');
    await search.getByLabel('Maximum price').fill('30');
    await search.getByRole('button', { name: 'Search' }).click();
    await expect(search.getByText('3 results', { exact: true })).toBeVisible();
    await expect(symbols).toHaveText(['WFAAA', 'WFAAB']);

    await search.getByLabel('Sort', { exact: true }).selectOption('price:desc');
    await expect(page).toHaveURL(/[?&]direction=desc/);
    await expect(symbols).toHaveText(['WFAAA', 'WFAAC']);

    await search.getByRole('link', { name: 'Next' }).click();
    await expect(search.getByText('Page 2 of 2')).toBeVisible();
    await expect(symbols).toHaveText(['WFAAB']);

    await page.goBack();
    await expect(symbols).toHaveText(['WFAAA', 'WFAAC']);
    await expect(search.getByLabel('Symbol or name')).toHaveValue('find fixture');

    await page.goForward();
    await expect(symbols).toHaveText(['WFAAB']);

    await search.getByRole('button', { name: 'Clear' }).click();
    await expect(page).toHaveURL('/markets');
    await expect(search.getByLabel('Symbol or name')).toHaveValue('');
    await expect(search.getByLabel('Sort', { exact: true })).toHaveValue('symbol:asc');
    await expect(search.getByRole('link', { name: 'WFETF', exact: true })).toBeVisible();
});

test('shows a filter error and an empty result state', async ({ page }) => {
    await page.goto('/markets');

    const filters = page.getByRole('form', { name: 'Stock filters' });
    await filters.getByLabel('Minimum price').fill('30');
    await filters.getByLabel('Maximum price').fill('10');
    await filters.getByRole('button', { name: 'Search' }).click();
    await expect(filters.getByRole('alert')).toContainText('minPrice');
    await expect(page).toHaveURL('/markets');
    await filters.getByRole('button', { name: 'Clear' }).click();
    await expect(filters.getByLabel('Minimum price')).toHaveValue('');
    await filters.getByLabel('Symbol or name').fill('no-matching-security');
    await filters.getByRole('button', { name: 'Search' }).click();

    await expect(page.getByText('No securities match your filters.')).toBeVisible();
    await expect(page.getByText('0 results', { exact: true })).toBeVisible();
});