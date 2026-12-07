import { expect, test } from '@playwright/test';
import { closeDatabase, connectDatabase, query } from '../../db/db';
import type { InvestorSearchPage } from '../../lib/investorTypes';

const top = '10000000-0000-4000-8000-000000000001';
const firstSam = '10000000-0000-4000-8000-000000000002';
const secondSam = '10000000-0000-4000-8000-000000000003';
const hidden = '10000000-0000-4000-8000-000000000004';
const reset = () => query('TRUNCATE users, securities CASCADE');

test.beforeAll(() => connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!));

test.beforeEach(async () => {
    await reset();
    await query(`
        INSERT INTO users (id, email, username, password_hash, cash, share_portfolio) VALUES
            ($1, 'top@example.test', 'Alex Investor', 'fixture', 90000, true),
            ($2, 'tie1@example.test', 'Sam Investor', 'fixture', 100000, true),
            ($3, 'tie2@example.test', 'Sam Investor', 'fixture', 100000, true),
            ($4, 'private@example.test', 'Private Investor', 'fixture', 200000, false)
    `, [top, firstSam, secondSam, hidden]);

    await query(`
        INSERT INTO securities (symbol, company_name) VALUES ('INVEST', 'Investor Fixture');

        INSERT INTO daily_prices (security_id, date, open_price, high_price, low_price, close_price, volume)
        SELECT id, bars.day::date, bars.price, bars.price, bars.price, bars.price, 1
        FROM securities CROSS JOIN (VALUES ('2026-11-25', 100), ('2026-11-27', 150)) AS bars(day, price);

        INSERT INTO positions (user_id, security_id, shares, avg_cost)
        SELECT u.id, s.id, 100, 100
        FROM users AS u CROSS JOIN securities AS s
        WHERE u.email = 'top@example.test';

        INSERT INTO lists (owner_id, published_at)
        SELECT u.id, published.at
        FROM users AS u CROSS JOIN (VALUES (now()), (now()), (NULL::timestamptz)) AS published(at)
        WHERE u.email = 'private@example.test';
    `);
});

test.afterAll(async () => {
    try {
        await reset();
    } finally {
        await closeDatabase();
    }
});

test('guests can search and page investor results with stable sorting and public fields', async ({ request }) => {
    const response = await request.get('/api/investors?q=iNvEsToR');
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');

    const results: InvestorSearchPage = await response.json();
    expect(results).toMatchObject({ total: 4, page: 1, pageSize: 25 });
    expect(results.rows.map((row) => row.id)).toEqual([top, firstSam, secondSam, hidden]);
    expect(results.rows[0]).toEqual({ id: top, username: 'Alex Investor', avatarUrl: null, publishedListCount: 0, totalReturn: 0.05 });
    expect(results.rows[3]).toEqual({ id: hidden, username: 'Private Investor', avatarUrl: null, publishedListCount: 2 });

    const low = await request.get('/api/investors?direction=ascending');
    expect((await low.json() as InvestorSearchPage).rows.map((row) => row.id)).toEqual([firstSam, secondSam, top, hidden]);

    const published = await request.get('/api/investors?sort=publishedListCount&pageSize=1');
    expect((await published.json() as InvestorSearchPage).rows.map((row) => row.id)).toEqual([hidden]);

    const second = await request.get('/api/investors?q=sAm&sort=username&page=2&pageSize=1');
    expect(await second.json()).toMatchObject({ total: 2, page: 2, pageSize: 1, rows: [{ id: secondSam }] });

    const pastEnd = await request.get('/api/investors?page=9');
    expect(await pastEnd.json()).toEqual({ total: 4, page: 9, pageSize: 25, rows: [] });

    const email = await request.get('/api/investors?q=example.test');
    expect(await email.json()).toMatchObject({ total: 0, rows: [] });

    for (const input of ['q=', 'sort=cash', 'direction=asc', 'page=0', 'page=1&page=2', 'pageSize=101']) {
        expect((await request.get(`/api/investors?${input}`)).status()).toBe(400);
    }
    await query('UPDATE users SET share_portfolio = false WHERE id = $1', [top]);
    
    const updated = await request.get('/api/investors?q=Alex');
    expect((await updated.json() as InvestorSearchPage).rows[0]).not.toHaveProperty('totalReturn');
});

test('a guest can search, sort, page, clear, and open an Investor profile', async ({ page }) => {
    await page.goto('/investors?pageSize=1');
    await expect(page.getByRole('heading', { name: 'Investors', exact: true })).toBeVisible();
    await expect(page.getByText('+$5,000.00', { exact: false })).toBeVisible();

    const search = page.getByRole('searchbox', { name: 'Investor username' });
    await search.fill('sAm');
    await search.press('Enter');
    await expect(page.getByRole('status')).toHaveText('2 results');

    await page.getByRole('combobox', { name: 'Sort' }).selectOption('username:ascending');
    await expect(page).toHaveURL('/investors?q=sAm&sort=username&pageSize=1');
    await page.getByRole('link', { name: 'Next', exact: true }).click();
    await expect(page.getByRole('link', { name: /Sam Investor/ })).toHaveAttribute('href', `/investors/${secondSam}`);
    await expect(page.getByText('Page 2 of 2')).toBeVisible();

    await search.fill('no match');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('No investors found.')).toBeVisible();

    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page).toHaveURL('/investors');
    await expect(search).toHaveValue('');
    await expect(page.getByRole('status')).toHaveText('4 results');
    await expect(page.getByRole('link', { name: /Private Investor/ })).toContainText('Total return Private');

    await page.getByRole('link', { name: /Alex Investor/ }).click();
    await expect(page).toHaveURL(`/investors/${top}`);
    await expect(page.getByRole('heading', { name: 'Alex Investor', exact: true })).toBeVisible();
});