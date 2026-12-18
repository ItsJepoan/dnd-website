CREATE TABLE dm_perk (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE
);

CREATE TABLE friendship (
  sender TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  accepted INTEGER NOT NULL DEFAULT 0 CHECK(accepted IN (0,1)),
  CHECK(sender<>recipient),
  PRIMARY KEY(sender,recipient)
);
CREATE UNIQUE INDEX one_friendship ON friendship(min(sender,recipient),max(sender,recipient));
CREATE INDEX friend_inbox ON friendship(recipient,accepted);

CREATE TABLE campaign (
  id TEXT PRIMARY KEY,
  dm TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX campaign_owner ON campaign(dm);

CREATE TABLE party_member (
  campaign_id TEXT NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
  player TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  joined INTEGER NOT NULL DEFAULT 0 CHECK(joined IN (0,1)),
  sheet TEXT,
  builder INTEGER CHECK(builder IN (0,1)),
  PRIMARY KEY(campaign_id,player)
);
CREATE INDEX party_inbox ON party_member(player,joined);

ALTER TABLE builder_sheet ADD COLUMN dead INTEGER NOT NULL DEFAULT 0;
UPDATE builder_sheet AS b SET dead=coalesce((
  SELECT json_extract(group_concat(CAST(payload AS TEXT),''),'$.play.fails')=3 FROM
  (SELECT payload FROM builder_part WHERE user_id=b.user_id AND id=b.id ORDER BY part)
),0);

-- Keep a player's seat when they delete the assigned character.
CREATE TRIGGER release_builder AFTER DELETE ON builder_sheet BEGIN
  UPDATE party_member SET sheet=NULL,builder=NULL WHERE player=OLD.user_id AND sheet=OLD.id AND builder=1;
END;
CREATE TRIGGER release_legacy AFTER DELETE ON character BEGIN
  UPDATE party_member SET sheet=NULL,builder=NULL WHERE player=OLD.user_id AND sheet=OLD.id AND builder=0;
END;
