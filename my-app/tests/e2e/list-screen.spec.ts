/**
 * The List Screen: use cases 2.15 Edit List, 2.17 Copy List, 2.18 Delete List and 2.21 Like List
 */
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import {
    addListComment, createList, createSecurity, createUser, likeList, PUBLISHED_TITLE, query, RATING,
    securityId, signIn, setupTestDatabase, type TestUser,
} from './support/wolfiehood';

setupTestDatabase();

let joe: TestUser;
let jane: TestUser;

test.beforeEach(async () => {
    joe = await createUser({ email: 'joe@shmo.com', username: 'Joe Shmo' });
    jane = await createUser({ email: 'jane@doe.com', username: 'Jane Doe' });
    await createSecurity('AAPL', { name: 'Apple Inc.' });
    await createSecurity('AMD', { name: 'Advanced Micro Devices' });
    await createSecurity('KO', { name: 'Coca-Cola Company' });
    await createSecurity('NVDA', { name: 'NVIDIA Corporation' });
});

interface StoredItem { symbol: string; rating: number; target_price: string | null; note: string | null }

async function storedList(listId: string) {
    const [list] = await query<{ owner_id: string; description: string | null; published_at: Date | null }>(
        'SELECT owner_id, description, published_at FROM lists WHERE id = $1', [listId]);
    const items = await query<StoredItem>(
        `SELECT s.symbol, li.rating, li.target_price::text AS target_price, li.note
         FROM list_items li JOIN securities s ON s.id = li.security_id
         WHERE li.list_id = $1 ORDER BY li.position_index`, [listId]);
    return list === undefined ? undefined : { ...list, items };
}

const editDialog = (page: Page) =>
    page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Edit List' }) });

const undoButton = (page: Page) => editDialog(page).getByRole('button', { name: /^(undo|↶)$/i });
const redoButton = (page: Page) => editDialog(page).getByRole('button', { name: /^(redo|↷)$/i });
const draftSymbols = (page: Page) => editDialog(page).getByRole('combobox', { name: /^Rating for / })
    .evaluateAll((selects) => selects.map((select) => select.getAttribute('aria-label')!.replace('Rating for ', '')));

/** the symbols in the List Screen's table, top to bottom */
const tableSymbols = (page: Page) => page.getByRole('table').locator('tbody tr td:first-child').allTextContents();

async function addStock(page: Page, symbol: string) {
    const dialog = editDialog(page);
    await dialog.getByRole('searchbox', { name: 'Add a stock' }).fill(symbol);
    await dialog.getByRole('button', { name: new RegExp(`^${symbol}\\b`) }).click();
    await expect(dialog.getByRole('combobox', { name: `Rating for ${symbol}` })).toBeVisible();
}

async function newRequest(browser: Browser, user?: TestUser): Promise<APIRequestContext> {
    const context = await browser.newContext();
    if (user) await signIn(context.request, user);
    return context.request;
}

