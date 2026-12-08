import { withTransaction } from "@/db/db";
import { PopularityPicker, Random, splitByPopularity } from "./random";
import { CommentRow, DAY_MS, DEFAULT_SEED, GeneratedData, HistoricalCloses, ListItemRow, ListRow, Pair, PositionRow, ReplyRow, SampleConfig, SampleSummary, SampleUser, SHARED_PASSWORD, TradeRow } from "./sampleTypes";
import { readHistoricalCloses, requireEmptyUsers, saveGeneratedData } from "./sampleDataRepository";
import { PoolClient } from "pg";
import { hashPassword } from "@/lib/passwords";
import { STARTING_CASH } from "@/lib/tradingRules";

const FIRST_NAMES = ['Zain', 'Chris', 'Warren', 'Richard', 'Jeffrey', 'Deanna', 'Joel', 'Sherman', 'Una',
     'Amy', 'Aretha', 'Arnold', 'Weldon', 'Oswald', 'Yancy', 'Clement', 'Lacey', 'Madison', 'Cory',
     'Beverly', 'Jeremy', 'Murray', 'Howard', 'Ashley', 'Randolph', 'Rachel', 'Spencer', 'Nichola', 'Gordon', 'Keith'];

const LAST_NAMES = ['Raza', 'Mata', 'Bufett', 'McKenna', 'Lois', 'Todd', 'Garey', 'Scarlett', 'Maynard',
     'Ross', 'Page', 'Evaline', 'Smith', 'Colbert', 'Kelsey', 'Dane', 'Harvey', 'Niles', 'Alfred',
     'Byron', 'Nicholas', 'Kerrie', 'Philip', 'Randell', 'Forrest', 'Brandy', 'Creed', 'Godwin', 'Clinton', 'Evans'];

const LIST_DESCRIPTIONS = [
    'Holding these forever',
    'Copying my rich brother-in-laws trades',
    'YOLO',
    'High risk, high reward',
    'Updated picks after earnings season',
    'Buying these once I get my paycheck',
    'These are going to the moon',
    'Monay monay monayy',
    'Watching these for now, lets see where they go',
    'DO NOT buy these stocks if you wanna be poor for the rest of your life',
    "Copying congress's trades...",
    "'What did I miss?' - Drake",
    'Its just too ez for me',
    'Watchlist for the next pullback',
    "Invest in these and you're set for life"
];

const ITEM_NOTES = [
    'Strong earnings',
    'I love the company',
    'IDK what they do but it sounds cool',
    'The future right here',
    'They keep making me money',
    'My brother-in-law said to invest in it',
    "It'll make me rich one day",
    'Just felt like it',
    'I love their products',
    'Its going to the moon',
];

const STOCK_COMMENTS = [
    "Strong buy for me, financials are strong.",
    "Company's quarterly earnings look rought, stay vigilant.",
    "I've been following this company for a while, they have a strong business.",
    "Still bullish despite the recent volatility.",
    "Adding this to my watchlist!",
    "I'd wait for a better entry point.",
    "Slightly overvalued in my opinion.",
    "this company made me homeless",
    "CEO owes me an apology...",
    "My portfolio is a crime scene, don't take a look.",
    "Even with fake money these losses hurt :(",
    "even from the grave, Warren Buffet wouldn't approve",
    "my kids just lost their college funds",
    "my stomach has better growth potential",
    "can I trade with bitcoin?",
    "I am now a long-term investor against my will",
    "bought 4000 shares because the logo looks cool",
];

const LIST_COMMENTS = [
    "fantastic list!",
    "thanks! these reccommendations earned me a ton of money",
    "beware, the sectors that make up a majority of this list have been struggling lately",
    "not diversified enough...",
    "Adding this to my watchlist!",
    "Pretty solid selection of stocks.",
    "Would love to see some more exposure to other sectors.",
    "this has to be the recession starter pack",
    "my favorite list of companies to avoid",
    "OP, is this a hit list?",
    "this list is so bad, i'll make one that only has inverse ETFs of these stocks",
    "the SEC wants to know your location",
    "be completely honest, were you high while making this?",
    "finally, I found someone worse at investing than I am lol",
    "Let him cook",
    "can I give you a kiss?",
];

