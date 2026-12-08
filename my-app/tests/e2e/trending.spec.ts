/**
 * Use case 2.22 View Trending Stocks
 */
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
    addPrices, createList, createSecurity, createUser, RATING, recentWeekdays, signIn, setupTestDatabase, type TestUser,
} from './support/wolfiehood';

setupTestDatabase();

interface Row {
    rank: number; symbol: string; score: number; investorCount: number; bullishCount: number; bearishCount: number;
    close: string | null; dayChangePercent: number | null;
}

async function trending(request: APIRequestContext): Promise<Row[]> {
    const response = await request.get('/api/trending');
    expect(response.status()).toBe(200);
    return (await response.json()).rows;
}

const scoreOf = async (request: APIRequestContext, symbol: string) =>
    (await trending(request)).find((row) => row.symbol === symbol)?.score;

/** the table's rows as text cells */
async function shownRows(page: Page): Promise<string[][]> {
    return page.getByRole('table').locator('tbody tr').evaluateAll((rows) =>
        rows.map((row) => Array.from(row.querySelectorAll('td'), (cell) => cell.textContent!.trim())));
}

const ago = (days: number) => new Date(Date.now() - days * 86_400_000);

let raters: TestUser[];

test.beforeEach(async () => {
    raters = [];
    for (let n = 1; n <= 4; n++) raters.push(await createUser({ username: `Rater ${n}` }));
});

test('scenario: Joe sees NVDA first, publishes AMD as a Strong Buy, and AMD rises by 1 while AAPL keeps Joe\'s Strong Buy', async ({ page }) => {
    const joe = await createUser({ email: 'joe@shmo.com', username: 'Joe Shmo' });
    for (const symbol of ['AAPL', 'AMD', 'NVDA']) await createSecurity(symbol);
    for (const rater of raters.slice(0, 3)) {
        await createList(rater.id, { publishedAt: ago(10), items: [{ symbol: 'NVDA', rating: RATING.strongBuy }] });
    }
    await createList(raters[3].id, { publishedAt: ago(9), items: [{ symbol: 'AMD', rating: RATING.buy }] });
    await createList(joe.id, {
        publishedAt: ago(7),
        items: [{ symbol: 'AMD', rating: RATING.buy }, { symbol: 'AAPL', rating: RATING.strongBuy }],
    });

    await signIn(page.request, joe);
    await page.goto('/trending');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trending');
    await expect.poll(async () => (await shownRows(page))[0]?.slice(0, 3)).toEqual(['1', 'NVDA', '6']);
    const before = await shownRows(page);
    const amdBefore = before.find((cells) => cells[1] === 'AMD')!;
    const aaplBefore = before.find((cells) => cells[1] === 'AAPL')!;
    expect(amdBefore[2]).toBe('2');
    expect(aaplBefore[2]).toBe('2');

    await page.goto('/lists');
    await page.getByRole('button', { name: 'Create List' }).click();
    const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Edit List' }) });
    await dialog.getByRole('searchbox', { name: 'Add a stock' }).fill('AMD');
    await dialog.getByRole('button', { name: /^AMD\b/ }).click();
    await dialog.getByRole('combobox', { name: 'Rating for AMD' }).selectOption({ label: 'Strong Buy' });
    await dialog.getByRole('button', { name: 'Publish' }).click();
    await expect(dialog).toHaveCount(0);

    await page.goto('/trending');
    await expect.poll(async () => (await shownRows(page)).find((cells) => cells[1] === 'AMD')?.[2]).toBe('3');
    const after = await shownRows(page);
    expect(after.find((cells) => cells[1] === 'AAPL')!.slice(1)).toEqual(aaplBefore.slice(1));
    expect(after.find((cells) => cells[1] === 'AMD')!.slice(3, 6)).toEqual(['2', '2', '0']);
});

test('the table shows rank, symbol, score, investors, bullish and bearish counts, price and day change', async ({ page }) => {
    await createSecurity('KO');
    const [before, last] = recentWeekdays(2);
    await addPrices('KO', [{ date: before, close: 60 }, { date: last, close: 63 }]);
    await createList(raters[0].id, { items: [{ symbol: 'KO', rating: RATING.buy }] });
    await createList(raters[1].id, { items: [{ symbol: 'KO', rating: RATING.strongBuy }] });
    await createList(raters[2].id, { items: [{ symbol: 'KO', rating: RATING.sell }] });
    await createList(raters[3].id, { items: [{ symbol: 'KO', rating: RATING.hold }] });

    await page.goto('/trending');
    await expect(page.getByRole('table')).toBeVisible();
    const headers = await page.getByRole('table').getByRole('columnheader').allTextContents();
    expect(headers.map((header) => header.trim())).toEqual(
        ['Rank', 'Symbol', 'Score', '# of Investors', 'Bullish Count', 'Bearish Count', 'Price', 'Day']);
    await expect.poll(() => shownRows(page)).toEqual([['1', 'KO', '2', '4', '2', '1', '$63.00', expect.stringMatching(/^\+5(\.0+)?%$/)]]);

    expect(await trending(page.request)).toEqual([{
        rank: 1, symbol: 'KO', score: 2, investorCount: 4, bullishCount: 2, bearishCount: 1,
        close: expect.stringMatching(/^63(\.0+)?$/), dayChangePercent: expect.closeTo(5, 2),
    }]);

    await page.getByRole('table').getByRole('link', { name: 'KO' }).click();
    await expect(page).toHaveURL(/\/stock\/KO$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/trending$/);
});

