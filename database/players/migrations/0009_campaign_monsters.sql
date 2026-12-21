CREATE TABLE campaign_monster (
  campaign_id TEXT NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
  monster_id TEXT NOT NULL,
  PRIMARY KEY (campaign_id, monster_id)
);
