/**
 * Use case 2.30 View Investor Profile
 */
import { expect, test, type Page } from '@playwright/test';
import {
    addListComment, addPrices, addReply, createList, createSecurity, createUser, PUBLISHED_TITLE, query, RATING,
    recentWeekdays, signIn, TINY_PNG, setupTestDatabase, type TestUser,
} from './support/wolfiehood';

setupTestDatabase();

let lee: TestUser;
let jane: TestUser;
let older: string;
let newer: string;
let draft: string;

/**
 * Lee Leader holds 100 KO bought at $50, now $60, with $95,000 cash: equity $101,000, a $1,000
 * (+1%) return. Joe Shmo has only $99,000 cash: a -$1,000 return.
 */
test.beforeEach(async () => {
    lee = await createUser({ email: 'lee@example.test', username: 'Lee Leader', cash: 95000 });
    jane = await createUser({ email: 'jane@doe.com', username: 'Jane Doe' });
    await createUser({ email: 'joe@shmo.com', username: 'Joe Shmo', cash: 99000 });
    await query("UPDATE users SET avatar = $1, avatar_type = 'image/png' WHERE id = $2", [TINY_PNG, lee.id]);

    await createSecurity('KO', { name: 'Coca-Cola Company' });
    await createSecurity('NVDA', { name: 'NVIDIA Corporation' });
    const [before, last] = recentWeekdays(2);
    await addPrices('KO', [{ date: before, close: 50 }, { date: last, close: 60 }]);
    await addPrices('NVDA', [{ date: before, close: 100 }, { date: last, close: 100 }]);
    await query(
        `INSERT INTO positions (user_id, security_id, shares, avg_cost)
         SELECT $1, id, 100, 50 FROM securities WHERE symbol = 'KO'`, [lee.id]);

    older = await createList(lee.id, { publishedAt: '2026-11-02T15:00:00Z', description: 'Lee older picks', items: [{ symbol: 'KO', rating: RATING.buy }] });
    newer = await createList(lee.id, { publishedAt: '2026-11-25T15:00:00Z', description: 'Lee newer picks', items: [{ symbol: 'NVDA', rating: RATING.strongBuy }] });
    draft = await createList(lee.id, { publishedAt: null, description: 'Lee secret draft', items: [{ symbol: 'NVDA', rating: RATING.sell }] });
});

const RETURN = /\+\$1,000\.00|\+1(\.0+)?%/;

