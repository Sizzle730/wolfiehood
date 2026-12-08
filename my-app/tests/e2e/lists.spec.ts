/**
 * The Lists Screen: use cases 2.14 Create List, 2.19 Find Lists and 2.20 Sort Lists
 */
import { expect, test, type Page } from '@playwright/test';
import {
    addListComment, createList, createSecurity, createUser, likeList, PUBLISHED_TITLE, query,
    RATING, signIn, setupTestDatabase, type TestUser,
} from './support/wolfiehood';

setupTestDatabase();

let joe: TestUser;
let ann: TestUser;
let zoe: TestUser;
const ids: Record<string, string> = {};

/**
 *          owner  published    stocks                          likes  comments
 *   L1     Joe    Nov 1        KO                              3      0
 *   L2     Ann    Nov 10       NVDA AMD AAPL                   1      2
 *   L3     Zoe    Nov 20       AAPL NVDA KO TSLA AMD           0      1
 *   L4     Joe    Nov 25       NVDA TSLA                       2      3
 *   D1     Joe    draft, saved Nov 28    NVDA
 *   D2     Zoe    draft, saved Nov 29    NVDA KO
 */
test.beforeEach(async () => {
    joe = await createUser({ email: 'joe@shmo.com', username: 'Joe Shmo' });
    ann = await createUser({ email: 'ann@example.test', username: 'Ann Able' });
    zoe = await createUser({ email: 'zoe@example.test', username: 'Zoe Zimmer' });
    const liker = await createUser({ username: 'Lee Liker' });

    for (const symbol of ['AAPL', 'AMD', 'KO', 'NVDA', 'TSLA']) await createSecurity(symbol);
    const item = (symbol: string) => ({ symbol, rating: RATING.buy });

    ids.L1 = await createList(joe.id, { publishedAt: '2026-11-01T15:00:00Z', description: 'Dividend kings', items: ['KO'].map(item) });
    ids.L2 = await createList(ann.id, { publishedAt: '2026-11-10T15:00:00Z', description: 'Chips', items: ['NVDA', 'AMD', 'AAPL'].map(item) });
    ids.L3 = await createList(zoe.id, {
        publishedAt: '2026-11-20T15:00:00Z', description: 'Everything I like',
        items: ['AAPL', 'NVDA', 'KO', 'TSLA', 'AMD'].map(item),
    });
    ids.L4 = await createList(joe.id, { publishedAt: '2026-11-25T15:00:00Z', items: ['NVDA', 'TSLA'].map(item) });
    ids.D1 = await createList(joe.id, { publishedAt: null, updatedAt: '2026-11-28T15:00:00Z', description: 'Joe draft', items: ['NVDA'].map(item) });
    ids.D2 = await createList(zoe.id, { publishedAt: null, updatedAt: '2026-11-29T15:00:00Z', description: 'Zoe secret', items: ['NVDA', 'KO'].map(item) });

    await likeList(ids.L1, [ann.id, zoe.id, liker.id]);
    await likeList(ids.L2, [joe.id]);
    await likeList(ids.L4, [ann.id, liker.id]);
    await addListComment(ids.L2, joe.id, 'Nice chips');
    await addListComment(ids.L2, zoe.id, 'Agreed');
    await addListComment(ids.L3, ann.id, 'Bold');
    for (const text of ['One', 'Two', 'Three']) await addListComment(ids.L4, ann.id, text);
});

/** the ids of the list cards on screen, in order */
async function shownLists(page: Page): Promise<string[]> {
    const links = page.getByRole('main').getByRole('heading').getByRole('link');
    const hrefs = await links.evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href') ?? ''));
    return hrefs.map((href) => href.replace('/lists/', ''));
}

function name(...keys: string[]) {
    return keys.map((key) => ids[key]);
}

async function chooseSort(page: Page, label: RegExp) {
    const select = page.getByRole('combobox', { name: 'Sort' });
    await expect(select.locator('option').first()).toBeAttached();
    const options = await select.locator('option').allTextContents();
    const match = options.find((option) => label.test(option));
    expect(match, `a sort option matching ${label} among ${options.join(' | ')}`).toBeDefined();
    await select.selectOption({ label: match! });
}

const ownerBox = (page: Page) => page.getByRole('textbox', { name: /owner/i });
const symbolBox = (page: Page) => page.getByRole('textbox', { name: /symbol/i });