const REPLIES = [
    'I agree',
    '100%',
    'Yessir',
    'Bro what',
    'Good call',
    'YUP',
    "I'll look into this",
    'Who let this guy in here',
    'nah',
    "We'll see next quarter",
    "This is the way.",
    "Gotta disagree with you on this one",
    'huh',
    'my brother-in-law says your wrong',
    'No way',
    'Hit the road, dude',
    "this site needs GIFs",
];

interface PasswordHashes {
    shared: string;
    joe: string;
    jane: string;
}

interface Holding {
    shares: number;
    avgCost: number;
}

interface SimulatedAccount {
    userId: string;
    cash: number;
    holdings: Map<number, Holding>;
}

export function printSummary(summary: SampleSummary, config: SampleConfig, startedAt: number): void {
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`Sample data ready in ${seconds}s (seed ${config.seed}, size ${config.sizeName})`);
    console.log(`users ${summary.users}, lists ${summary.lists}, comments ${summary.comments}, replies ${summary.replies}, trades ${summary.trades}, likes ${summary.likes}`);
    console.log(`log in as joe@shmo.com / 12345678 or jane@doe.com / abcdefgh (everyone else: ${SHARED_PASSWORD})`);
}

export class SampleDataGenerator {
    private random: Random = new Random(DEFAULT_SEED);
    private stockPicker: PopularityPicker = new PopularityPicker(1, 1);
    private now = 0;

    async run(config: SampleConfig): Promise<void> {
        const startedAt = Date.now();
        const summary = await withTransaction(async (tx) => {
            await requireEmptyUsers(tx);
            return this.generate(tx, config);
        });

        printSummary(summary, config, startedAt);
    }

    async generate(tx: PoolClient, config: SampleConfig): Promise<SampleSummary> {
        this.random = new Random(config.seed);

        const hashes: PasswordHashes = {
            shared: await hashPassword(SHARED_PASSWORD),
            joe: await hashPassword('12345678'),
            jane: await hashPassword('abcdefgh'),
        };

        const history = await readHistoricalCloses(tx, config.size.stockPool);

        const lastTradingDay = history.dates[history.dates.length - 1];
        const referenceDay = config.referenceDate ?? lastTradingDay;
        
        this.now = Date.parse(`${referenceDay}T21:00:00Z`);
        this.stockPicker = new PopularityPicker(history.ids.length, 0.9);

        const users = this.generateUsers(config, history, hashes);
        const { trades, positions } = this.generateTrades(config, history, users);
        const discussion = this.generateListsAndDiscussion(config, history, users);

        const data: GeneratedData = {
            users,
            trades,
            positions,
            lists: discussion.lists,
            items: discussion.items,
            listLikes: discussion.listLikes,
            comments: discussion.comments,
            replies: discussion.replies,
            commentLikes: discussion.commentLikes,
            replyLikes: discussion.replyLikes,
        };

        await saveGeneratedData(tx, data);

        return {
            users: data.users.length,
            lists: data.lists.length,
            comments: data.comments.length,
            replies: data.replies.length,
            trades: data.trades.length,
            likes: data.listLikes.length + data.commentLikes.length + data.replyLikes.length,
        };
    }

    private generateUsers(config: SampleConfig, history: HistoricalCloses, hashes: PasswordHashes): SampleUser[] {
        const firstDayMs = Date.parse(`${history.dates[0]}T14:00:00Z`);
        const users: SampleUser[] = [];

        users.push({
            id: this.random.uuid(), email: 'joe@shmo.com', username: 'Joe Shmo',
            passwordHash: hashes.joe, sharePortfolio: true, createdAt: this.signUpTime(firstDayMs),
        });
        users.push({
            id: this.random.uuid(), email: 'jane@doe.com', username: 'Jane Doe',
            passwordHash: hashes.jane, sharePortfolio: true, createdAt: this.signUpTime(firstDayMs),
        });

        const takenUsernames = new Set<string>(['joeshmo', 'janedoe']);
        while (users.length < config.size.users) {
            const username = this.makeUsername(takenUsernames);
            users.push({
                id: this.random.uuid(),
                email: `${username.toLowerCase().replace(/\s+/g, '.')}@example.com`,
                username,
                passwordHash: hashes.shared,
                sharePortfolio: this.random.chance(0.8),
                createdAt: this.signUpTime(firstDayMs),
            });
        }
        return users;
    }

