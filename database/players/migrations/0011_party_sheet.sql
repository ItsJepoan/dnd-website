ALTER TABLE party_member ADD COLUMN share_sheet INTEGER NOT NULL DEFAULT 0 CHECK(share_sheet IN (0,1));

DROP TRIGGER reset_character_visibility;
CREATE TRIGGER reset_character_visibility AFTER UPDATE OF sheet,builder ON party_member
WHEN OLD.sheet IS NOT NEW.sheet OR OLD.builder IS NOT NEW.builder
BEGIN
  UPDATE party_member SET visible=0,share_sheet=0 WHERE campaign_id=NEW.campaign_id AND player=NEW.player;
END;
