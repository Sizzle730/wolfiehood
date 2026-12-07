CREATE TABLE positions (
    user_id     uuid    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    security_id uuid    NOT NULL REFERENCES securities(id),
    shares      integer NOT NULL CHECK (shares > 0),
    avg_cost    numeric NOT NULL CHECK (avg_cost > 0),
    PRIMARY KEY (user_id, security_id)
);

CREATE TABLE trades (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    security_id uuid        NOT NULL REFERENCES securities(id),
    side        text        NOT NULL CHECK (side IN ('BUY', 'SELL')),
    shares      integer     NOT NULL CHECK (shares > 0),
    price       numeric     NOT NULL CHECK (price > 0),
    traded_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX trades_user_history_idx ON trades (user_id, traded_at DESC, id DESC);