test.describe('2.15 Edit List', () => {
    test('scenario: Joe moves KO to the top, rates it Strong Buy, undoes a mistaken removal and publishes', async ({ page }) => {
        const draft = await createList(joe.id, {
            publishedAt: null,
            items: [
                { symbol: 'NVDA', rating: RATING.buy },
                { symbol: 'AMD', rating: RATING.hold },
                { symbol: 'KO', rating: RATING.sell },
            ],
        });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Draft');

        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        const dialog = editDialog(page);
        await expect(dialog).toBeVisible();

        await dialog.getByRole('button', { name: 'Move KO up' }).click();
        await dialog.getByRole('button', { name: 'Move KO up' }).click();
        await expect.poll(() => draftSymbols(page)).toEqual(['KO', 'NVDA', 'AMD']);
        await expect(dialog.getByRole('button', { name: 'Move KO up' })).toBeDisabled();

        await dialog.getByRole('combobox', { name: 'Rating for KO' }).selectOption({ label: 'Strong Buy' });
        await dialog.getByRole('button', { name: 'Remove AMD' }).click();
        await expect.poll(() => draftSymbols(page)).toEqual(['KO', 'NVDA']);

        await undoButton(page).click();
        await expect.poll(() => draftSymbols(page)).toEqual(['KO', 'NVDA', 'AMD']);
        await expect(dialog.getByRole('combobox', { name: 'Rating for KO' })).toHaveValue(String(RATING.strongBuy));

        await dialog.getByRole('button', { name: 'Publish' }).click();
        await expect(dialog).toHaveCount(0);

        await expect(page.getByRole('heading', { level: 1 })).toHaveText(PUBLISHED_TITLE);
        await expect.poll(() => tableSymbols(page)).toEqual(['KO', 'NVDA', 'AMD']);
        await expect(page.getByRole('row').filter({ hasText: 'KO' })).toContainText('Strong Buy');
        await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);

        const stored = await storedList(draft);
        expect(stored!.published_at).not.toBeNull();
        expect(Date.now() - stored!.published_at!.getTime()).toBeLessThan(60_000);
        expect(stored!.items.map((item) => [item.symbol, item.rating])).toEqual([
            ['KO', RATING.strongBuy], ['NVDA', RATING.buy], ['AMD', RATING.hold],
        ]);

        await page.goto('/lists');
        await expect(page.getByRole('main').getByRole('heading').getByRole('link').first()).toHaveText(PUBLISHED_TITLE);
    });

    test('every field can be changed and Save Draft commits them all, leaving a draft', async ({ page }) => {
        const draft = await createList(joe.id, { publishedAt: null, items: [{ symbol: 'NVDA', rating: RATING.buy }] });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}?edit=1`);
        const dialog = editDialog(page);
        await expect(dialog).toBeVisible();

        await dialog.locator('textarea').fill('Big tech I would hold for years');
        await addStock(page, 'AAPL');
        await dialog.getByRole('combobox', { name: 'Rating for AAPL' }).selectOption({ label: 'Sell' });
        await dialog.getByRole('textbox', { name: 'Target price for AAPL' }).fill('250.50');
        await dialog.getByRole('textbox', { name: 'Note for AAPL' }).fill('Services growth is slowing');
        await dialog.getByRole('textbox', { name: 'Target price for NVDA' }).fill('180');
        await dialog.getByRole('button', { name: 'Save Draft' }).click();
        await expect(dialog).toHaveCount(0);

        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Draft');
        await expect(page.getByText('Big tech I would hold for years')).toBeVisible();
        const aapl = page.getByRole('row').filter({ hasText: 'AAPL' });
        await expect(aapl).toContainText('Apple Inc.');
        await expect(aapl).toContainText('Sell');
        await expect(aapl).toContainText('$250.50');
        await expect(aapl).toContainText('Services growth is slowing');
        await expect(page.getByRole('row').filter({ hasText: 'NVDA' })).toContainText('$180.00');

        expect(await storedList(draft)).toEqual({
            owner_id: joe.id,
            description: 'Big tech I would hold for years',
            published_at: null,
            items: [
                { symbol: 'NVDA', rating: RATING.buy, target_price: expect.stringMatching(/^180(\.0+)?$/), note: null },
                { symbol: 'AAPL', rating: RATING.sell, target_price: expect.stringMatching(/^250\.50*$/), note: 'Services growth is slowing' },
            ],
        });

        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await expect(dialog.locator('textarea')).toHaveValue('Big tech I would hold for years');
        await expect(dialog.getByRole('textbox', { name: 'Target price for AAPL' })).toHaveValue(/^250\.50*$/);
        await expect(dialog.getByRole('textbox', { name: 'Note for AAPL' })).toHaveValue('Services growth is slowing');
    });

    test('every rating can be chosen', async ({ page }) => {
        const draft = await createList(joe.id, { publishedAt: null, items: [{ symbol: 'KO', rating: RATING.hold }] });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}?edit=1`);
        const rating = editDialog(page).getByRole('combobox', { name: 'Rating for KO' });
        await expect(rating).toBeVisible();
        const labels = (await rating.locator('option').allTextContents()).map((label) => label.trim());
        expect([...labels].sort()).toEqual(['Buy', 'Hold', 'Sell', 'Strong Buy', 'Strong Sell']);

        for (const [label, value] of [['Strong Sell', -2], ['Strong Buy', 2]] as const) {
            await rating.selectOption({ label });
            await editDialog(page).getByRole('button', { name: 'Save Draft' }).click();
            await expect(editDialog(page)).toHaveCount(0);
            await expect.poll(async () => (await storedList(draft))!.items[0].rating).toBe(value);
            await expect(page.getByRole('row').filter({ hasText: 'KO' })).toContainText(label);
            await page.getByRole('button', { name: 'Edit', exact: true }).click();
        }
    });

    test('Undo and Redo step through the changes, and the stack starts empty each time the modal opens', async ({ page }) => {
        const draft = await createList(joe.id, {
            publishedAt: null, description: 'Before',
            items: [{ symbol: 'NVDA', rating: RATING.buy }, { symbol: 'KO', rating: RATING.hold }],
        });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}`);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        const dialog = editDialog(page);

        await expect(undoButton(page)).toBeDisabled();
        await expect(redoButton(page)).toBeDisabled();

        await dialog.getByRole('combobox', { name: 'Rating for NVDA' }).selectOption({ label: 'Strong Sell' });
        await dialog.getByRole('button', { name: 'Move KO up' }).click();
        await addStock(page, 'AMD');
        await expect.poll(() => draftSymbols(page)).toEqual(['KO', 'NVDA', 'AMD']);

        await undoButton(page).click();
        await expect.poll(() => draftSymbols(page)).toEqual(['KO', 'NVDA']);
        await undoButton(page).click();
        await expect.poll(() => draftSymbols(page)).toEqual(['NVDA', 'KO']);
        await expect(dialog.getByRole('combobox', { name: 'Rating for NVDA' })).toHaveValue(String(RATING.strongSell));
        await undoButton(page).click();
        await expect(dialog.getByRole('combobox', { name: 'Rating for NVDA' })).toHaveValue(String(RATING.buy));
        await expect(undoButton(page)).toBeDisabled();

        await redoButton(page).click();
        await redoButton(page).click();
        await expect.poll(() => draftSymbols(page)).toEqual(['KO', 'NVDA']);
        await expect(dialog.getByRole('combobox', { name: 'Rating for NVDA' })).toHaveValue(String(RATING.strongSell));

        await dialog.getByRole('button', { name: 'Remove NVDA' }).click();
        await expect(redoButton(page)).toBeDisabled();

        await dialog.getByRole('button', { name: 'Save Draft' }).click();
        await expect(dialog).toHaveCount(0);
        await expect.poll(() => tableSymbols(page)).toEqual(['KO']);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await expect.poll(() => draftSymbols(page)).toEqual(['KO']);
        await expect(undoButton(page)).toBeDisabled();
        await expect(redoButton(page)).toBeDisabled();

        await dialog.locator('textarea').fill('Changed');
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await expect(dialog.locator('textarea')).toHaveValue('Before');
        await expect(undoButton(page)).toBeDisabled();
    });

    test('Cancel abandons every change', async ({ page }) => {
        const draft = await createList(joe.id, {
            publishedAt: null, description: 'Keep me',
            items: [{ symbol: 'NVDA', rating: RATING.buy, target: 150, note: 'AI' }, { symbol: 'KO', rating: RATING.hold }],
        });
        const before = await storedList(draft);
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}`);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        const dialog = editDialog(page);

        await dialog.locator('textarea').fill('Throw this away');
        await dialog.getByRole('button', { name: 'Remove KO' }).click();
        await dialog.getByRole('textbox', { name: 'Note for NVDA' }).fill('Changed my mind');
        await addStock(page, 'AAPL');
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog).toHaveCount(0);

        await expect(page.getByText('Keep me')).toBeVisible();
        await expect.poll(() => tableSymbols(page)).toEqual(['NVDA', 'KO']);
        expect(await storedList(draft)).toEqual(before);

        await page.reload();
        await expect.poll(() => tableSymbols(page)).toEqual(['NVDA', 'KO']);
        await expect(page.getByText('Throw this away')).toHaveCount(0);
    });

    test('a stock may appear in a list only once', async ({ page }) => {
        const draft = await createList(joe.id, { publishedAt: null, items: [{ symbol: 'NVDA', rating: RATING.buy }] });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}?edit=1`);
        const dialog = editDialog(page);
        await dialog.getByRole('searchbox', { name: 'Add a stock' }).fill('NVDA');
        const result = dialog.getByRole('button', { name: /^NVDA\b/ });
        await expect(result).toBeDisabled();
        await expect(result).toContainText('In list');
        await expect.poll(() => draftSymbols(page)).toEqual(['NVDA']);

        const nvda = await securityId('NVDA');
        const twice = await page.request.patch(`/api/lists/${draft}`, {
            data: { description: null, items: [
                { securityId: nvda, rating: 1, targetPrice: null, note: null },
                { securityId: nvda, rating: -1, targetPrice: null, note: null },
            ] },
        });
        expect(twice.status()).toBe(400);
        const again = await page.request.post(`/api/lists/${draft}/items`, { data: { securityId: nvda, rating: 2 } });
        expect(again.status()).toBe(409);
        expect((await storedList(draft))!.items).toEqual([{ symbol: 'NVDA', rating: RATING.buy, target_price: null, note: null }]);
    });

    test('a list with no stocks cannot be published', async ({ page }) => {
        const draft = await createList(joe.id, { publishedAt: null, items: [{ symbol: 'KO', rating: RATING.buy }] });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}?edit=1`);
        const dialog = editDialog(page);
        await expect(dialog.getByRole('button', { name: 'Publish' })).toBeEnabled();
        await dialog.getByRole('button', { name: 'Remove KO' }).click();
        await expect(dialog.getByRole('button', { name: 'Publish' })).toBeDisabled();

        await dialog.getByRole('button', { name: 'Save Draft' }).click();
        await expect(dialog).toHaveCount(0);
        await expect(page.getByText('This list has no stocks yet.')).toBeVisible();

        const response = await page.request.post(`/api/lists/${draft}/publish`, { data: { description: 'Empty', items: [] } });
        expect(response.status()).toBe(400);
        expect((await storedList(draft))!.published_at).toBeNull();
    });

    test('target prices must be positive amounts', async ({ page }) => {
        const draft = await createList(joe.id, { publishedAt: null, items: [{ symbol: 'KO', rating: RATING.buy }] });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}?edit=1`);
        const dialog = editDialog(page);
        const target = dialog.getByRole('textbox', { name: 'Target price for KO' });

        for (const bad of ['abc', '-5', '0']) {
            await target.fill(bad);
            await expect(dialog.getByRole('button', { name: 'Save Draft' }), bad).toBeDisabled();
            await expect(dialog.getByRole('button', { name: 'Publish' }), bad).toBeDisabled();
        }
        await target.fill('62.5');
        await expect(dialog.getByRole('button', { name: 'Save Draft' })).toBeEnabled();

        const ko = await securityId('KO');
        const response = await page.request.patch(`/api/lists/${draft}`, {
            data: { description: null, items: [{ securityId: ko, rating: 1, targetPrice: '-5', note: null }] },
        });
        expect(response.status()).toBe(400);
    });

    test('Save Draft commits all of the changes in one transaction or none of them', async ({ page }) => {
        const draft = await createList(joe.id, {
            publishedAt: null, description: 'Original', items: [{ symbol: 'KO', rating: RATING.hold }],
        });
        const before = await storedList(draft);
        await signIn(page.request, joe);

        const response = await page.request.patch(`/api/lists/${draft}`, {
            data: {
                description: 'Half saved?',
                items: [
                    { securityId: await securityId('NVDA'), rating: 2, targetPrice: null, note: null },
                    { securityId: '7b0c5a4e-0000-4000-8000-000000000000', rating: 1, targetPrice: null, note: null },
                ],
            },
        });
        expect(response.status()).toBe(404);
        expect(await storedList(draft)).toEqual(before);
    });

    test('a published list can never be changed, by its owner or anyone else', async ({ page, browser }) => {
        const published = await createList(joe.id, {
            publishedAt: '2026-11-30T15:00:00Z', description: 'Final',
            items: [{ symbol: 'KO', rating: RATING.buy }],
        });
        const before = await storedList(published);

        await signIn(page.request, joe);
        await page.goto(`/lists/${published}?edit=1`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(PUBLISHED_TITLE);
        await expect(editDialog(page)).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);

        const snapshot = { description: 'Rewritten', items: [{ securityId: await securityId('NVDA'), rating: -2, targetPrice: null, note: null }] };
        const asJane = await newRequest(browser, jane);
        for (const [who, request] of [['owner', page.request], ['another user', asJane]] as const) {
            for (const attempt of [
                request.patch(`/api/lists/${published}`, { data: snapshot }),
                request.post(`/api/lists/${published}/publish`, { data: snapshot }),
                request.post(`/api/lists/${published}/items`, { data: { securityId: await securityId('AMD'), rating: 2 } }),
            ]) {
                const response = await attempt;
                expect(response.status(), `${who} ${response.url()}`).toBeGreaterThanOrEqual(400);
                expect(response.status(), `${who} ${response.url()}`).toBeLessThan(500);
            }
        }
        expect((await page.request.patch(`/api/lists/${published}`, { data: snapshot })).status()).toBe(409);
        expect(await storedList(published)).toEqual(before);
    });

    test('only its owner can edit a draft', async ({ browser }) => {
        const draft = await createList(joe.id, { publishedAt: null, description: 'Mine', items: [{ symbol: 'KO', rating: RATING.buy }] });
        const before = await storedList(draft);
        const snapshot = { description: 'Hijacked', items: [{ securityId: await securityId('KO'), rating: -2, targetPrice: null, note: null }] };

        const asJane = await newRequest(browser, jane);
        expect((await asJane.patch(`/api/lists/${draft}`, { data: snapshot })).status()).toBe(404);
        expect((await asJane.post(`/api/lists/${draft}/publish`, { data: snapshot })).status()).toBe(404);
        expect((await asJane.post(`/api/lists/${draft}/items`, { data: { securityId: await securityId('AMD'), rating: 2 } })).status()).toBe(404);

        const guest = await newRequest(browser);
        expect((await guest.patch(`/api/lists/${draft}`, { data: snapshot })).status()).toBe(401);

        expect(await storedList(draft)).toEqual(before);
    });
});

test.describe('2.17 Copy List', () => {
    test('scenario: Joe copies last week\'s list, rates AMD a Strong Buy and publishes the copy', async ({ page }) => {
        const original = await createList(joe.id, {
            publishedAt: '2026-11-30T15:00:00Z', description: 'Chips and drinks',
            items: [
                { symbol: 'NVDA', rating: RATING.strongBuy, target: 200, note: 'AI leader' },
                { symbol: 'AMD', rating: RATING.buy, target: 150.25, note: 'Catching up' },
                { symbol: 'KO', rating: RATING.hold },
            ],
        });
        const before = await storedList(original);

        await signIn(page.request, joe);
        await page.goto(`/lists/${original}`);
        await page.getByRole('button', { name: 'Copy' }).click();

        await expect(page).not.toHaveURL(new RegExp(original));
        await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}/);
        const copy = page.url().match(/\/lists\/([0-9a-f-]{36})/)![1];
        const dialog = editDialog(page);
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('textarea')).toHaveValue('Chips and drinks');
        await expect.poll(() => draftSymbols(page)).toEqual(['NVDA', 'AMD', 'KO']);
        await expect(dialog.getByRole('textbox', { name: 'Note for AMD' })).toHaveValue('Catching up');
        await expect(dialog.getByRole('textbox', { name: 'Target price for AMD' })).toHaveValue(/^150\.250*$/);

        await dialog.getByRole('combobox', { name: 'Rating for AMD' }).selectOption({ label: 'Strong Buy' });
        await dialog.getByRole('button', { name: 'Publish' }).click();
        await expect(dialog).toHaveCount(0);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(PUBLISHED_TITLE);
        await expect(page.getByRole('row').filter({ hasText: 'AMD' })).toContainText('Strong Buy');

        const stored = await storedList(copy);
        expect(stored!.owner_id).toBe(joe.id);
        expect(stored!.description).toBe('Chips and drinks');
        expect(stored!.items).toEqual(before!.items.map((item) =>
            item.symbol === 'AMD' ? { ...item, rating: RATING.strongBuy } : item));
        expect(await storedList(original)).toEqual(before);
    });

    test('another user\'s copy is their own draft, and changing it never affects the original', async ({ page }) => {
        const original = await createList(joe.id, {
            publishedAt: '2026-11-30T15:00:00Z', description: 'Joe picks',
            items: [{ symbol: 'NVDA', rating: RATING.buy, note: 'Joe note' }, { symbol: 'KO', rating: RATING.hold }],
        });
        await likeList(original, [jane.id]);
        await addListComment(original, jane.id, 'Copying this');
        const before = await storedList(original);

        await signIn(page.request, jane);
        await page.goto(`/lists/${original}`);
        await page.getByRole('button', { name: 'Copy' }).click();
        const dialog = editDialog(page);
        await expect(dialog).toBeVisible();
        const copy = page.url().match(/\/lists\/([0-9a-f-]{36})/)![1];
        expect(copy).not.toBe(original);

        await dialog.getByRole('button', { name: 'Remove KO' }).click();
        await dialog.getByRole('textbox', { name: 'Note for NVDA' }).fill('Jane note');
        await dialog.locator('textarea').fill('Jane picks');
        await dialog.getByRole('button', { name: 'Save Draft' }).click();
        await expect(dialog).toHaveCount(0);

        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Draft');
        await expect(page.getByRole('link', { name: 'Jane Doe' }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: /^Like/ })).toHaveText(/\(0\)/);
        await expect(page.getByRole('heading', { name: /Comments \(0\)/ })).toBeVisible();

        const stored = await storedList(copy);
        expect(stored).toMatchObject({ owner_id: jane.id, published_at: null, description: 'Jane picks' });
        expect(stored!.items).toEqual([{ symbol: 'NVDA', rating: RATING.buy, target_price: null, note: 'Jane note' }]);
        expect(await storedList(original)).toEqual(before);

        await page.goto(`/lists/${original}`);
        await expect.poll(() => tableSymbols(page)).toEqual(['NVDA', 'KO']);
        await expect(page.getByText('Joe note')).toBeVisible();
    });

    test('a draft can be copied by its owner', async ({ page }) => {
        const draft = await createList(joe.id, { publishedAt: null, description: 'Work in progress', items: [{ symbol: 'AAPL', rating: RATING.sell }] });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}`);
        await page.getByRole('button', { name: 'Copy' }).click();
        await expect(editDialog(page)).toBeVisible();
        const copy = page.url().match(/\/lists\/([0-9a-f-]{36})/)![1];
        expect(copy).not.toBe(draft);
        expect((await storedList(copy))!.items).toEqual((await storedList(draft))!.items);
    });

    test('a guest cannot copy', async ({ page }) => {
        const published = await createList(joe.id, { items: [{ symbol: 'KO', rating: RATING.buy }] });
        await page.goto(`/lists/${published}`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(PUBLISHED_TITLE);
        await expect(page.getByRole('button', { name: 'Copy' })).toHaveCount(0);
        expect((await page.request.post(`/api/lists/${published}/copy`)).status()).toBe(401);
        const [{ count }] = await query<{ count: number }>('SELECT COUNT(*)::int AS count FROM lists');
        expect(count).toBe(1);
    });
});

