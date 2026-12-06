CREATE TABLE comment_likes (
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    comment_id  uuid NOT NULL REFERENCES comments (id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, comment_id)
);

CREATE TABLE reply_likes (
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    reply_id    uuid NOT NULL REFERENCES replies (id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, reply_id)
);