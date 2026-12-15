-- Atomic protection even if two administrators change each other concurrently.
CREATE TRIGGER keep_active_admin BEFORE UPDATE OF role, banned ON user
WHEN OLD.role = 'admin' AND NOT coalesce(OLD.banned, 0)
  AND (NEW.role IS NOT 'admin' OR NEW.banned = 1)
  AND NOT EXISTS (SELECT 1 FROM user WHERE id <> OLD.id AND role = 'admin' AND NOT coalesce(banned, 0))
BEGIN
  SELECT RAISE(ABORT, 'An active administrator is required');
END;
--> statement-breakpoint
CREATE TRIGGER keep_admin_on_delete BEFORE DELETE ON user
WHEN OLD.role = 'admin' AND NOT coalesce(OLD.banned, 0)
  AND NOT EXISTS (SELECT 1 FROM user WHERE id <> OLD.id AND role = 'admin' AND NOT coalesce(banned, 0))
BEGIN
  SELECT RAISE(ABORT, 'An active administrator is required');
END;
--> statement-breakpoint
CREATE TRIGGER end_sessions_on_access_change AFTER UPDATE OF role, banned, email ON user
WHEN OLD.role IS NOT NEW.role OR NEW.banned = 1 OR OLD.email IS NOT NEW.email
BEGIN
  DELETE FROM session WHERE user_id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER end_sessions_on_password_change AFTER UPDATE OF password ON account
WHEN NEW.provider_id = 'credential' AND OLD.password IS NOT NEW.password
BEGIN
  DELETE FROM session WHERE user_id = NEW.user_id;
END;
