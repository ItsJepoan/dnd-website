import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const dir = new URL("../database/players/migrations/", import.meta.url);
  for (const file of readdirSync(dir).filter(f => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(new URL(file, dir), "utf8"));
  }
  db.exec(`INSERT INTO user(id,name,email) VALUES ('owner','Player','player@example.test');
    INSERT INTO character(id,user_id,name,species_id,background_id,class_id,score_method)
      VALUES ('a','owner','A','s','b','c','point_buy');
    INSERT INTO character(id,user_id) VALUES ('b','owner');`);
  return db;
}

test("completion requires six scores and preserves the original rolls", t => {
  const db = fixture(t);
  const complete = "UPDATE character SET creation_status='completed' WHERE id='a'";
  assert.throws(() => db.exec(complete), /Six ability/);
  for (const ability of ["str","dex","con","int","wis","cha"]) {
    db.prepare("INSERT INTO character_ability(character_id,ability,base_score) VALUES ('a',?,12)").run(ability);
  }
  db.exec(complete);
  assert.throws(() => db.exec("UPDATE character_ability SET base_score=18"), /locked/);
  assert.throws(() => db.exec("DELETE FROM character_ability"), /locked/);
  assert.throws(() => db.exec("UPDATE character SET creation_status='draft' WHERE id='a'"), /locked/);
  assert.throws(() => db.exec("DELETE FROM user"), /FOREIGN KEY/);
  db.exec("DELETE FROM character WHERE id='a'");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM character_ability").get().n, 0);
});

test("health, balances and portrait selection stay consistent", t => {
  const db = fixture(t);
  db.exec(`INSERT INTO character_health(character_id,current_hp,maximum_hp) VALUES ('a',6,10);
    INSERT INTO character_image(id,character_id,storage_key,file_type,is_portrait)
    VALUES ('1','a','first','image/png',1),('2','a','second','image/png',0)`);
  assert.throws(() => db.exec("UPDATE character_image SET is_portrait=1"), /UNIQUE/);
  assert.throws(() => db.exec("UPDATE character_health SET current_hp=11"), /CHECK/);
  assert.throws(() => db.exec("INSERT INTO character_wallet VALUES ('a','gp',-1)"), /CHECK/);
});

test("a character cannot concentrate on another character's spell", t => {
  const db = fixture(t);
  db.exec(`INSERT INTO character_casting_source VALUES ('x','a','class','wis','prepared');
    INSERT INTO character_spell(casting_source_id,spell_id) VALUES ('x','spell');
    INSERT INTO character_concentration(character_id,casting_source_id,spell_id) VALUES ('a','x','spell')`);
  assert.throws(() => db.exec("UPDATE character_concentration SET character_id='b'"), /FOREIGN KEY/);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