async function expectProfileOf(page: Page, user: TestUser) {
    await expect(page).toHaveURL(`/investors/${user.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(user.username);
}

const cardTitles = (page: Page) => page.locator('section').filter({ has: page.getByRole('heading', { name: 'Recommendation Lists' }) })
    .getByRole('listitem').getByRole('heading').allTextContents();

test('scenario: Jane clicks the leader\'s name, sees what they hold, and opens one of their lists', async ({ page }) => {
    await signIn(page.request, jane);
    await page.goto('/investors');
    await page.getByRole('link', { name: 'Lee Leader' }).first().click();
    await expectProfileOf(page, lee);

    const header = page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::header[1]');
    await expect(header.locator('img')).toHaveAttribute('src', new RegExp(lee.id));
    await expect(header).toContainText(RETURN);

    const holdings = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Holdings' }) });
    const ko = holdings.getByRole('row').filter({ hasText: 'KO' });
    await expect(ko).toContainText('100');
    await expect(ko).toContainText('$50.00');
    await expect(ko).toContainText('$60.00');
    await expect(ko).toContainText('$6,000.00');
    await expect(ko).toContainText(/\+20(\.0+)?%/);
    await expect(holdings.getByRole('row')).toHaveCount(2);

    await expect.poll(() => cardTitles(page)).toHaveLength(2);
    const titles = await cardTitles(page);
    titles.forEach((title) => expect(title).toMatch(PUBLISHED_TITLE));
    await expect(page.getByText('Lee newer picks')).toBeVisible();
    await expect(page.getByText('Lee older picks')).toBeVisible();
    await expect(page.getByText('Lee secret draft')).toHaveCount(0);

    const first = page.getByRole('listitem').filter({ hasText: 'Lee newer picks' });
    expect(await first.getByRole('heading').textContent()).toBe(titles[0]);
    await first.getByRole('heading').getByRole('link').click();
    await expect(page).toHaveURL(`/lists/${newer}`);
    await expect(page.getByRole('row').filter({ hasText: 'NVDA' })).toContainText('Strong Buy');
});

test('any user\'s name on a list, a comment, a reply or the leaderboard links to their Investor Screen', async ({ page }) => {
    const comment = await addListComment(older, jane.id, 'Nice dividend');
    await addReply(comment, lee.id, 'Thanks');

    await page.goto('/lists');
    await page.getByRole('listitem').filter({ hasText: 'Lee older picks' }).getByRole('link', { name: 'Lee Leader' }).click();
    await expectProfileOf(page, lee);

    await page.goto(`/lists/${older}`);
    await page.locator('header').getByRole('link', { name: 'Lee Leader' }).first().click();
    await expectProfileOf(page, lee);

    await page.goto(`/lists/${older}`);
    const discussion = page.locator('section').filter({ has: page.getByRole('heading', { name: /^Comments/ }) });
    await discussion.getByRole('link', { name: 'Jane Doe' }).click();
    await expectProfileOf(page, jane);

    await page.goto(`/lists/${older}`);
    await discussion.getByRole('link', { name: 'Lee Leader' }).click();
    await expectProfileOf(page, lee);

    await page.goto('/investors');
    await page.getByRole('link', { name: 'Joe Shmo' }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Joe Shmo');
});

test('the profile shows the published lists newest first', async ({ request }) => {
    const profile = await (await request.get(`/api/investors/${lee.id}`)).json();
    expect(profile.publishedLists.map((list: { id: string }) => list.id)).toEqual([newer, older]);
});

test('unpublished lists are never shown to others, in the page or from the server', async ({ page, browser }) => {
    for (const [who, request] of [['guest', (await browser.newContext()).request], ['Jane', page.request]] as const) {
        if (who === 'Jane') await signIn(request, jane);
        const body = await (await request.get(`/api/investors/${lee.id}`)).json();
        const ids = body.publishedLists.map((list: { id: string }) => list.id);
        expect(ids, who).not.toContain(draft);
        expect(JSON.stringify(body), who).not.toContain('Lee secret draft');
    }
    await page.goto(`/investors/${lee.id}`);
    await expect.poll(() => cardTitles(page)).toHaveLength(2);
    await expect(page.getByText('Lee secret draft')).toHaveCount(0);
    await expect(page.getByText('Draft', { exact: true })).toHaveCount(0);
});

test('a private investor\'s return and holdings are neither shown nor sent; their lists still are', async ({ page }) => {
    await query('UPDATE users SET share_portfolio = false WHERE id = $1', [lee.id]);

    const body = await (await page.request.get(`/api/investors/${lee.id}`)).json();
    expect(body.portfolio).toBeUndefined();
    const sent = JSON.stringify(body);
    for (const secret of ['totalReturn', 'holdings', 'avgCost', '"shares"', '95000', '101000']) {
        expect(sent).not.toContain(secret);
    }
    expect(body.publishedLists).toHaveLength(2);

    await page.goto(`/investors/${lee.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lee Leader');
    await expect(page.getByText('Private', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Holdings' })).toHaveCount(0);
    await expect(page.getByText(RETURN)).toHaveCount(0);
    await expect(page.getByRole('cell', { name: 'KO' })).toHaveCount(0);
    await expect.poll(() => cardTitles(page)).toHaveLength(2);
});

test('email addresses are never shown or sent to other users', async ({ page }) => {
    await signIn(page.request, jane);
    const body = await (await page.request.get(`/api/investors/${lee.id}`)).text();
    expect(body).not.toContain(lee.email);
    expect(body.toLowerCase()).not.toContain('email');

    await page.goto(`/investors/${lee.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lee Leader');
    expect(await page.content()).not.toContain(lee.email);
});

test('an investor with no holdings or published lists says so', async ({ page }) => {
    const newbie = await createUser({ username: 'New Person' });
    await page.goto(`/investors/${newbie.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New Person');
    await expect(page.getByText('No holdings yet.')).toBeVisible();
    await expect(page.getByText('No published lists yet.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::header[1]')).toContainText(/\+?\$0\.00|0(\.0+)?%/);
});

test('an unknown or malformed investor address shows suitable feedback', async ({ page }) => {
    const unknown = '7b0c5a4e-0000-4000-8000-000000000000';
    await page.goto(`/investors/${unknown}`);
    await expect(page.getByRole('heading', { name: /not found/i })).toBeVisible();
    expect((await page.request.get(`/api/investors/${unknown}`)).status()).toBe(404);

    await page.goto('/investors/not-an-id');
    await expect(page.getByRole('heading', { name: /not found/i })).toBeVisible();
    expect((await page.request.get('/api/investors/not-an-id')).status()).toBe(400);
});
