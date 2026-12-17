CREATE TABLE builder_sheet (
 user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 id TEXT NOT NULL,
 name TEXT NOT NULL,
 level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 20),
 created_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,id)
);
CREATE TABLE builder_part (
 user_id TEXT NOT NULL,
 id TEXT NOT NULL,
 part INTEGER NOT NULL,
 payload BLOB NOT NULL,
 PRIMARY KEY(user_id,id,part),
 FOREIGN KEY(user_id,id) REFERENCES builder_sheet(user_id,id) ON DELETE CASCADE
);
