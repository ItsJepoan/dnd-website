CREATE TABLE campaign_dmpc (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
  sheet TEXT NOT NULL,
  builder INTEGER NOT NULL CHECK(builder IN (0,1)),
  visible INTEGER NOT NULL DEFAULT 0 CHECK(visible IN (0,1)),
  UNIQUE(campaign_id,builder,sheet)
);

CREATE INDEX dmpc_sheet ON campaign_dmpc(builder,sheet);

CREATE TRIGGER release_dmpc_builder AFTER DELETE ON builder_sheet BEGIN
  DELETE FROM campaign_dmpc WHERE builder=1 AND sheet=OLD.id
    AND campaign_id IN (SELECT id FROM campaign WHERE dm=OLD.user_id);
END;

CREATE TRIGGER release_dmpc_legacy AFTER DELETE ON character BEGIN
  DELETE FROM campaign_dmpc WHERE builder=0 AND sheet=OLD.id
    AND campaign_id IN (SELECT id FROM campaign WHERE dm=OLD.user_id);
END;