test.describe('2.18 Delete List', () => {
    test('scenario: Joe deletes this morning\'s list; it disappears and Joe\'s earlier opinions return', async ({ page }) => {
        const earlier = await createList(joe.id, {
            publishedAt: '2026-11-20T15:00:00Z', items: [{ symbol: 'AMD', rating: RATING.buy }],
        });
        const regretted = await createList(joe.id, {
            publishedAt: new Date(Date.now() - 2 * 3600_000),
            description: 'I regret this',
            items: [{ symbol: 'AMD', rating: RATING.strongSell }, { symbol: 'KO', rating: RATING.buy }],
        });
        await likeList(regretted, [jane.id]);
        const comment = await addListComment(regretted, jane.id, 'Bold call');
        await query('INSERT INTO replies (comment_id, author_id, content) VALUES ($1, $2, $3)', [comment, joe.id, 'Maybe too bold']);
        await query('INSERT INTO comment_likes (user_id, comment_id) VALUES ($1, $2)', [joe.id, comment]);
        const janesCopy = await createList(jane.id, {
            publishedAt: null, description: 'I regret this', items: [{ symbol: 'AMD', rating: RATING.strongSell }],
        });

        const amdScore = async () => {
            const body = await (await page.request.get('/api/trending')).json();
            return body.rows.find((row: { symbol: string }) => row.symbol === 'AMD')?.score;
        };
        expect(await amdScore()).toBe(RATING.strongSell);

        await signIn(page.request, joe);
        await page.goto(`/lists/${regretted}`);
        const title = (await page.getByRole('heading', { level: 1 }).textContent())!;

        await page.getByRole('button', { name: 'Delete', exact: true }).click();
        const verify = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Delete list?' }) });
        await expect(verify).toBeVisible();
        await expect(verify).toContainText(title);
        await verify.getByRole('button', { name: 'Cancel' }).click();
        await expect(verify).toHaveCount(0);
        expect(await storedList(regretted)).toBeDefined();

        await page.getByRole('button', { name: 'Delete', exact: true }).click();
        await verify.getByRole('button', { name: 'Delete List' }).click();
        await expect(page).toHaveURL(/\/lists$/);
        await expect(page.getByText('I regret this')).toBeHidden();
        await expect(page.getByRole('main').getByRole('heading').getByRole('link')).toHaveCount(1);

        expect(await storedList(regretted)).toBeUndefined();
        const leftovers = await query<{ comments: number; replies: number; likes: number; commentLikes: number; items: number }>(
            `SELECT (SELECT COUNT(*)::int FROM comments WHERE list_id = $1) AS comments,
                    (SELECT COUNT(*)::int FROM replies WHERE comment_id = $2) AS replies,
                    (SELECT COUNT(*)::int FROM list_likes WHERE list_id = $1) AS likes,
                    (SELECT COUNT(*)::int FROM comment_likes WHERE comment_id = $2) AS "commentLikes",
                    (SELECT COUNT(*)::int FROM list_items WHERE list_id = $1) AS items`, [regretted, comment]);
        expect(leftovers[0]).toEqual({ comments: 0, replies: 0, likes: 0, commentLikes: 0, items: 0 });

        expect((await storedList(janesCopy))!.items).toEqual([{ symbol: 'AMD', rating: RATING.strongSell, target_price: null, note: null }]);
        expect(await storedList(earlier)).toBeDefined();
        expect(await amdScore()).toBe(RATING.buy);
        expect((await page.request.get(`/api/lists/${regretted}`)).status()).toBe(404);
    });

    test('a draft can be deleted too', async ({ page }) => {
        const draft = await createList(joe.id, { publishedAt: null, items: [{ symbol: 'KO', rating: RATING.buy }] });
        await signIn(page.request, joe);
        await page.goto(`/lists/${draft}`);
        await page.getByRole('button', { name: 'Delete', exact: true }).click();
        const verify = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Delete list?' }) });
        await expect(verify).toContainText('Draft');
        await verify.getByRole('button', { name: 'Delete List' }).click();
        await expect(page).toHaveURL(/\/lists$/);
        expect(await storedList(draft)).toBeUndefined();
    });

    test('only the owner may delete a list, and for others the button is not visible', async ({ page, browser }) => {
        const published = await createList(joe.id, { items: [{ symbol: 'KO', rating: RATING.buy }] });

        await signIn(page.request, jane);
        await page.goto(`/lists/${published}`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(PUBLISHED_TITLE);
        await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
        expect((await page.request.delete(`/api/lists/${published}`)).status()).toBe(403);

        const guest = await newRequest(browser);
        expect((await guest.delete(`/api/lists/${published}`)).status()).toBe(401);
        const guestPage = await (await browser.newContext()).newPage();
        await guestPage.goto(`/lists/${published}`);
        await expect(guestPage.getByRole('heading', { level: 1 })).toHaveText(PUBLISHED_TITLE);
        await expect(guestPage.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);

        const draft = await createList(joe.id, { publishedAt: null, items: [{ symbol: 'KO', rating: RATING.buy }] });
        expect((await page.request.delete(`/api/lists/${draft}`)).status()).toBe(404);

        expect(await storedList(published)).toBeDefined();
        expect(await storedList(draft)).toBeDefined();
    });
});

test.describe('2.21 Like List', () => {
    let published: string;

    test.beforeEach(async () => {
        published = await createList(joe.id, { publishedAt: '2026-10-28T15:00:00Z', items: [{ symbol: 'KO', rating: RATING.buy }] });
        const likers: string[] = [];
        for (let n = 1; n <= 12; n++) likers.push((await createUser({ username: `Fan ${n}` })).id);
        await likeList(published, likers);
    });

    test('scenario: Jane likes Joe\'s Oct 28 list, so the count goes from 12 to 13, and can take it back', async ({ page }) => {
        await signIn(page.request, jane);
        await page.goto(`/lists/${published}`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Oct 28, 2026/);

        const like = page.getByRole('button', { name: /^Liked? \(\d+\)$/ });
        await expect(like).toHaveText('Like (12)');
        await expect(like).toHaveAttribute('aria-pressed', 'false');

        await like.click();
        await expect(like).toHaveText('Liked (13)');
        await expect(like).toHaveAttribute('aria-pressed', 'true');
        const rows = () => query('SELECT 1 FROM list_likes WHERE list_id = $1 AND user_id = $2', [published, jane.id]);
        expect(await rows()).toHaveLength(1);

        await page.reload();
        await expect(like).toHaveText('Liked (13)');

        await like.click();
        await expect(like).toHaveText('Like (12)');
        await expect(like).toHaveAttribute('aria-pressed', 'false');
        expect(await rows()).toHaveLength(0);

        await page.goto('/lists?owner=Shmo');
        await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('12 likes');
    });

    test('a user\'s like counts only once however many times the request is made', async ({ page }) => {
        await signIn(page.request, jane);
        for (let attempt = 0; attempt < 3; attempt++) {
            const response = await page.request.put(`/api/lists/${published}/like`, { data: { liked: true } });
            expect(response.ok()).toBe(true);
            expect(await response.json()).toMatchObject({ liked: true, likeCount: 13 });
        }
        for (let attempt = 0; attempt < 2; attempt++) {
            const response = await page.request.put(`/api/lists/${published}/like`, { data: { liked: false } });
            expect(await response.json()).toMatchObject({ liked: false, likeCount: 12 });
        }
        const [{ count }] = await query<{ count: number }>('SELECT COUNT(*)::int AS count FROM list_likes WHERE list_id = $1', [published]);
        expect(count).toBe(12);
    });

    test('a guest sees the count but no button', async ({ page }) => {
        await page.goto(`/lists/${published}`);
        await expect(page.getByText(/^12 likes$/)).toBeVisible();
        await expect(page.getByRole('button', { name: /^Liked? \(/ })).toHaveCount(0);
        expect((await page.request.put(`/api/lists/${published}/like`, { data: { liked: true } })).status()).toBe(401);
    });
});