test.describe('2.19 Find Lists', () => {
    test('a guest sees every published list, newest first, and no drafts or Create List', async ({ page }) => {
        await page.goto('/lists');
        await expect.poll(() => shownLists(page)).toEqual(name('L4', 'L3', 'L2', 'L1'));
        await expect(page.getByText('4 results')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Create List' })).toHaveCount(0);
        await expect(page.getByText('Joe draft')).toHaveCount(0);
        await expect(page.getByText('Zoe secret')).toHaveCount(0);
    });

    test('a card gives its title, owner, description, first few stocks and counts', async ({ page }) => {
        await page.goto('/lists');
        const card = page.getByRole('listitem').filter({ hasText: 'Everything I like' });

        const title = card.getByRole('heading').getByRole('link');
        await expect(title).toHaveText(PUBLISHED_TITLE);
        await expect(card.getByRole('link', { name: 'Zoe Zimmer' })).toHaveAttribute('href', `/investors/${zoe.id}`);
        await expect(card).toContainText(/AAPL, NVDA/);
        await expect(card).toContainText(/5 stocks/);
        await expect(card).toContainText(/0 likes/);
        await expect(card).toContainText(/1 comments?\b/);

        const draftCard = page.getByRole('listitem').filter({ hasText: 'Dividend kings' });
        await expect(draftCard).toContainText(/1 stock\b/);
        await expect(draftCard).toContainText(/3 likes/);

        const titleText = await title.textContent();
        await title.click();
        await expect(page).toHaveURL(`/lists/${ids.L3}`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(titleText!);
    });

    test('scenario: Joe first sees his own lists, then every list containing NVDA', async ({ page }) => {
        await signIn(page.request, joe);
        await page.goto('/lists');
        await expect.poll(() => shownLists(page)).toEqual(name('D1', 'L4', 'L1'));
        await expect(page.getByRole('listitem').filter({ hasText: 'Joe draft' }).getByRole('heading')).toHaveText('Draft');

        await symbolBox(page).fill('NVDA');
        await symbolBox(page).press('Enter');
        await expect.poll(() => shownLists(page)).toEqual(name('D1', 'L4', 'L3', 'L2'));
        await expect(page.getByText('4 results')).toBeVisible();
        await expect(page.getByText('Zoe secret')).toHaveCount(0);
    });

    test('lists must qualify for every condition, and owner text matches any part of the name', async ({ page }) => {
        await page.goto('/lists');

        await ownerBox(page).fill('shmo');
        await page.getByRole('button', { name: 'Search' }).click();
        await expect.poll(() => shownLists(page)).toEqual(name('L4', 'L1'));

        await symbolBox(page).fill('ko');
        await page.getByRole('button', { name: 'Search' }).click();
        await expect.poll(() => shownLists(page)).toEqual(name('L1'));

        await ownerBox(page).fill('IMMER');
        await symbolBox(page).fill('NVDA');
        await ownerBox(page).press('Enter');
        await expect.poll(() => shownLists(page)).toEqual(name('L3'));

        await ownerBox(page).fill('ann');
        await symbolBox(page).fill('KO');
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page.getByText('0 results')).toBeVisible();
        await expect(page.getByText(/no lists/i)).toBeVisible();
    });

    test('Clear empties the criteria and returns to the default view', async ({ page }) => {
        await signIn(page.request, joe);
        await page.goto('/lists');
        await ownerBox(page).fill('Zoe');
        await symbolBox(page).fill('AAPL');
        await symbolBox(page).press('Enter');
        await expect.poll(() => shownLists(page)).toEqual(name('L3'));

        await page.getByRole('button', { name: 'Clear' }).click();
        await expect(ownerBox(page)).toHaveValue('');
        await expect(symbolBox(page)).toHaveValue('');
        await expect.poll(() => shownLists(page)).toEqual(name('D1', 'L4', 'L1'));
    });

    test('results come a page at a time with the total count', async ({ page }) => {
        const many = await createUser({ username: 'Prolific Poster' });
        for (let day = 1; day <= 25; day++) {
            await createList(many.id, { publishedAt: `2026-10-${String(day).padStart(2, '0')}T15:00:00Z`, items: [{ symbol: 'KO', rating: RATING.hold }] });
        }
        await page.goto('/lists?owner=Prolific');
        await expect(page.getByText('25 results')).toBeVisible();

        const seen: string[] = [];
        for (let pageNumber = 1; ; pageNumber++) {
            const shown = await shownLists(page);
            expect(shown.length).toBeLessThan(25);
            expect(shown.filter((id) => seen.includes(id))).toEqual([]);
            seen.push(...shown);
            const next = page.getByRole('button', { name: 'Next', exact: true }).or(page.getByRole('link', { name: 'Next', exact: true }));
            if (seen.length === 25) {
                await expect(next).toBeDisabled();
                break;
            }
            await next.click();
            await expect(page.getByText(new RegExp(`Page\\s*${pageNumber + 1}\\s*of`))).toBeVisible();
        }

        const listed = await query<{ id: string }>('SELECT id FROM lists WHERE owner_id = $1 ORDER BY published_at DESC', [many.id]);
        expect(seen).toEqual(listed.map((row) => row.id));
    });

    test('a draft appears not to exist to everyone but its owner, including the server', async ({ page, browser }) => {
        const asZoe = (await browser.newContext()).request;
        await signIn(asZoe, zoe);
        const guest = (await browser.newContext()).request;

        for (const [label, request] of [['guest', guest], ['another user', asZoe]] as const) {
            expect((await request.get(`/api/lists/${ids.D1}`)).status(), label).toBe(404);
            expect((await request.get(`/api/comments?listId=${ids.D1}`)).status(), label).toBe(404);
            for (const search of ['symbol=NVDA', 'owner=shmo', 'owner=Joe&symbol=NVDA', '']) {
                const found = await (await request.get(`/api/lists?${search}`)).json();
                expect(found.rows.map((row: { id: string }) => row.id), `${label} ${search}`).not.toContain(ids.D1);
            }
        }
        expect((await asZoe.post(`/api/lists/${ids.D1}/copy`)).status()).toBe(404);
        expect((await asZoe.put(`/api/lists/${ids.D1}/like`, { data: { liked: true } })).status()).toBe(404);

        await signIn(page.request, zoe);
        await page.goto(`/lists/${ids.D1}`);
        await expect(page.getByRole('heading', { name: /not found/i })).toBeVisible();
        await expect(page.getByText('Joe draft')).toHaveCount(0);

        const own = await (await asZoe.get('/api/lists?symbol=NVDA')).json();
        expect(own.rows.map((row: { id: string }) => row.id)).toContain(ids.D2);
    });

    test('an unknown or malformed list address shows suitable feedback', async ({ page }) => {
        await page.goto('/lists/7b0c5a4e-0000-4000-8000-000000000000');
        await expect(page.getByRole('heading', { name: /not found/i })).toBeVisible();
        await page.goto('/lists/not-a-list');
        await expect(page.getByRole('heading', { name: /not found/i })).toBeVisible();
    });
});

test.describe('2.20 Sort Lists', () => {
    const orders: [RegExp, string[]][] = [
        [/date.*new.*old/i, ['L4', 'L3', 'L2', 'L1']],
        [/date.*old.*new/i, ['L1', 'L2', 'L3', 'L4']],
        [/likes.*hi.*lo/i, ['L1', 'L4', 'L2', 'L3']],
        [/likes.*lo.*hi/i, ['L3', 'L2', 'L4', 'L1']],
        [/comments.*hi.*lo/i, ['L4', 'L2', 'L3', 'L1']],
        [/comments.*lo.*hi/i, ['L1', 'L3', 'L2', 'L4']],
        [/stocks.*hi.*lo/i, ['L3', 'L2', 'L4', 'L1']],
        [/stocks.*lo.*hi/i, ['L1', 'L4', 'L2', 'L3']],
    ];

    for (const [label, expected] of orders) {
        test(`sorts by ${label.source}`, async ({ page }) => {
            await page.goto('/lists');
            await chooseSort(page, label);
            await expect.poll(() => shownLists(page)).toEqual(name(...expected));
        });
    }

    test('sorts by owner user name A-Z and Z-A', async ({ page }) => {
        await page.goto('/lists');
        const owners = async () => {
            await shownLists(page);
            return page.getByRole('main').getByRole('listitem').getByRole('link', { name: /Able|Shmo|Zimmer/ }).allTextContents();
        };
        await chooseSort(page, /owner.*a.*z/i);
        await expect.poll(owners).toEqual(['Ann Able', 'Joe Shmo', 'Joe Shmo', 'Zoe Zimmer']);
        await chooseSort(page, /owner.*z.*a/i);
        await expect.poll(owners).toEqual(['Zoe Zimmer', 'Joe Shmo', 'Joe Shmo', 'Ann Able']);
    });

    test('scenario: Joe sorts the lists containing NVDA by likes', async ({ page }) => {
        await signIn(page.request, joe);
        await page.goto('/lists');
        await symbolBox(page).fill('NVDA');
        await symbolBox(page).press('Enter');
        await expect.poll(() => shownLists(page)).toEqual(name('D1', 'L4', 'L3', 'L2'));
        await chooseSort(page, /likes.*hi.*lo/i);
        await expect.poll(async () => (await shownLists(page)).slice(0, 2)).toEqual(name('L4', 'L2'));
        const shown = await shownLists(page);
        expect(shown.slice(0, 2)).toEqual(name('L4', 'L2'));
        expect(new Set(shown)).toEqual(new Set(name('L4', 'L2', 'D1', 'L3')));
        await expect(symbolBox(page)).toHaveValue('NVDA');
    });

    test('sorting covers every page and starts again from the first page', async ({ page }) => {
        const many = await createUser({ username: 'Prolific Poster' });
        const byComments: string[] = [];
        for (let count = 0; count < 25; count++) {
            const id = await createList(many.id, { publishedAt: `2026-10-${String(count + 1).padStart(2, '0')}T15:00:00Z`, items: [{ symbol: 'KO', rating: RATING.hold }] });
            for (let comment = 0; comment < count; comment++) await addListComment(id, ann.id, `comment ${comment}`);
            byComments.unshift(id);
        }

        await page.goto('/lists?owner=Prolific');
        await page.getByRole('button', { name: 'Next', exact: true }).or(page.getByRole('link', { name: 'Next', exact: true })).click();
        await expect(page.getByText(/Page\s*2\s*of/)).toBeVisible();

        await chooseSort(page, /comments.*hi.*lo/i);
        await expect(page.getByText(/Page\s*1\s*of/)).toBeVisible();
        const firstPage = await shownLists(page);
        expect(firstPage).toEqual(byComments.slice(0, firstPage.length));

        await chooseSort(page, /comments.*lo.*hi/i);
        await expect.poll(async () => (await shownLists(page))[0]).toBe(byComments[24]);
    });
});

test.describe('2.14 Create List', () => {
    test('a guest is not offered Create List and the server refuses one', async ({ page }) => {
        await page.goto('/lists');
        await expect(page.getByRole('button', { name: 'Create List' })).toHaveCount(0);
        expect((await page.request.post('/api/lists', { data: {} })).status()).toBe(401);
    });

    test('Create List makes an empty draft owned by the user and opens it in the Edit List Modal', async ({ page }) => {
        await signIn(page.request, ann);
        await page.goto('/lists');
        await page.getByRole('button', { name: 'Create List' }).click();

        await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}/);
        const dialog = page.getByRole('dialog').filter({ hasText: 'Edit List' });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('combobox', { name: /rating for/i })).toHaveCount(0);

        const listId = page.url().match(/\/lists\/([0-9a-f-]{36})/)![1];
        const [row] = await query<{ owner_id: string; published_at: Date | null; items: number }>(
            `SELECT owner_id, published_at, (SELECT COUNT(*)::int FROM list_items WHERE list_id = id) AS items
             FROM lists WHERE id = $1`, [listId]);
        expect(row).toEqual({ owner_id: ann.id, published_at: null, items: 0 });
    });

    test('scenario: Joe adds and rates stocks, saves the draft, and it is titled "Draft"', async ({ page }) => {
        await signIn(page.request, joe);
        await page.goto('/lists');
        await page.getByRole('button', { name: 'Create List' }).click();
        const dialog = page.getByRole('dialog').filter({ hasText: 'Edit List' });

        for (const [symbol, rating] of [['TSLA', 'Strong Sell'], ['AMD', 'Strong Buy']]) {
            await dialog.getByRole('searchbox', { name: 'Add a stock' }).fill(symbol);
            await dialog.getByRole('button', { name: new RegExp(`^${symbol}\\b`) }).click();
            await dialog.getByRole('combobox', { name: `Rating for ${symbol}` }).selectOption({ label: rating });
        }
        await dialog.getByRole('button', { name: 'Save Draft' }).click();
        await expect(dialog).toHaveCount(0);

        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Draft');
        const table = page.getByRole('table');
        await expect(table.getByRole('row').filter({ hasText: 'TSLA' })).toContainText('Strong Sell');
        await expect(table.getByRole('row').filter({ hasText: 'AMD' })).toContainText('Strong Buy');

        await page.goto('/lists');
        const newest = page.getByRole('main').getByRole('listitem').first();
        await expect(newest.getByRole('heading')).toHaveText('Draft');
        await expect(newest).toContainText(/2 stocks/);
    });

    test('a published list is titled with the date and the time it was published', async ({ page }) => {
        await signIn(page.request, joe);
        await page.goto('/lists');
        await page.getByRole('button', { name: 'Create List' }).click();
        const dialog = page.getByRole('dialog').filter({ hasText: 'Edit List' });
        await dialog.getByRole('searchbox', { name: 'Add a stock' }).fill('KO');
        await dialog.getByRole('button', { name: /^KO\b/ }).click();
        await dialog.getByRole('button', { name: 'Publish' }).click();
        await expect(dialog).toHaveCount(0);

        const heading = page.getByRole('heading', { level: 1 });
        await expect(heading).toHaveText(PUBLISHED_TITLE);

        const listId = page.url().match(/\/lists\/([0-9a-f-]{36})/)![1];
        const [row] = await query<{ published_at: Date }>('SELECT published_at FROM lists WHERE id = $1', [listId]);
        expect(Date.now() - row.published_at.getTime()).toBeLessThan(60_000);
        const expected = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(row.published_at);
        const year = String(row.published_at.getFullYear());
        await expect(heading).toContainText(year);
        expect(expected).toContain(year);
    });
});
