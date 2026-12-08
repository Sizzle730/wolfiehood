/**
 * Use case 2.1 Create Account
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import bcrypt from 'bcrypt';
import { createUser, openAccountMenu, query, TINY_PNG, setupTestDatabase } from './support/wolfiehood';

setupTestDatabase();

function form(page: Page) {
    return page.locator('form').filter({ has: page.getByRole('heading', { name: 'Create Account' }) });
}

const fields = (page: Page) => ({
    email: form(page).getByLabel('Email', { exact: true }),
    username: form(page).getByLabel('User name', { exact: true }),
    password: form(page).getByLabel('Password', { exact: true }),
    confirm: form(page).getByLabel('Confirm password', { exact: true }),
    avatar: form(page).getByLabel(/avatar/i),
    submit: form(page).getByRole('button', { name: 'Create Account' }),
});

/** the smallest block around an input: feedback must be given right at the field */
function fieldBlock(input: Locator) {
    return input.locator('xpath=ancestor::div[1]');
}

async function fillValid(page: Page, email: string, username = 'Joe Shmo', password = 'JoeShmo123') {
    const f = fields(page);
    await f.email.fill(email);
    await f.username.fill(username);
    await f.password.fill(password);
    await f.confirm.fill(password);
}

test('the Welcome Screen and the guest avatar menu both open Create Account', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Create Account' }).click();
    await expect(page).toHaveURL('/register');
    await expect(page.getByRole('heading', { name: 'Create Account' })).toBeVisible();

    await page.goto('/markets');
    await openAccountMenu(page);
    await page.getByRole('link', { name: 'Create Account' }).click();
    await expect(page).toHaveURL('/register');
    await expect(fields(page).email).toBeVisible();
});

