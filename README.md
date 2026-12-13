# Wolfiehood

Wolfiehood is a stock-trading sim app built with Next.js and PostgreSQL. The full app lives in the `my-app/` directory.

## Setup

Install Node.js 20.9 or later, npm, and PostgreSQL. Make sure to start the local PostgreSQL server before running the app, tests, or scripts.

Install the app dependencies from the application root:
```bash
cd my-app
npm ci
```

**Important:** Run all remaining commands in setup from the `my_app/` directory.

Create two PostgreSQL databases, one will be used for testing and the other for development. Provided are the necessary PostgreSQL commands to get started, which can be ran from pgAdmin4 or the `psql` command line. (Note: The password prompt must be replaced with the password you would like to use.)
```sql
CREATE ROLE wolfiehood LOGIN;
\password wolfiehood
CREATE DATABASE wolfiehood OWNER wolfiehood;
CREATE DATABASE wolfiehood_test OWNER wolfiehood;
```
> [!NOTE]
> If using `psql`, open the PostgresSQL CLI using `sudo -u postgres psql`.

Next, create `my_app/.env` with your own filled in values based on the secret keys you have and the PostgreSQL address your local machine is using. Generate a local SESSION_SECRET with `openssl rand -hex 32`. (Make sure to URL-encode any special characters in the database password.)

```dotenv
DATABASE_URL=postgresql://wolfiehood:replace-me@127.0.0.1:5432/wolfiehood
TEST_DATABASE_URL=postgresql://wolfiehood:replace-me@127.0.0.1:5432/wolfiehood_test
SESSION_SECRET=replace-with-generated-secret
MASSIVE_API_KEY=replace-with-your-key
```

Entries:
- `DATABASE_URL` connects the app, migrations, and market import scripts to the dev DB
- `TEST_DATABASE_URL` connects Playwright to the seperate DB
- `SESSION_SECRET` signs application sessions
- `MASSIVE_API_KEY` is required for the price importer.

## Migrate and Run

```bash
npm run migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000) to view the webpage. Close the server and run `npm run migrate` again if new migrations are added.

To build and start the production server locally, run the following commands:
```bash
npm run build
npm run start
```
> [!NOTE]
> Note: Stop the dev server first if it is using port 3000.

## Import Market Data

Run migrations first so the data has a place to be inserted, then run the following commands from top to bottom:


```bash
npm run import:universe
npm run import:price -- START_DATE END_DATE
npm run import:fundamentals
```
> [!NOTE]
> `START_DATE` and `END_DATE` must be in the format YYYY-MM-DD

- `import:universe` loads the Nasdaq Trader symbol directories and S&P 500 constituents, and then marks Dow 30 membership.
- `import:prices` taken an inclusive start and end date. For the initial report, a year of history will take about 76 minutes to load in due to rate limits. Make sure to choose an end date of a completed trading day. Completed dates that have been loaded already are skipped.
- `import:fundamentals` loads annual financial figure from SEC EDGAR using the user agent config in the script.

## Sample Data

To generate sample data, after importing market data, run:

```bash
npm run sample:generate
```

To reset the data:
```bash
npm run sample:reset
```

Both accept optional flags (pass them after `--`, e.g. `npm run sample:generate -- --size=small --seed=42`):
- `--seed=N` makes the generated data repeatable (integer)
- `--size=full|small` controls how much data is generated (default `full`, use `small` for testing)
- `--reference-date=YYYY-MM-DD` sets the date the sample activity is generated relative to



## Test and Check

```bash
npx playwright install chromium
npm run test:e2e
npm run test:e2e -- some_file.spec.ts
npx next typegen
npx tsc --noEmit
npm run lint
```
> [!NOTE]
> Install Chromium once for Playwright. To use an existing Chromium installation, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its executable path.
> Make sure to keep port 3100 free for the Playwright dev server. 
> The tests can be ran without importing market data or generating sample users in the test database.

## Project References
- [Design document](docs/FinalProjectDesignDoc.pdf)
- [OpenAPI contract](docs/openapi.yaml)

Wolfiehood was our final project for CSE 316
