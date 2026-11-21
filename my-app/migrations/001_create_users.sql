CREATE TABLE users(
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    email           TEXT        NOT NULL UNIQUE,
    username        TEXT        NOT NULL,
    password_hash   TEXT        NOT NULL,
    avatar          BYTEA,
    avatar_type     TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    cash            NUMERIC     NOT NULL DEFAULT 100000 CHECK (cash >= 0),
    share_portfolio BOOLEAN     NOT NULL DEFAULT TRUE
);