    private signUpTime(firstDayMs: number): number {
        return firstDayMs - this.random.int(1, 60) * DAY_MS;
    }

    private makeUsername(taken: Set<string>): string {
         while (true) {
            const base = `${this.random.pick(FIRST_NAMES)} ${this.random.pick(LAST_NAMES)}`;
            let username = base;
            if (taken.has(username)) {
                username = base + this.random.int(1, 999);
            }
            if (!taken.has(username)) {
                taken.add(username);
                return username;
            }
        }
    }

    private generateTrades( config: SampleConfig, history: HistoricalCloses, users: SampleUser[]): { trades: TradeRow[]; positions: PositionRow[] } {
        const minimumPerUser = Math.floor(config.size.trades / config.size.users / 5);
        const tradeCounts = splitByPopularity(config.size.trades, users.length, minimumPerUser, 0.7);
        const lastDay = history.dates.length - 1;

        const trades: TradeRow[] = [];
        const positions: PositionRow[] = [];

        for (let userIndex = 0; userIndex < users.length; userIndex++) {
            const account: SimulatedAccount = {
                userId: users[userIndex].id,
                cash: STARTING_CASH,
                holdings: new Map(),
            };

            const tradeDays: number[] = [];
            for (let i = 0; i < tradeCounts[userIndex]; i++) {
                tradeDays.push(this.random.int(0, lastDay));
            }
            tradeDays.sort((a, b) => a - b);

            for (let tradeNumber = 0; tradeNumber < tradeDays.length; tradeNumber++) {
                const day = tradeDays[tradeNumber];
                const tradedAt = Date.parse(`${history.dates[day]}T21:00:00Z`) + tradeNumber * 1000;
                const wantsToSell = account.holdings.size > 0 && this.random.chance(0.3);
                let trade: TradeRow | null = null;

                if (!wantsToSell) {
                    trade = this.tryBuy(account, history, day, tradedAt);
                }
                if (trade === null && account.holdings.size > 0) {
                    trade = this.trySell(account, history, day, tradedAt);
                }
                if (trade !== null) {
                    trades.push(trade);
                }
            }

            for (const [stock, holding] of account.holdings) {
                positions.push({
                    userId: account.userId,
                    securityId: history.ids[stock],
                    shares: holding.shares,
                    avgCost: holding.avgCost.toFixed(2),
                });
            }
        }

        return { trades, positions };
    }

    private tryBuy(account: SimulatedAccount, history: HistoricalCloses, day: number, tradedAt: number): TradeRow | null {
        const stock = this.stockPicker.pick(this.random);
        const price = history.closes[stock][day];
        const priceText = history.closeTexts[stock][day];
        if (price === null || priceText === null) {
            return null;
        }

        const budget = account.cash * (0.01 + this.random.next() * 0.2);
        const shares = Math.floor(budget / price);
        if (shares < 1) {
            return null;
        }

        const cost = shares * price;
        if (cost > account.cash - 1) {
            return null;
        }

        const holding = account.holdings.get(stock);
        if (holding === undefined) {
            account.holdings.set(stock, { shares, avgCost: price });
        }
        else {
            const totalCost = holding.shares * holding.avgCost + shares * price;
            holding.shares = holding.shares + shares;
            holding.avgCost = totalCost / holding.shares;
        }
        account.cash = account.cash - cost;

        return {
                id: this.random.uuid(), userId: account.userId, securityId: history.ids[stock],
                side: 'BUY', shares, price: priceText, tradedAt,
        };
    }

    private trySell(account: SimulatedAccount, history: HistoricalCloses, day: number, tradedAt: number): TradeRow | null {
        const heldStocks = Array.from(account.holdings.keys());

        const stock = this.random.pick(heldStocks);
        const price = history.closes[stock][day];
        const priceText = history.closeTexts[stock][day];
        if (price === null || priceText === null) {
            return null;
        }

        const holding = account.holdings.get(stock)!;
        const sellsEverything = this.random.chance(0.3);
        const shares = sellsEverything ? holding.shares : this.random.int(1, holding.shares);

        if (shares === holding.shares) {
            account.holdings.delete(stock);
        }
        else {
            holding.shares = holding.shares - shares;
        }
        account.cash = account.cash + shares * price;

        return {
                id: this.random.uuid(), userId: account.userId, securityId: history.ids[stock],
                side: 'SELL', shares, price: priceText, tradedAt,
        };
    }

