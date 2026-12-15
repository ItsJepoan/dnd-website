ALTER TABLE `user` ADD `must_change_password` integer DEFAULT false NOT NULL;
--> statement-breakpoint
-- New credentials and password resets require a private replacement.
CREATE TRIGGER require_initial_password AFTER INSERT ON account
WHEN NEW.provider_id = 'credential'
BEGIN
  UPDATE user SET must_change_password = 1 WHERE id = NEW.user_id;
END;
--> statement-breakpoint
CREATE TRIGGER require_replacement_password AFTER UPDATE OF password ON account
WHEN NEW.provider_id = 'credential' AND OLD.password IS NOT NEW.password
BEGIN
  UPDATE user SET must_change_password = 1 WHERE id = NEW.user_id;
END;
