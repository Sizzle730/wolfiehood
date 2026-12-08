/**
 * Discussion on the Stock Screen and the List Screen: use cases 2.23 Post Comment, 2.24 Reply to
 * Comment, 2.25 Edit Comment, 2.26 Delete Comment and 2.27 Like Comment
 */
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import {
    addListComment, addPrices, addReply, createList, createSecurity, createUser, likeComment, query,
    RATING, recentWeekdays, signIn, TINY_PNG, setupTestDatabase, type TestUser,
} from './support/wolfiehood';

setupTestDatabase();

let joe: TestUser;
let jane: TestUser;
let duol: string;
let ko: string;

test.beforeEach(async () => {
    joe = await createUser({ email: 'joe@shmo.com', username: 'Joe Shmo' });
    jane = await createUser({ email: 'jane@doe.com', username: 'Jane Doe' });
    await query("UPDATE users SET avatar = $1, avatar_type = 'image/png' WHERE id = $2", [TINY_PNG, joe.id]);
    duol = await createSecurity('DUOL', { name: 'Duolingo, Inc.' });
    ko = await createSecurity('KO', { name: 'Coca-Cola Company' });
    const days = recentWeekdays(5);
    await addPrices('DUOL', days.map((date, index) => ({ date, close: 300 + index })));
    await addPrices('KO', days.map((date, index) => ({ date, close: 60 + index })));
});

async function addStockComment(securityId: string, authorId: string, content: string, createdAt?: string | Date) {
    const [row] = await query<{ id: string }>(
        `INSERT INTO comments (author_id, security_id, content, created_at)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, now())) RETURNING id`,
        [authorId, securityId, content, createdAt ?? null]);
    return row.id;
}

const today = () => new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York',
}).format(new Date());

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

const panel = (page: Page) =>
    page.locator('section').filter({ has: page.getByRole('heading', { name: /^Comments \(\d+\)$/ }) });

/** the top-level comments, in the order shown */
const commentItems = (page: Page) => panel(page).locator(':scope > ul > li');
const commentTexts = (page: Page) => commentItems(page).locator(':scope > p:not([role="alert"])').allTextContents();
const comment = (page: Page, text: string) =>
    commentItems(page).filter({ has: page.locator(':scope > p', { hasText: new RegExp(`^${escape(text)}$`) }) });
const repliesOf = (item: Locator) => item.locator(':scope > ul > li');
/** the actions directly under a comment, not those of its replies */
const actionsOf = (item: Locator) => item.locator(':scope > div').filter({ has: item.page().getByRole('button') }).first();

function escape(text: string) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function guestPage(browser: Browser) {
    return (await browser.newContext()).newPage();
}