    private generateListsAndDiscussion(config: SampleConfig, history: HistoricalCloses, users: SampleUser[]) {
        const { lists, items } = this.makeLists(config, history, users);
        const publishedLists = lists.filter((list) => list.publishedAt !== null);
        const comments = this.makeComments(config, history, users, publishedLists);
        const replies = this.makeReplies(config, users, comments);

        const listPicker = new PopularityPicker(publishedLists.length, 0.7);
        const listLikes = this.collectUniquePairs(config.size.listLikes, () => {
            const list = publishedLists[listPicker.pick(this.random)];
            const liker = this.random.pick(users);
            if (liker.id === list.ownerId) {
                return null;
            }
            return [list.id, liker.id];
        });

        const commentPicker = new PopularityPicker(comments.length, 0.8);
        const commentLikes = this.collectUniquePairs(config.size.commentLikes, () => {
            const comment = comments[commentPicker.pick(this.random)];
            const liker = this.random.pick(users);
            if (liker.id === comment.authorId) {
                return null;
            }
            return [liker.id, comment.id];
        });

        const replyPicker = new PopularityPicker(replies.length, 0.8);
        const replyLikes = this.collectUniquePairs(config.size.replyLikes, () => {
            const reply = replies[replyPicker.pick(this.random)];
            const liker = this.random.pick(users);
            if (liker.id === reply.authorId) {
                return null;
            }
            return [liker.id, reply.id];
        });

        return { lists, items, listLikes, comments, replies, commentLikes, replyLikes };
    }

    private makeLists(config: SampleConfig, history: HistoricalCloses, users: SampleUser[]): { lists: ListRow[]; items: ListItemRow[] } {
        const listCounts = this.assignListCounts(config, users.length);
        const lists: ListRow[] = [];
        const items: ListItemRow[] = [];

        for (let userIndex = 0; userIndex < users.length; userIndex++) {
            const owner = users[userIndex];
            const listCount = listCounts[userIndex];
            const favorites = this.pickDistinctStocks(this.random.int(4, 10));
            const lastRating = new Map<number, number>();

            const daysAgoList: number[] = [];
            for (let i = 0; i < listCount; i++) {
                daysAgoList.push(365 * Math.pow(this.random.next(), 1.5));
            }
            daysAgoList.sort((a, b) => b - a);

            for (let listNumber = 0; listNumber < listCount; listNumber++) {
                const isDraft = listNumber === listCount - 1 && this.random.chance(0.1);
                const publishedAt = isDraft ? null : this.now - daysAgoList[listNumber] * DAY_MS;
                const updatedAt = isDraft ? this.now - this.random.next() * 3 * DAY_MS : publishedAt!;

                const list: ListRow = {
                    id: this.random.uuid(),
                    ownerId: owner.id,
                    description: this.random.chance(0.85) ? this.random.pick(LIST_DESCRIPTIONS) : null,
                    updatedAt,
                    publishedAt,
                };
                lists.push(list);

                const itemCount = this.random.int(3, 8);
                const stocksInList = this.random.shuffle(favorites).slice(0, itemCount);
                if (stocksInList.length < itemCount) {
                    const extras = this.pickDistinctStocks(itemCount);
                    for (const stock of extras) {
                        if (stocksInList.length < itemCount && !stocksInList.includes(stock)) {
                            stocksInList.push(stock);
                        }
                    }
                }

                for (let position = 0; position < stocksInList.length; position++) {
                    const stock = stocksInList[position];

                    const previous = lastRating.get(stock);
                    let rating: number;
                    if (previous === undefined) {
                        rating = this.random.int(-1, 2);
                    }
                    else {
                        rating = Math.max(-2, Math.min(2, previous + this.random.int(-1, 1)));
                    }
                    lastRating.set(stock, rating);

                    let targetPrice: string | null = null;
                    if (this.random.chance(0.6)) {
                        const target = history.latestClose[stock] * (1 + rating * 0.08 + (this.random.next() - 0.5) * 0.1);
                        targetPrice = Math.max(0.01, target).toFixed(2);
                    }

                    items.push({
                        listId: list.id,
                        securityId: history.ids[stock],
                        rating,
                        targetPrice,
                        note: this.random.chance(0.4) ? this.random.pick(ITEM_NOTES) : null,
                        positionIndex: position,
                    });
                }
            }
        }
        return { lists, items };
    }
    
