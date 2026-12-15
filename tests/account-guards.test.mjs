import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

function fixture() {
  const db = new DatabaseSync(":memory:");
  for (const migration of ["0000_initial_auth", "0001_account_guards", "0002_temporary_passwords"]) {
    const url = new URL("../database/players/migrations/" + migration + ".sql", import.meta.url);
    db.exec(readFileSync(url, "utf8"));
  }
  db.exec(`
    INSERT INTO user(id, name, email, role, banned) VALUES
      ('a','Alice','a@example.test','admin',0),
      ('b','Bob','b@example.test','admin',1);
  `);
  return db;
}

test("initial credentials and resets require replacement, including after a prior change", () => {
  const db = fixture();
  const required = () => db.prepare("SELECT must_change_password AS flag FROM user WHERE id='b'").get().flag;
  assert.equal(required(), 0);
  db.exec("INSERT INTO account(id, account_id, provider_id, user_id, updated_at, password) VALUES ('c','b','credential','b',0,'initial')");
  assert.equal(required(), 1);
  db.exec("UPDATE user SET must_change_password=0 WHERE id='b'");
  db.exec("UPDATE account SET password='reset' WHERE user_id='b'");
  assert.equal(required(), 1);
  db.close();
});

test("a disabled administrator cannot replace the last active administrator", () => {
  const db = fixture();
  for (const sql of ["DELETE FROM user", "UPDATE user SET banned=1", "UPDATE user SET role='user'"]) {
    assert.throws(() => db.exec(sql + " WHERE id='a'"), /active administrator/);
  }
  db.exec("UPDATE user SET banned=0 WHERE id='b'; UPDATE user SET role='user' WHERE id='a'");
  assert.throws(() => db.exec("DELETE FROM user WHERE id='b'"), /active administrator/);
  db.close();
});

test("changes to credentials or access invalidate the affected sessions", () => {
  const db = fixture();
  db.exec(`
    UPDATE user SET banned=0 WHERE id='b';
    INSERT INTO account(id, account_id, provider_id, user_id, updated_at, password)
    VALUES ('c','b','credential','b',0,'old');
    INSERT INTO session(id, user_id, expires_at, token, updated_at) VALUES ('1','a',100,'a',0);
  `);
  for (const change of ["user SET role='user' WHERE id='b'", "user SET email='new@example.test' WHERE id='b'",
    "account SET password='new' WHERE user_id='b'", "user SET banned=1 WHERE id='b'"]) {
    db.exec("INSERT INTO session(id,user_id,expires_at,token,updated_at) VALUES ('2','b',100,'b',0)");
    db.exec("UPDATE " + change);
    assert.deepEqual(db.prepare("SELECT user_id FROM session").all().map(row => row.user_id), ["a"]);
  }
  db.close();
});