test('scenario: Joe makes an account, fixes a too-large avatar, and is sent to Login without a session', async ({ page }) => {
    await page.goto('/register');
    const f = fields(page);
    await expect(f.submit).toBeDisabled();

    await fillValid(page, 'joe@shmo.com');
    await f.avatar.setInputFiles({ name: 'huge.png', mimeType: 'image/png', buffer: Buffer.alloc(1024 * 1024 + 1, 1) });
    await expect(form(page).getByText(/avatar/i).filter({ hasText: /must|too|smaller|under|exceed|only/i })
        .filter({ hasNotText: /^Avatar \(PNG/ })).toBeVisible();
    await expect(f.submit).toBeDisabled();

    await f.avatar.setInputFiles({ name: 'joe.png', mimeType: 'image/png', buffer: TINY_PNG });
    await expect(f.submit).toBeEnabled();
    await f.submit.click();

    await expect(page).toHaveURL('/login');
    expect(await (await page.request.get('/api/session')).json()).toEqual({ viewer: null });

    const [user] = await query<{ id: string; username: string; cash: string; password_hash: string; avatar_type: string | null }>(
        "SELECT id, username, cash::text, password_hash, avatar_type FROM users WHERE email = 'joe@shmo.com'");
    expect(user).toMatchObject({ username: 'Joe Shmo', cash: '100000', avatar_type: 'image/png' });
    expect(user.password_hash).not.toContain('JoeShmo123');
    expect(await bcrypt.compare('JoeShmo123', user.password_hash)).toBe(true);

    const avatar = await page.request.get(`/api/users/${user.id}/avatar`);
    expect(avatar.status()).toBe(200);
    expect(avatar.headers()['content-type']).toBe('image/png');
    expect(Buffer.from(await avatar.body()).equals(TINY_PNG)).toBe(true);

    const login = page.getByRole('form', { name: 'Log In' });
    await login.getByLabel('Email').fill('joe@shmo.com');
    await login.getByLabel('Password').fill('JoeShmo123');
    await login.getByRole('button', { name: 'Log In' }).click();
    await expect(page).toHaveURL('/portfolio');
    const portfolio = await (await page.request.get('/api/portfolio')).json();
    expect(portfolio.summary).toMatchObject({ cash: '100000', equity: '100000', totalReturn: 0 });
});

test('the avatar is optional', async ({ page }) => {
    await page.goto('/register');
    await fillValid(page, 'no.avatar@example.test', 'No Avatar');
    await fields(page).submit.click();
    await expect(page).toHaveURL('/login');

    const [user] = await query<{ avatar_type: string | null }>(
        "SELECT avatar_type FROM users WHERE email = 'no.avatar@example.test'");
    expect(user.avatar_type).toBeNull();
});

test('improper input is explained at each field and keeps Create Account disabled', async ({ page }) => {
    await page.goto('/register');
    const f = fields(page);

    await f.email.fill('pat@');
    await f.username.fill('Pat Lee');
    await f.password.fill('12345');
    await f.confirm.fill('1234');
    await f.confirm.blur();

    await expect(fieldBlock(f.email)).toContainText(/email/i);
    await expect(fieldBlock(f.password)).toContainText(/8 characters/i);
    await expect(fieldBlock(f.confirm)).toContainText(/match/i);
    await expect(f.submit).toBeDisabled();

    await f.email.fill('pat@lee.com');
    await f.password.fill('long-enough');
    await expect(f.submit).toBeDisabled();
    await f.confirm.fill('long-enough');
    await expect(fieldBlock(f.email)).not.toContainText(/not|valid|enter/i);
    await expect(fieldBlock(f.confirm)).not.toContainText(/match/i);
    await expect(f.submit).toBeEnabled();

    await f.username.fill('   ');
    await f.username.blur();
    await expect(f.submit).toBeDisabled();
});

test('a seven character password is too short and an eight character one is enough', async ({ page }) => {
    await page.goto('/register');
    const f = fields(page);
    await fillValid(page, 'eight@example.test', 'Eight', '1234567');
    await f.confirm.blur();
    await expect(fieldBlock(f.password)).toContainText(/8 characters/i);
    await expect(f.submit).toBeDisabled();

    await f.password.fill('12345678');
    await f.confirm.fill('12345678');
    await expect(f.submit).toBeEnabled();
});

test('an avatar must be a PNG, JPEG or WebP image', async ({ page }) => {
    await page.goto('/register');
    const f = fields(page);
    await fillValid(page, 'gif@example.test', 'Gif Fan');

    await f.avatar.setInputFiles({ name: 'animated.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
    await expect(f.submit).toBeDisabled();
    await expect(form(page).getByText(/png|jpe?g|webp/i).filter({ hasNotText: /^Avatar \(PNG/ })).toBeVisible();

    for (const [name, mimeType] of [['a.jpg', 'image/jpeg'], ['a.webp', 'image/webp'], ['a.png', 'image/png']]) {
        await f.avatar.setInputFiles({ name, mimeType, buffer: TINY_PNG });
        await expect(f.submit, mimeType).toBeEnabled();
    }
});

test('an email address that already has an account is refused at the email field', async ({ page }) => {
    await createUser({ email: 'joe@shmo.com', username: 'Joe Shmo' });
    await page.goto('/register');
    const f = fields(page);

    await fillValid(page, 'joe@shmo.com', 'Another Joe');
    await f.submit.click();
    await expect(page).toHaveURL('/register');
    await expect(fieldBlock(f.email)).toContainText(/already/i);

    await f.email.fill('JOE@SHMO.COM');
    await f.submit.click();
    await expect(page).toHaveURL('/register');
    await expect(fieldBlock(f.email)).toContainText(/already/i);

    const [{ count }] = await query<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM users WHERE lower(email) = 'joe@shmo.com'");
    expect(count).toBe(1);
});

test('two accounts may share a user name', async ({ page }) => {
    await createUser({ email: 'first.joe@example.test', username: 'Joe Shmo' });
    await page.goto('/register');
    await fillValid(page, 'second.joe@example.test', 'Joe Shmo');
    await fields(page).submit.click();
    await expect(page).toHaveURL('/login');

    const rows = await query("SELECT email FROM users WHERE username = 'Joe Shmo' ORDER BY email");
    expect(rows).toHaveLength(2);
});

test('the server enforces every rule whatever the client sends', async ({ request }) => {
    await createUser({ email: 'taken@example.test', username: 'Taken' });
    const valid = { email: 'api@example.test', username: 'Api User', password: 'api-password', confirmPassword: 'api-password' };

    const cases: [string, Record<string, string | { name: string; mimeType: string; buffer: Buffer }>, number][] = [
        ['bad email', { ...valid, email: 'not-an-email' }, 400],
        ['blank user name', { ...valid, username: '   ' }, 400],
        ['short password', { ...valid, password: 'short', confirmPassword: 'short' }, 400],
        ['mismatched passwords', { ...valid, confirmPassword: 'something-else' }, 400],
        ['gif avatar', { ...valid, avatar: { name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') } }, 400],
        ['huge avatar', { ...valid, avatar: { name: 'a.png', mimeType: 'image/png', buffer: Buffer.alloc(1024 * 1024 + 1, 1) } }, 400],
        ['taken email', { ...valid, email: 'Taken@Example.test' }, 409],
    ];
    for (const [label, multipart, status] of cases) {
        const response = await request.post('/api/auth/register', { multipart });
        expect(response.status(), label).toBe(status);
    }
    expect(await query("SELECT 1 FROM users WHERE email = 'api@example.test'")).toEqual([]);

    const created = await request.post('/api/auth/register', { multipart: valid });
    expect(created.status()).toBe(201);
    const [row] = await query<{ cash: string; password_hash: string }>(
        "SELECT cash::text, password_hash FROM users WHERE email = 'api@example.test'");
    expect(row.cash).toBe('100000');
    expect(row.password_hash).not.toBe(valid.password);
    expect(await bcrypt.compare(valid.password, row.password_hash)).toBe(true);
});
