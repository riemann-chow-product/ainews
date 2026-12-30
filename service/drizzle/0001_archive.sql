CREATE TABLE news_archive (
    id TEXT PRIMARY KEY,
    day TEXT NOT NULL,
    published INTEGER NOT NULL,
    score INTEGER NOT NULL,
    source TEXT NOT NULL,
    payload TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX news_archive_day ON news_archive(day, score DESC, published DESC);
