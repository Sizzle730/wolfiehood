/**
 * Use cases 2.3 Edit Account and 2.31 Share Portfolio
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import bcrypt from 'bcrypt';
import {
    addListComment, addPrices, createList, createSecurity, createUser, openAccountMenu, query,
    RATING, signIn, signOut, TINY_PNG, setupTestDatabase, type TestUser,
} from './support/wolfiehood';

setupTestDatabase();

let joe: TestUser;

test.beforeEach(async () => {
    joe = await createUser({ email: 'joe@shmo.com', username: 'Joe Shmo', password: 'JoeShmo123' });
});

function form(page: Page) {
    return page.locator('form').filter({ has: page.getByRole('heading', { name: 'Edit Account' }) });
}

const fields = (page: Page) => ({
    email: form(page).getByLabel(/^Email/),
    username: form(page).getByLabel('User name', { exact: true }),
    share: form(page).getByRole('checkbox', { name: /share my portfolio/i }),
    current: form(page).getByLabel(/^current password$/i),
    next: form(page).getByLabel(/^new password$/i),
    confirm: form(page).getByLabel(/^confirm new password$/i),
    avatar: form(page).getByLabel(/avatar/i),
    complete: form(page).getByRole('button', { name: 'Complete' }),
    cancel: form(page).getByRole('button', { name: 'Cancel' }),
});

function fieldBlock(input: Locator) {
    return input.locator('xpath=ancestor::div[1]');
}

async function openEditAccountFrom(page: Page, path: string) {
    await page.goto(path);
    await openAccountMenu(page);
    await page.getByRole('link', { name: 'Edit Account' }).click();
    await expect(page).toHaveURL(/\/account/);
    await expect(fields(page).username).toBeVisible();
}

async function account() {
    const [row] = await query<{ username: string; password_hash: string; share_portfolio: boolean; email: string; avatar_type: string | null }>(
        'SELECT username, password_hash, share_portfolio, email, avatar_type FROM users WHERE id = $1', [joe.id]);
    return row;
}

test('Edit Account opens from the avatar menu and shows the current settings', async ({ page }) => {
    await signIn(page.request, joe);
    await openEditAccountFrom(page, '/markets');
    const f = fields(page);

    await expect(f.email).toHaveValue('joe@shmo.com');
    await expect(f.email).not.toBeEditable();
    await expect(f.username).toHaveValue('Joe Shmo');
    await expect(f.share).toBeChecked();
    await expect(f.current).toHaveValue('');
    await expect(f.next).toHaveValue('');
    await expect(f.confirm).toHaveValue('');
    await expect(f.complete).toBeEnabled();
});

test('scenario: Joe renames from a list and the new name appears on his lists and comments', async ({ page }) => {
    await createSecurity('KO', { name: 'The Coca-Cola Company' });
    const listId = await createList(joe.id, { items: [{ symbol: 'KO', rating: RATING.buy }] });
    await addListComment(listId, joe.id, 'Dividends forever.');
    await signIn(page.request, joe);

    await openEditAccountFrom(page, `/lists/${listId}`);
    await fields(page).username.fill('Joseph Shmo');
    await fields(page).complete.click();

    await expect(page).toHaveURL(`/lists/${listId}`);
    await expect(page.getByRole('link', { name: 'Joseph Shmo' }).first()).toBeVisible();
    await expect(page.getByText('Joe Shmo', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Account menu for Joseph Shmo', { exact: true })).toBeVisible();

    const discussion = await (await page.request.get(`/api/comments?listId=${listId}`)).json();
    expect(discussion.comments[0].author.username).toBe('Joseph Shmo');
    const lists = await (await page.request.get('/api/lists?owner=Joseph')).json();
    expect(lists.rows.map((row: { id: string }) => row.id)).toContain(listId);
    expect((await account()).username).toBe('Joseph Shmo');
});

test('Cancel returns to the previous screen without changing anything', async ({ page }) => {
    await signIn(page.request, joe);
    await openEditAccountFrom(page, '/trending');
    const before = await account();

    const f = fields(page);
    await f.username.fill('Someone Else');
    await f.share.uncheck();
    await f.cancel.click();

    await expect(page).toHaveURL('/trending');
    expect(await account()).toEqual(before);
});

test('the password changes only with the correct current password', async ({ page }) => {
    await signIn(page.request, joe);
    await openEditAccountFrom(page, '/markets');
    const f = fields(page);

    await f.current.fill('not-my-password');
    await f.next.fill('BrandNew123');
    await f.confirm.fill('BrandNew123');
    await expect(f.complete).toBeEnabled();
    await f.complete.click();

    await expect(page).toHaveURL(/\/account/);
    await expect(fieldBlock(f.current)).toContainText(/incorrect|wrong|current/i);
    expect(await bcrypt.compare('JoeShmo123', (await account()).password_hash)).toBe(true);

    await f.current.fill('JoeShmo123');
    await f.complete.click();
    await expect(page).toHaveURL('/markets');

    const hash = (await account()).password_hash;
    expect(hash).not.toContain('BrandNew123');
    expect(await bcrypt.compare('BrandNew123', hash)).toBe(true);

    await signOut(page.request);
    const old = await page.request.post('/api/auth/login', { data: { email: joe.email, password: 'JoeShmo123' } });
    expect(old.status()).toBe(401);
    await signIn(page.request, { email: joe.email, password: 'BrandNew123' });
});

test('improper changes are highlighted and keep Complete disabled', async ({ page }) => {
    await signIn(page.request, joe);
    await openEditAccountFrom(page, '/markets');
    const f = fields(page);

    await f.username.fill('    ');
    await f.username.blur();
    await expect(fieldBlock(f.username)).toContainText(/name/i);
    await expect(f.complete).toBeDisabled();
    await f.username.fill('Joe Shmo');
    await expect(f.complete).toBeEnabled();

    await f.current.fill('JoeShmo123');
    await f.next.fill('short');
    await f.next.blur();
    await expect(fieldBlock(f.next)).toContainText(/8 characters/i);
    await expect(f.complete).toBeDisabled();

    await f.next.fill('long-enough');
    await f.confirm.fill('different!');
    await f.confirm.blur();
    await expect(fieldBlock(f.confirm)).toContainText(/match/i);
    await expect(f.complete).toBeDisabled();

    await f.confirm.fill('long-enough');
    await expect(f.complete).toBeEnabled();

    await f.avatar.setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(1024 * 1024 + 1, 1) });
    await expect(f.complete).toBeDisabled();
    await f.avatar.setInputFiles({ name: 'clip.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
    await expect(f.complete).toBeDisabled();
    await f.avatar.setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: TINY_PNG });
    await expect(f.complete).toBeEnabled();

    expect((await account()).username).toBe('Joe Shmo');
});

test('a new avatar is saved and shown in the title bar', async ({ page }) => {
    await signIn(page.request, joe);
    await openEditAccountFrom(page, '/markets');
    await fields(page).avatar.setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: TINY_PNG });
    await fields(page).complete.click();
    await expect(page).toHaveURL('/markets');

    expect((await account()).avatar_type).toBe('image/png');
    const session = await (await page.request.get('/api/session')).json();
    expect(session.viewer.avatarUrl).not.toBeNull();
    const avatar = await page.request.get(session.viewer.avatarUrl);
    expect(Buffer.from(await avatar.body()).equals(TINY_PNG)).toBe(true);
});

test('the server refuses improper changes and never changes the email', async ({ request }) => {
    expect((await request.patch('/api/account', { multipart: { username: 'Ghost' } })).status()).toBe(401);
    await signIn(request, joe);

    const refused: [string, Record<string, string | { name: string; mimeType: string; buffer: Buffer }>][] = [
        ['blank user name', { username: '   ' }],
        ['wrong current password', { currentPassword: 'nope-nope', newPassword: 'BrandNew123', confirmPassword: 'BrandNew123' }],
        ['no current password', { newPassword: 'BrandNew123', confirmPassword: 'BrandNew123' }],
        ['short new password', { currentPassword: 'JoeShmo123', newPassword: 'short', confirmPassword: 'short' }],
        ['mismatched new passwords', { currentPassword: 'JoeShmo123', newPassword: 'BrandNew123', confirmPassword: 'BrandNew124' }],
        ['gif avatar', { avatar: { name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') } }],
    ];
    const before = await account();
    for (const [label, multipart] of refused) {
        expect((await request.patch('/api/account', { multipart })).status(), label).toBe(400);
    }
    expect(await account()).toEqual(before);

    const response = await request.patch('/api/account', { multipart: { username: 'Joe S.', email: 'hijack@example.test' } });
    expect([204, 400]).toContain(response.status());
    expect((await account()).email).toBe('joe@shmo.com');
});

test.describe('2.31 Share Portfolio', () => {
    test.beforeEach(async () => {
        await createSecurity('KO', { name: 'The Coca-Cola Company' });
        await addPrices('KO', [{ date: '2026-11-27', close: 50 }, { date: '2026-11-30', close: 60 }]);
        await query(`INSERT INTO positions (user_id, security_id, shares, avg_cost)
                     SELECT $1, id, 100, 50 FROM securities WHERE symbol = 'KO'`, [joe.id]);
        await query("UPDATE users SET cash = 95000 WHERE id = $1", [joe.id]);
    });

    test('a new account shares its portfolio by default', async ({ page }) => {
        await page.goto('/register');
        const register = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Create Account' }) });
        await register.getByLabel('Email', { exact: true }).fill('new@example.test');
        await register.getByLabel('User name', { exact: true }).fill('New Investor');
        await register.getByLabel('Password', { exact: true }).fill('new-password');
        await register.getByLabel('Confirm password', { exact: true }).fill('new-password');
        await register.getByRole('button', { name: 'Create Account' }).click();
        await expect(page).toHaveURL('/login');

        await signIn(page.request, { email: 'new@example.test', password: 'new-password' });
        await openEditAccountFrom(page, '/markets');
        await expect(fields(page).share).toBeChecked();
    });

    test('scenario: unchecking the box makes the portfolio private at once, but not lists or comments', async ({ page, browser }) => {
        const listId = await createList(joe.id, { items: [{ symbol: 'KO', rating: RATING.strongBuy }] });
        await addListComment(listId, joe.id, 'Still public after going private.');

        const guest = await browser.newContext();
        const before = await (await guest.request.get(`/api/investors/${joe.id}`)).json();
        expect(before.portfolio).toMatchObject({ totalReturn: 0.01, holdings: [{ symbol: 'KO', shares: 100 }] });

        await signIn(page.request, joe);
        await openEditAccountFrom(page, '/portfolio');
        await fields(page).share.uncheck();
        await fields(page).complete.click();
        await expect(page).toHaveURL('/portfolio');

        const profile = await guest.request.get(`/api/investors/${joe.id}`);
        const body = await profile.json();
        expect(body).not.toHaveProperty('portfolio');
        expect(JSON.stringify(body)).not.toMatch(/totalReturn|holdings|"KO","shares"/);
        expect(body.publishedLists.map((list: { id: string }) => list.id)).toEqual([listId]);

        const leaderboard = await (await guest.request.get('/api/investors?q=Joe')).json();
        expect(leaderboard.rows[0]).not.toHaveProperty('totalReturn');

        const guestPage = await guest.newPage();
        await guestPage.goto(`/investors/${joe.id}`);
        await expect(guestPage.getByRole('heading', { name: 'Joe Shmo' })).toBeVisible();
        await expect(guestPage.getByText('Private', { exact: true })).toBeVisible();
        await expect(guestPage.getByRole('cell', { name: 'KO', exact: true })).toHaveCount(0);
        await guestPage.goto(`/lists/${listId}`);
        await expect(guestPage.getByText('Still public after going private.')).toBeVisible();
        await guest.close();

        const own = await (await page.request.get('/api/portfolio')).json();
        expect(own.summary).toMatchObject({ cash: '95000', holdingsValue: '6000', equity: '101000', totalReturn: 0.01 });
        expect(own.positions).toMatchObject([{ symbol: 'KO', shares: 100 }]);
        await expect(page.getByRole('table', { name: 'Positions' }).getByRole('link', { name: 'KO' })).toBeVisible();
    });

    test('checking the box again shares the portfolio again', async ({ page, request }) => {
        await query('UPDATE users SET share_portfolio = false WHERE id = $1', [joe.id]);
        await signIn(page.request, joe);
        await openEditAccountFrom(page, '/markets');
        await expect(fields(page).share).not.toBeChecked();
        await fields(page).share.check();
        await fields(page).complete.click();
        await expect(page).toHaveURL('/markets');

        const body = await (await request.get(`/api/investors/${joe.id}`)).json();
        expect(body.portfolio).toMatchObject({ totalReturn: 0.01 });
    });
});
