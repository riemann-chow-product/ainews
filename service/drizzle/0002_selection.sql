CREATE TABLE selected_editions (
    revision TEXT NOT NULL,
    part INTEGER NOT NULL,
    content TEXT NOT NULL,
    created INTEGER NOT NULL,
    PRIMARY KEY (revision,part)
);
--> statement-breakpoint
CREATE INDEX selected_editions_created ON selected_editions(created);