test.describe('2.23 Post Comment', () => {
    test('scenario: Joe posts "Owls are underrated." on DUOL; it appears at once, at the top, with avatar, name and date', async ({ page }) => {
        await addStockComment(duol, jane.id, 'Earnings next week', daysAgo(2));
        await signIn(page.request, joe);
        await page.goto('/stock/DUOL');
        await expect(panel(page).getByRole('heading', { name: /^Comments \(/ })).toHaveText('Comments (1)');

        const box = panel(page).getByRole('textbox', { name: 'Add a comment' });
        await box.fill('Owls are underrated.');
        await panel(page).getByRole('button', { name: 'Post' }).click();

        await expect(panel(page).getByRole('heading', { name: /^Comments \(/ })).toHaveText('Comments (2)');
        await expect.poll(() => commentTexts(page)).toEqual(['Owls are underrated.', 'Earnings next week']);
        await expect(box).toHaveValue('');

        const posted = comment(page, 'Owls are underrated.');
        await expect(posted.getByRole('link', { name: 'Joe Shmo' })).toHaveAttribute('href', `/investors/${joe.id}`);
        await expect(posted.locator('img')).toHaveAttribute('src', /.+/);
        await expect(posted).toContainText(today());

        const [stored] = await query<{ author_id: string; security_id: string; list_id: string | null }>(
            "SELECT author_id, security_id, list_id FROM comments WHERE content = 'Owls are underrated.'");
        expect(stored).toEqual({ author_id: joe.id, security_id: duol, list_id: null });

        const visitor = await guestPage(page.context().browser()!);
        await visitor.goto('/stock/DUOL');
        await expect.poll(() => commentTexts(visitor)).toEqual(['Owls are underrated.', 'Earnings next week']);
    });

    test('comments can be posted on a List Screen too', async ({ page }) => {
        const list = await createList(jane.id, { items: [{ symbol: 'KO', rating: RATING.buy }] });
        await signIn(page.request, joe);
        await page.goto(`/lists/${list}`);
        await panel(page).getByRole('textbox', { name: 'Add a comment' }).fill('Solid list');
        await panel(page).getByRole('button', { name: 'Post' }).click();
        await expect.poll(() => commentTexts(page)).toEqual(['Solid list']);

        await page.reload();
        await expect.poll(() => commentTexts(page)).toEqual(['Solid list']);
        const [stored] = await query<{ list_id: string; security_id: string | null }>('SELECT list_id, security_id FROM comments');
        expect(stored).toEqual({ list_id: list, security_id: null });

        await page.goto('/lists?owner=Jane');
        await expect(page.getByRole('main').getByRole('listitem').first()).toContainText(/1 comment/);
    });

    test('a blank comment, or one over 1,000 characters, cannot be posted', async ({ page }) => {
        await signIn(page.request, joe);
        await page.goto('/stock/DUOL');
        const box = panel(page).getByRole('textbox', { name: 'Add a comment' });
        const post = panel(page).getByRole('button', { name: 'Post' });

        await expect(post).toBeDisabled();
        await box.fill('   \n  ');
        await expect(post).toBeDisabled();
        await box.fill('x'.repeat(1001));
        await expect(post).toBeDisabled();

        await box.fill('y'.repeat(1000));
        await expect(post).toBeEnabled();
        await post.click();
        await expect(panel(page).getByRole('heading', { name: /^Comments \(/ })).toHaveText('Comments (1)');

        for (const content of ['', '   ', 'z'.repeat(1001)]) {
            const response = await page.request.post('/api/comments', { data: { securityId: duol, content } });
            expect(response.status(), `${content.length} characters`).toBe(400);
        }
        const rows = await query<{ length: number }>('SELECT length(content) AS length FROM comments');
        expect(rows).toEqual([{ length: 1000 }]);
    });

    test('comments are shown as plain text, so nobody can inject scripts', async ({ page }) => {
        const attack = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><b>bold?</b>';
        await signIn(page.request, joe);
        await page.goto('/stock/DUOL');
        await panel(page).getByRole('textbox', { name: 'Add a comment' }).fill(attack);
        await panel(page).getByRole('button', { name: 'Post' }).click();

        await expect.poll(() => commentTexts(page)).toEqual([attack]);
        await expect(panel(page).locator('b')).toHaveCount(0);
        await expect(panel(page).locator('img[src="x"]')).toHaveCount(0);

        const visitor = await guestPage(page.context().browser()!);
        await visitor.goto('/stock/DUOL');
        await expect.poll(() => commentTexts(visitor)).toEqual([attack]);
        await expect(panel(visitor).locator('script, b, img[src="x"]')).toHaveCount(0);
        expect(await visitor.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
        expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    });

    test('a guest sees the comments and a note saying to log in', async ({ page }) => {
        await addStockComment(duol, jane.id, 'Visible to everyone');
        await page.goto('/stock/DUOL');
        await expect.poll(() => commentTexts(page)).toEqual(['Visible to everyone']);
        await expect(panel(page).getByText(/log in to comment/i)).toBeVisible();
        await expect(panel(page).getByRole('link', { name: /log in/i })).toHaveAttribute('href', /\/login/);
        await expect(panel(page).getByRole('textbox')).toHaveCount(0);
        await expect(panel(page).getByRole('button', { name: /^(Post|Reply|Edit|Delete)$/ })).toHaveCount(0);

        const response = await page.request.post('/api/comments', { data: { securityId: duol, content: 'Sneaky' } });
        expect(response.status()).toBe(401);
    });

    test('long discussions can be read to the end', async ({ page }) => {
        for (let n = 1; n <= 13; n++) await addStockComment(duol, jane.id, `Comment ${n}`, daysAgo(14 - n));
        await page.goto('/stock/DUOL');
        await expect(panel(page).getByRole('heading', { name: /^Comments \(/ })).toHaveText('Comments (13)');
        const more = panel(page).getByRole('button', { name: /show more/i });
        while (await more.isVisible()) await more.click();
        await expect.poll(async () => (await commentTexts(page)).length).toBe(13);
        expect((await commentTexts(page))[0]).toBe('Comment 13');
        expect((await commentTexts(page))[12]).toBe('Comment 1');
    });
});

test.describe('2.24 Reply to Comment', () => {
    test('scenario: Jane replies "Agreed." to Joe\'s comment; it is indented beneath it, oldest first', async ({ page }) => {
        const joes = await addStockComment(duol, joe.id, 'Owls are underrated.', daysAgo(1));
        const anna = await createUser({ username: 'Anna Early' });
        await addReply(joes, anna.id, 'First!', daysAgo(0.5));
        await addStockComment(duol, anna.id, 'Unrelated', daysAgo(3));

        await signIn(page.request, jane);
        await page.goto('/stock/DUOL');
        const target = comment(page, 'Owls are underrated.');
        await actionsOf(target).getByRole('button', { name: 'Reply', exact: true }).click();

        const box = target.getByRole('textbox', { name: 'Write a reply' });
        await expect(box).toBeVisible();
        await box.fill('Agreed.');
        await target.getByRole('button', { name: 'Reply', exact: true }).last().click();
        await expect(box).toHaveCount(0);

        const replies = repliesOf(target);
        await expect(replies).toHaveCount(2);
        await expect(replies.nth(0)).toContainText('First!');
        await expect(replies.nth(1)).toContainText('Agreed.');
        await expect(replies.nth(1).getByRole('link', { name: 'Jane Doe' })).toHaveAttribute('href', `/investors/${jane.id}`);
        await expect(replies.nth(1)).toContainText(today());

        const commentBox = await target.boundingBox();
        const replyBox = await replies.nth(1).boundingBox();
        expect(replyBox!.x).toBeGreaterThan(commentBox!.x + 4);

        for (const reply of await replies.all()) {
            await expect(reply.getByRole('button', { name: 'Reply' })).toHaveCount(0);
        }
        expect(await commentTexts(page)).toEqual(['Owls are underrated.', 'Unrelated']);
        await expect(comment(page, 'Unrelated').locator(':scope > ul > li')).toHaveCount(0);

        await page.reload();
        await expect(repliesOf(comment(page, 'Owls are underrated.'))).toHaveText([/First!/, /Agreed\./]);
        const stored = await query<{ author_id: string }>("SELECT author_id FROM replies WHERE content = 'Agreed.'");
        expect(stored).toEqual([{ author_id: jane.id }]);
    });

    test('a blank reply cannot be sent, and Cancel closes the box', async ({ page }) => {
        const joes = await addStockComment(duol, joe.id, 'Owls are underrated.');
        await signIn(page.request, jane);
        await page.goto('/stock/DUOL');
        const target = comment(page, 'Owls are underrated.');
        await actionsOf(target).getByRole('button', { name: 'Reply', exact: true }).click();
        const send = target.getByRole('button', { name: 'Reply', exact: true }).last();
        await expect(send).toBeDisabled();
        await target.getByRole('textbox', { name: 'Write a reply' }).fill('   ');
        await expect(send).toBeDisabled();
        await target.getByRole('textbox', { name: 'Write a reply' }).fill('Never mind');
        await target.getByRole('button', { name: 'Cancel' }).click();
        await expect(target.getByRole('textbox', { name: 'Write a reply' })).toHaveCount(0);
        await expect(repliesOf(target)).toHaveCount(0);

        expect((await page.request.post(`/api/comments/${joes}/replies`, { data: { content: '' } })).status()).toBe(400);
        expect((await page.request.post(`/api/comments/${joes}/replies`, { data: { content: 'r'.repeat(1001) } })).status()).toBe(400);
        const guest = (await page.context().browser()!.newContext()).request;
        expect((await guest.post(`/api/comments/${joes}/replies`, { data: { content: 'Guest reply' } })).status()).toBe(401);
        const [{ count }] = await query<{ count: number }>('SELECT COUNT(*)::int AS count FROM replies');
        expect(count).toBe(0);
    });

    test('there is only one level of replies', async ({ page }) => {
        const joes = await addStockComment(duol, joe.id, 'Owls are underrated.');
        const reply = await addReply(joes, jane.id, 'Agreed.');
        await signIn(page.request, joe);
        const response = await page.request.post(`/api/comments/${reply}/replies`, { data: { content: 'Nested?' } });
        expect(response.status()).toBe(404);
        const [{ count }] = await query<{ count: number }>('SELECT COUNT(*)::int AS count FROM replies');
        expect(count).toBe(1);
    });
});

test.describe('2.25 Edit Comment', () => {
    test('scenario: Joe fixes a typo; the comment then reads "(edited)" beside its date', async ({ page }) => {
        const id = await addStockComment(duol, joe.id, 'Owls are undrerated.');
        await signIn(page.request, joe);
        await page.goto('/stock/DUOL');
        const target = comment(page, 'Owls are undrerated.');
        await expect(target).not.toContainText('(edited)');

        await actionsOf(target).getByRole('button', { name: 'Edit', exact: true }).click();
        const editor = panel(page).getByRole('textbox', { name: 'Edit comment' });
        await expect(editor).toHaveValue('Owls are undrerated.');
        await editor.fill('Owls are underrated.');
        await panel(page).getByRole('button', { name: 'Save' }).click();
        await expect(editor).toHaveCount(0);

        const fixed = comment(page, 'Owls are underrated.');
        await expect(fixed).toBeVisible();
        await expect(fixed.locator(':scope > div').first()).toContainText(new RegExp(`${escape(today())}\\s*\\(edited\\)`));

        await page.reload();
        await expect(comment(page, 'Owls are underrated.')).toContainText('(edited)');
        const [stored] = await query<{ content: string; edited: boolean }>('SELECT content, edited FROM comments WHERE id = $1', [id]);
        expect(stored).toEqual({ content: 'Owls are underrated.', edited: true });
    });

    test('Cancel leaves the comment as it was', async ({ page }) => {
        await addStockComment(duol, joe.id, 'Original words');
        await signIn(page.request, joe);
        await page.goto('/stock/DUOL');
        const target = comment(page, 'Original words');
        await actionsOf(target).getByRole('button', { name: 'Edit', exact: true }).click();
        await panel(page).getByRole('textbox', { name: 'Edit comment' }).fill('Different words');
        await panel(page).getByRole('button', { name: 'Cancel' }).click();

        await expect(comment(page, 'Original words')).toBeVisible();
        await expect(comment(page, 'Original words')).not.toContainText('(edited)');
        const [stored] = await query<{ content: string; edited: boolean }>('SELECT content, edited FROM comments');
        expect(stored).toEqual({ content: 'Original words', edited: false });
    });

    test('an edit must still be a proper comment', async ({ page }) => {
        const id = await addStockComment(duol, joe.id, 'Original words');
        await signIn(page.request, joe);
        await page.goto('/stock/DUOL');
        await actionsOf(comment(page, 'Original words')).getByRole('button', { name: 'Edit', exact: true }).click();
        const editor = panel(page).getByRole('textbox', { name: 'Edit comment' });
        const save = panel(page).getByRole('button', { name: 'Save' });
        await editor.fill('  ');
        await expect(save).toBeDisabled();
        await editor.fill('e'.repeat(1001));
        await expect(save).toBeDisabled();

        for (const content of ['', 'e'.repeat(1001)]) {
            expect((await page.request.patch(`/api/comments/${id}`, { data: { content } })).status()).toBe(400);
        }
        const [stored] = await query<{ content: string }>('SELECT content FROM comments');
        expect(stored.content).toBe('Original words');
    });

    test('only its author may edit a comment: for others the link is not visible and the server refuses', async ({ page, browser }) => {
        const id = await addStockComment(duol, joe.id, 'Joe wrote this');
        await signIn(page.request, jane);
        await page.goto('/stock/DUOL');
        const target = comment(page, 'Joe wrote this');
        await expect(actionsOf(target).getByRole('button', { name: 'Like (0)' })).toBeVisible();
        await expect(target.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);

        expect((await page.request.patch(`/api/comments/${id}`, { data: { content: 'Jane rewrote it' } })).status()).toBe(403);
        const guest = (await browser.newContext()).request;
        expect((await guest.patch(`/api/comments/${id}`, { data: { content: 'Guest rewrote it' } })).status()).toBe(401);

        const [stored] = await query<{ content: string; edited: boolean }>('SELECT content, edited FROM comments');
        expect(stored).toEqual({ content: 'Joe wrote this', edited: false });
    });
});

test.describe('2.26 Delete Comment', () => {
    test('scenario: Joe regrets a comment, deletes it, and it and its one reply are gone', async ({ page }) => {
        await addStockComment(duol, joe.id, 'Keep this one', daysAgo(2));
        const regretted = await addStockComment(duol, joe.id, 'I regret this', daysAgo(1));
        const reply = await addReply(regretted, jane.id, 'Yikes');
        await likeComment(regretted, [jane.id]);
        await query('INSERT INTO reply_likes (user_id, reply_id) VALUES ($1, $2)', [joe.id, reply]);

        await signIn(page.request, joe);
        await page.goto('/stock/DUOL');
        await expect(panel(page).getByRole('heading', { name: /^Comments \(/ })).toHaveText('Comments (2)');

        const target = comment(page, 'I regret this');
        await actionsOf(target).getByRole('button', { name: 'Delete', exact: true }).click();
        const verify = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Delete comment?' }) });
        await expect(verify).toBeVisible();
        await expect(verify).toContainText(/repl(y|ies)/i);

        await verify.getByRole('button', { name: 'Cancel' }).click();
        await expect(verify).toHaveCount(0);
        await expect(target).toBeVisible();
        await expect(repliesOf(target)).toHaveCount(1);

        await actionsOf(target).getByRole('button', { name: 'Delete', exact: true }).click();
        await verify.getByRole('button', { name: /^Delete/ }).click();
        await expect(verify).toHaveCount(0);
        await expect(panel(page).getByRole('heading', { name: /^Comments \(/ })).toHaveText('Comments (1)');
        await expect.poll(() => commentTexts(page)).toEqual(['Keep this one']);
        await expect(panel(page).getByText('Yikes')).toHaveCount(0);

        await page.reload();
        await expect.poll(() => commentTexts(page)).toEqual(['Keep this one']);
        const [left] = await query<{ comments: number; replies: number; likes: number; replyLikes: number }>(
            `SELECT (SELECT COUNT(*)::int FROM comments WHERE id = $1) AS comments,
                    (SELECT COUNT(*)::int FROM replies WHERE comment_id = $1) AS replies,
                    (SELECT COUNT(*)::int FROM comment_likes WHERE comment_id = $1) AS likes,
                    (SELECT COUNT(*)::int FROM reply_likes WHERE reply_id = $2) AS "replyLikes"`, [regretted, reply]);
        expect(left).toEqual({ comments: 0, replies: 0, likes: 0, replyLikes: 0 });
    });

    test('only its author may delete a comment', async ({ page, browser }) => {
        const id = await addStockComment(duol, joe.id, 'Joe wrote this');
        await signIn(page.request, jane);
        await page.goto('/stock/DUOL');
        await expect(comment(page, 'Joe wrote this')).toBeVisible();
        await expect(comment(page, 'Joe wrote this').getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);

        expect((await page.request.delete(`/api/comments/${id}`)).status()).toBe(403);
        const guest = (await browser.newContext()).request;
        expect((await guest.delete(`/api/comments/${id}`)).status()).toBe(401);
        const [{ count }] = await query<{ count: number }>('SELECT COUNT(*)::int AS count FROM comments');
        expect(count).toBe(1);
    });

    test('a comment on a list can be deleted from the List Screen', async ({ page }) => {
        const list = await createList(jane.id, { items: [{ symbol: 'KO', rating: RATING.buy }] });
        await addListComment(list, joe.id, 'Wrong list');
        await signIn(page.request, joe);
        await page.goto(`/lists/${list}`);
        await actionsOf(comment(page, 'Wrong list')).getByRole('button', { name: 'Delete', exact: true }).click();
        await page.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click();
        await expect(panel(page).getByRole('heading', { name: /^Comments \(/ })).toHaveText('Comments (0)');
        const [{ count }] = await query<{ count: number }>('SELECT COUNT(*)::int AS count FROM comments');
        expect(count).toBe(0);
    });
});

test.describe('2.27 Like Comment', () => {
    test('scenario: Jane likes a comment on KO, then sorts by Most liked', async ({ page }) => {
        const fans: string[] = [];
        for (let n = 1; n <= 3; n++) fans.push((await createUser({ username: `Fan ${n}` })).id);
        const oldest = await addStockComment(ko, joe.id, 'Dividends forever', daysAgo(3));
        const popular = await addStockComment(ko, joe.id, 'Best brand in the world', daysAgo(2));
        await addStockComment(ko, joe.id, 'Sugar tax risk', daysAgo(1));
        await likeComment(oldest, fans.slice(0, 1));
        await likeComment(popular, fans);

        await signIn(page.request, jane);
        await page.goto('/stock/KO');
        await expect.poll(() => commentTexts(page)).toEqual(['Sugar tax risk', 'Best brand in the world', 'Dividends forever']);

        const like = actionsOf(comment(page, 'Dividends forever')).getByRole('button', { name: /^Liked? \(\d+\)$/ });
        await expect(like).toHaveText('Like (1)');
        await like.click();
        await expect(like).toHaveText('Liked (2)');
        await expect(like).toHaveAttribute('aria-pressed', 'true');

        await panel(page).getByRole('combobox', { name: 'Sort' }).selectOption({ label: 'Most liked' });
        await expect.poll(() => commentTexts(page)).toEqual(['Best brand in the world', 'Dividends forever', 'Sugar tax risk']);
        await expect(actionsOf(comment(page, 'Dividends forever')).getByRole('button', { name: /^Liked? \(/ })).toHaveText('Liked (2)');

        await panel(page).getByRole('combobox', { name: 'Sort' }).selectOption({ label: 'Newest' });
        await expect.poll(() => commentTexts(page)).toEqual(['Sugar tax risk', 'Best brand in the world', 'Dividends forever']);

        await page.reload();
        const again = actionsOf(comment(page, 'Dividends forever')).getByRole('button', { name: /^Liked? \(\d+\)$/ });
        await expect(again).toHaveText('Liked (2)');
        await again.click();
        await expect(again).toHaveText('Like (1)');
        await expect(again).toHaveAttribute('aria-pressed', 'false');
        const rows = await query('SELECT 1 FROM comment_likes WHERE comment_id = $1 AND user_id = $2', [oldest, jane.id]);
        expect(rows).toHaveLength(0);
    });

    test('replies can be liked too', async ({ page }) => {
        const id = await addStockComment(ko, joe.id, 'Dividends forever');
        const reply = await addReply(id, joe.id, 'And ever');
        await signIn(page.request, jane);
        await page.goto('/stock/KO');
        const replyLike = repliesOf(comment(page, 'Dividends forever')).first().getByRole('button', { name: /^Liked? \(\d+\)$/ });
        await replyLike.click();
        await expect(replyLike).toHaveText('Liked (1)');
        const rows = await query('SELECT 1 FROM reply_likes WHERE reply_id = $1 AND user_id = $2', [reply, jane.id]);
        expect(rows).toHaveLength(1);
        await replyLike.click();
        await expect(replyLike).toHaveText('Like (0)');
    });

    test('a user\'s like counts only once', async ({ page }) => {
        const id = await addStockComment(ko, joe.id, 'Dividends forever');
        const reply = await addReply(id, joe.id, 'And ever');
        await signIn(page.request, jane);
        for (let attempt = 0; attempt < 3; attempt++) {
            const response = await page.request.put(`/api/comments/${id}/like`, { data: { liked: true } });
            expect(await response.json()).toMatchObject({ liked: true, likeCount: 1 });
            const replyResponse = await page.request.put(`/api/replies/${reply}/like`, { data: { liked: true } });
            expect(await replyResponse.json()).toMatchObject({ liked: true, likeCount: 1 });
        }
        const [counts] = await query<{ comments: number; replies: number }>(
            `SELECT (SELECT COUNT(*)::int FROM comment_likes) AS comments, (SELECT COUNT(*)::int FROM reply_likes) AS replies`);
        expect(counts).toEqual({ comments: 1, replies: 1 });
    });

    test('a guest sees the count but cannot like', async ({ page }) => {
        const id = await addStockComment(ko, joe.id, 'Dividends forever');
        await likeComment(id, [jane.id]);
        await page.goto('/stock/KO');
        await expect(comment(page, 'Dividends forever')).toContainText('Like (1)');
        await expect(panel(page).getByRole('button', { name: /^Liked? \(/ })).toHaveCount(0);
        expect((await page.request.put(`/api/comments/${id}/like`, { data: { liked: true } })).status()).toBe(401);
    });
});