    private assignListCounts(config: SampleConfig, userCount: number): number[] {
        const counts: number[] = [];
        let total = 0;
        for (let i = 0; i < userCount; i++) {
            const count = this.random.chance(0.6) ? 2 : 1;
            counts.push(count);
            total = total + count;
        }

        const userPicker = new PopularityPicker(userCount, 0.8);

        while (total < config.size.lists) {
            const userIndex = userPicker.pick(this.random);
            if (counts[userIndex] < config.size.maxListsPerUser) {
                counts[userIndex] = counts[userIndex] + 1;
                total = total + 1;
            }
        }
        return counts;
    }

    private pickDistinctStocks(count: number): number[] {
        const chosen = new Set<number>();
        for (let attempt = 0; attempt < count * 50 && chosen.size < count; attempt++) {
            chosen.add(this.stockPicker.pick(this.random));
        }
        return Array.from(chosen);
    }

    private makeComments(config: SampleConfig, history: HistoricalCloses, users: SampleUser[], publishedLists: ListRow[]): CommentRow[] {
        const authorPicker = new PopularityPicker(users.length, 0.7);
        const listPicker = new PopularityPicker(publishedLists.length, 0.7);
        const comments: CommentRow[] = [];

        for (let i = 0; i < config.size.comments; i++) {
            const author = users[authorPicker.pick(this.random)];
            const onStock = this.random.chance(0.55);

            if (onStock) {
                const stock = this.stockPicker.pick(this.random);
                const daysAgo = 365 * Math.pow(this.random.next(), 2);
                comments.push({
                    id: this.random.uuid(),
                    authorId: author.id,
                    securityId: history.ids[stock],
                    listId: null,
                    content: this.random.pick(STOCK_COMMENTS).replace('{symbol}', history.symbols[stock]),
                    edited: this.random.chance(0.05),
                    createdAt: this.now - daysAgo * DAY_MS,
                });
            }
            else {
                const list = publishedLists[listPicker.pick(this.random)];
                const publishedAt = list.publishedAt!;
                comments.push({
                    id: this.random.uuid(),
                    authorId: author.id,
                    securityId: null,
                    listId: list.id,
                    content: this.random.pick(LIST_COMMENTS),
                    edited: this.random.chance(0.05),
                    createdAt: publishedAt + this.random.next() * (this.now - publishedAt),
                });
            }
        }
        return comments;
    }

    private makeReplies(config: SampleConfig, users: SampleUser[], comments: CommentRow[]): ReplyRow[] {
        const authorPicker = new PopularityPicker(users.length, 0.7);
        const commentPicker = new PopularityPicker(comments.length, 0.8);
        const replies: ReplyRow[] = [];

        for (let i = 0; i < config.size.replies; i++) {
            const comment = comments[commentPicker.pick(this.random)];
            replies.push({
                id: this.random.uuid(),
                commentId: comment.id,
                authorId: users[authorPicker.pick(this.random)].id,
                content: this.random.pick(REPLIES),
                edited: this.random.chance(0.03),
                createdAt: comment.createdAt + this.random.next() * (this.now - comment.createdAt),
            });
        }
        return replies;
    }

    private collectUniquePairs(target: number, makeCandidate: () => Pair | null): Pair[] {
        const pairs: Pair[] = [];
        const seen = new Set<string>();
        const maxAttempts = target * 20;

        for (let attempt = 0; attempt < maxAttempts && pairs.length < target; attempt++) {
            const candidate = makeCandidate();
            if (candidate === null) {
                continue;
            }
            
            const key = `${candidate[0]}|${candidate[1]}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            pairs.push(candidate);
        }
        return pairs;
    }
}