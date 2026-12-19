ALTER TABLE user ADD COLUMN pronouns TEXT NOT NULL DEFAULT '';
ALTER TABLE user ADD COLUMN bio TEXT NOT NULL DEFAULT '';
CREATE TABLE site_info (
 id INTEGER PRIMARY KEY CHECK(id=1),
 about TEXT NOT NULL,
 contact TEXT NOT NULL
);
CREATE TABLE character_activity (
 owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 hero TEXT NOT NULL,
 kind INTEGER NOT NULL,
 opened INTEGER NOT NULL DEFAULT 0,
 favorite INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(owner,hero,kind)
);
CREATE TRIGGER forget_builder AFTER DELETE ON builder_sheet BEGIN
 DELETE FROM character_activity WHERE owner=OLD.user_id AND hero=OLD.id AND kind=1;
END;
CREATE TRIGGER forget_legacy AFTER DELETE ON character BEGIN
 DELETE FROM character_activity WHERE owner=OLD.user_id AND hero=OLD.id AND kind=0;
END;
