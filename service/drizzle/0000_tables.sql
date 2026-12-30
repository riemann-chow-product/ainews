CREATE TABLE feed_cache (
    source TEXT PRIMARY KEY,
    checked INTEGER NOT NULL,
    next_try INTEGER NOT NULL,
    etag TEXT,
    payload TEXT NOT NULL,
    problem TEXT
);
--> statement-breakpoint
CREATE TABLE reader_items (
    reader TEXT NOT NULL,
    category TEXT NOT NULL,
    item TEXT NOT NULL,
    changed INTEGER NOT NULL,
    value TEXT,
    PRIMARY KEY (reader, category, item)
);
--> statement-breakpoint
CREATE TABLE feedback (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    message TEXT NOT NULL,
    contact TEXT NOT NULL,
    created INTEGER NOT NULL,
    reader TEXT
);
--> statement-breakpoint
CREATE TABLE request_limits (
    bucket TEXT PRIMARY KEY,
    n INTEGER NOT NULL,
    expires INTEGER NOT NULL
);
