import { expect, test, type Page } from "@playwright/test";
import bcrypt from 'bcrypt';
import { closeDatabase, connectDatabase, query } from "../../db/db";

const user = {
    id: '1b4a224e-3a10-4cee-95f1-c8916d52462b',
    email: 'trader@example.com',
    password: 'test-password',
    username: 'Wolfie Trader',
};

test.beforeAll(() => {
    connectDatabase(process.env.WOLFIEHOOD_E2E_DATABASE_URL!);
});

test.beforeEach(async () => {
    await query('TRUNCATE users CASCADE');
    const passwordHash = await bcrypt.hash(user.password, 4);

    await query(
        'INSERT INTO users (id, email, username, password_hash) VALUES ($1, $2, $3, $4)',
        [user.id, user.email, user.username, passwordHash],
    );
});

test.afterAll(closeDatabase);

async function submitLogin(page: Page, email: string, password: string) {
    const form = page.getByRole('form', { name: 'Log In' });
    await form.getByLabel('Email').fill(email);
    await form.getByLabel('Password').fill(password);
    await form.getByRole('button', { name: 'Log In' }).click();
}

test('guest can enter Markets and use browser history', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Continue as Guest' }).click();
    await expect(page).toHaveURL('/markets');
    await expect(page.getByRole('heading', { name: 'Markets' })).toBeVisible();

    const navigation = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(navigation.getByRole('link', { name: 'Portfolio'})).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Welcome to Wolfiehood' })).toBeVisible();
    await page.goForward();
    await expect(page.getByRole('heading', { name: 'Markets' })).toBeVisible();
});

test('guest session is empty and private URLs redirect to Login page', async ({ page }) => {
    const session = await page.request.get('/api/session');
    expect(session.status()).toBe(200);
    expect(await session.json()).toEqual({ viewer: null });

    for (const path of ['/portfolio', '/account']) {
        await page.goto(path);
        await expect(page).toHaveURL('/login');
        await expect(page.getByRole('heading', { name: 'Log In' })).toBeVisible();
    }
});

test('an unknown URL displays the not-found screen', async ({ page }) => {
    await page.goto('/does-not-exist');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

    await page.getByRole('link', { name: 'Return to Welcome' }).click();
    await expect(page).toHaveURL('/');
});

test('registration opens Login before starting a session', async ({ page }) => {
    const email = 'new.trader@example.com';
    await page.goto('/register');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('User name').fill('New Trader');
    await page.getByLabel('Password', { exact: true }).fill(user.password);
    await page.getByLabel('Confirm password').fill(user.password);
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page).toHaveURL('/login');
    expect(await (await page.request.get('/api/session')).json()).toEqual({ viewer: null });

    await submitLogin(page, email, user.password);
    await expect(page).toHaveURL('/portfolio');
    await expect(page.getByLabel('Account menu for New Trader', { exact: true })).toBeVisible();
});

test('login creates a session that survives a reload', async ({ page, context }) => {
    await page.goto('/login');
    await submitLogin(page, user.email.toUpperCase(), user.password);
    await expect(page).toHaveURL('/portfolio');
    await page.reload();
    await expect(page.getByLabel(`Account menu for ${user.username}`, { exact: true })).toBeVisible();

    const cookie = (await context.cookies()).find(({ name }) => name === 'session');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });

    const session = await page.request.get('/api/session');
    expect(session.status()).toBe(200);
    expect(await session.json()).toEqual({ viewer: { id: user.id, username: user.username, avatarUrl: null } });
});

test('wrong passwords and unknown emails receive the same feedback', async ({ page }) => {
    await page.goto('/login');
    const form = page.getByRole('form', { name: 'Log In' });

    for (const [email, password] of 
        [
            [user.email, 'wrong-password'],
            ['unknown@example.com', user.password],
        ]
    ) {
        await submitLogin(page, email, password);
        await expect(form.getByRole('alert')).toHaveText('Invalid email or password.');
        await expect(form.getByLabel('Email')).toHaveValue(email);
        await expect(form.getByLabel('Password')).toBeEmpty();
        await expect(page).toHaveURL('/login');
    }
});

test('logout clears the session and Back cannot reopen Portfolio', async ({ page, context }) => {
    await page.goto('/login');
    await submitLogin(page, user.email, user.password);
    await expect(page.getByLabel(`Account menu for ${user.username}`, { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Markets', exact: true }).click();
    await expect(page).toHaveURL('/markets');
    await page.getByLabel(`Account menu for ${user.username}`).click();
    const [response] = await Promise.all([
        page.waitForResponse((response) =>
            response.url().endsWith('/api/auth/logout') &&
            response.request().method() === 'POST'
        ),
        page.getByRole('button', { name: 'Logout', exact: true }).click(),
    ]);

    expect(response.status()).toBe(204);
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Welcome to Wolfiehood' })).toBeVisible();
    expect((await context.cookies()).some(({ name }) => name === 'session')).toBe(false);
    expect(await (await page.request.get('/api/session')).json()).toEqual({ viewer: null });

    await page.goBack();
    await expect(page).toHaveURL('/login');
});