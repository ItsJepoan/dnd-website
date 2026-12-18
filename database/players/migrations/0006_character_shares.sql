ALTER TABLE builder_sheet ADD COLUMN unfinished INTEGER NOT NULL DEFAULT 0;
CREATE TABLE character_share (
 id TEXT PRIMARY KEY NOT NULL,
 sender TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 recipient TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 unfinished INTEGER NOT NULL,
 legacy INTEGER NOT NULL,
 created INTEGER NOT NULL,
 CHECK(sender<>recipient)
);
CREATE INDEX share_inbox ON character_share(recipient,created);
CREATE TABLE character_share_part (
 share_id TEXT NOT NULL REFERENCES character_share(id) ON DELETE CASCADE,
 part INTEGER NOT NULL,
 payload BLOB NOT NULL,
 PRIMARY KEY(share_id,part)
);
-- Guard the acceptance batch against concurrent acceptance or decline.
CREATE TABLE character_share_claim (
 share_id TEXT PRIMARY KEY NOT NULL REFERENCES character_share(id) ON DELETE CASCADE
);
