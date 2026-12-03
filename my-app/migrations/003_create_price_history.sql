CREATE TABLE daily_prices (
    security_id uuid    NOT NULL REFERENCES securities(id),
    date        date    NOT NULL,
    open_price  numeric NOT NULL CHECK (open_price > 0),
    high_price  numeric NOT NULL CHECK (high_price > 0),
    low_price   numeric NOT NULL CHECK (low_price > 0),
    close_price numeric NOT NULL CHECK (close_price >= 0),
    volume      bigint  NOT NULL CHECK (volume >= 0),

    PRIMARY KEY (security_id, date)
);

CREATE INDEX daily_prices_date_idx ON daily_prices (date);

CREATE TABLE imported_dates (
    date        date        PRIMARY KEY,
    row_count   integer     NOT NULL CHECK (row_count >= 0),
    finished_at timestamptz NOT NULL DEFAULT now()
);