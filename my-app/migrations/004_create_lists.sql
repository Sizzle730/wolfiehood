CREATE TABLE lists (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title           text NOT NULL DEFAULT 'Draft',
    description     text,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    published_at    timestamptz
);

CREATE TABLE list_items (
    list_id         uuid NOT NULL REFERENCES lists (id) ON DELETE CASCADE,
    security_id     uuid NOT NULL REFERENCES securities (id),
    rating          smallint NOT NULL CHECK (rating BETWEEN -2 AND 2),
    target_price    numeric CHECK (target_price > 0),
    note            text,
    position_index  integer NOT NULL CHECK (position_index >= 0),

    PRIMARY KEY( list_id, security_id)
);

CREATE TABLE list_likes (
    list_id         uuid NOT NULL REFERENCES lists (id) ON DELETE CASCADE,
    user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,

    PRIMARY KEY (list_id, user_id)
);

CREATE TABLE comments (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    security_id     uuid REFERENCES securities (id),
    list_id         uuid REFERENCES lists (id) ON DELETE CASCADE,
    content         text NOT NULL CHECK (length(trim(content)) BETWEEN 1 AND 1000),
    edited          boolean NOT NULL DEFAULT false,
    created_at      timestamptz NOT NULL DEFAULT now()

    CHECK ((security_id IS NULL) <> (list_id IS NULL))
);

CREATE TABLE replies (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    comment_id      uuid NOT NULL REFERENCES comments (id) ON DELETE CASCADE,
    author_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    content         text NOT NULL CHECK (length(trim(content)) BETWEEN 1 AND 1000),
    edited          boolean NOT NULL DEFAULT false,
    created_at      timestamptz NOT NULL DEFAULT now()
);