test('a "How the Score Works" section explains the score in plain language', async ({ page }) => {
    await page.goto('/trending');
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: /how the score works/i }) });
    await expect(section).toBeVisible();
    for (const words of [/Strong Buy/i, /Buy/i, /Hold/i, /Strong Sell/i, /sum/i, /most recent/i]) {
        await expect(section).toContainText(words);
    }
});

test('a guest can view it, and with no published ratings it says so', async ({ page }) => {
    await createSecurity('TSLA');
    await createList(raters[0].id, { publishedAt: null, items: [{ symbol: 'TSLA', rating: RATING.strongBuy }] });
    await page.goto('/trending');
    await expect(page.getByText('No stocks have been rated in a published list yet.')).toBeVisible();
    expect(await trending(page.request)).toEqual([]);
});

test('drafts never count', async ({ request }) => {
    for (const symbol of ['KO', 'TSLA']) await createSecurity(symbol);
    await createList(raters[0].id, { publishedAt: ago(3), items: [{ symbol: 'KO', rating: RATING.buy }] });
    await createList(raters[0].id, { publishedAt: null, updatedAt: new Date(), items: [
        { symbol: 'KO', rating: RATING.strongSell }, { symbol: 'TSLA', rating: RATING.strongBuy },
    ] });
    const rows = await trending(request);
    expect(rows.map((row) => [row.symbol, row.score])).toEqual([['KO', 1]]);
});

test('a new list replaces opinions of only the stocks in it; earlier opinions of other stocks still count', async ({ request }) => {
    for (const symbol of ['AMD', 'KO']) await createSecurity(symbol);
    const [first, second] = raters;
    await createList(first.id, { publishedAt: ago(20), items: [{ symbol: 'KO', rating: RATING.buy }, { symbol: 'AMD', rating: RATING.sell }] });
    await createList(first.id, { publishedAt: ago(10), items: [{ symbol: 'KO', rating: RATING.strongSell }] });
    await createList(second.id, { publishedAt: ago(5), items: [{ symbol: 'KO', rating: RATING.buy }] });

    const rows = await trending(request);
    expect(rows.find((row) => row.symbol === 'KO')).toMatchObject({ score: -1, investorCount: 2, bullishCount: 1, bearishCount: 1 });
    expect(rows.find((row) => row.symbol === 'AMD')).toMatchObject({ score: -1, investorCount: 1, bullishCount: 0, bearishCount: 1 });
});

test('deleting the list holding an opinion falls back to the next most recent published list, if any', async ({ page }) => {
    await createSecurity('KO');
    const owner = await createUser({ email: 'owner@example.test', username: 'List Owner' });
    const oldest = await createList(owner.id, { publishedAt: ago(30), items: [{ symbol: 'KO', rating: RATING.buy }] });
    const middle = await createList(owner.id, { publishedAt: ago(20), items: [{ symbol: 'KO', rating: RATING.sell }] });
    const newest = await createList(owner.id, { publishedAt: ago(10), items: [{ symbol: 'KO', rating: RATING.strongSell }] });
    await createList(owner.id, { publishedAt: null, items: [{ symbol: 'KO', rating: RATING.strongBuy }] });

    await signIn(page.request, owner);
    expect(await scoreOf(page.request, 'KO')).toBe(-2);
    expect((await page.request.delete(`/api/lists/${middle}`)).status()).toBe(204);
    expect(await scoreOf(page.request, 'KO')).toBe(-2);
    expect((await page.request.delete(`/api/lists/${newest}`)).status()).toBe(204);
    expect(await scoreOf(page.request, 'KO')).toBe(1);
    expect((await page.request.delete(`/api/lists/${oldest}`)).status()).toBe(204);
    expect(await scoreOf(page.request, 'KO')).toBeUndefined();
});

test('only the top 25 are ranked, with ties in alphabetical order of symbol', async ({ page }) => {
    const symbols: string[] = [];
    for (let n = 29; n >= 0; n--) {
        const symbol = `T${String(n).padStart(2, '0')}`;
        symbols.push(symbol);
        await createSecurity(symbol);
    }
    await createSecurity('ZZZ');
    await createSecurity('AAA');
    await createList(raters[0].id, { items: [...symbols, 'ZZZ'].map((symbol) => ({ symbol, rating: RATING.buy })) });
    await createList(raters[1].id, { items: [{ symbol: 'ZZZ', rating: RATING.buy }, { symbol: 'AAA', rating: RATING.sell }] });

    const expected = ['ZZZ', ...[...symbols].sort().slice(0, 24)];
    const rows = await trending(page.request);
    expect(rows.map((row) => row.symbol)).toEqual(expected);
    expect(rows.map((row) => row.rank)).toEqual(Array.from({ length: 25 }, (_, index) => index + 1));

    await page.goto('/trending');
    await expect.poll(async () => (await shownRows(page)).map((cells) => cells[1])).toEqual(expected);
});
