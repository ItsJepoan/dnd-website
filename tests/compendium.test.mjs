import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { template, resolveCharacter } from "../shared/compendium.ts";
import { catalog, characterInput, creationStatements, readCharacter } from "../worker/characters.ts";

function local(t, name) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const path = new URL("../database/" + name + "/migrations/", import.meta.url);
  for (const file of readdirSync(path).filter(f => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(new URL(file, path), "utf8"));
  }
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  return {
    db,
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          return { first: () => stmt.get(...args), all: () => stmt.all(...args) };
        },
        all: () => stmt.all(),
      };
    },
    batch: statements => statements.map(stmt => ({results: stmt.all()})),
  };
}

test("2024 progression and source effects reproduce the level 4 Champion", async t => {
  const c = await catalog(local(t, "content"));
  assert.deepEqual(c.levels.map(l => l.level), Array.from({length:20},(_,i)=>i+1));
  assert.equal(c.levels[19].data.attacks,4);
  const s = resolveCharacter(c,template);
  assert.deepEqual(s.stats.map(a=>a.score),[16,13,16,8,12,10]);
  assert.deepEqual([s.hp,s.ac,s.initiative,s.advantage,s.critical,s.gold],[44,17,3,true,19,18]);
  assert.deepEqual(s.skills.filter(x=>x.proficient).map(x=>x.name),
    ["Athletics","Intimidation","Perception","Survival"]);
  assert.equal(s.granted.filter(e=>e.id==="2024:savage-attacker").length,1);
  assert(!s.granted.some(e=>e.id==="2024:survivor"));
  c.entries["2024:dwarven-toughness"].data.hpPerLevel=2;
  assert.equal(resolveCharacter(c,template).hp,48);
});

test("invalid ability allocations, duplicate training and injected fields fail", async t => {
  const c = await catalog(local(t,"content"));
  for(const patch of [{increases:[0,0,1,2,0,0]}, {scores:[20,20,20,20,20,20]},
    {skills:["2024:athletics","2024:survival"]},{style:"2024:alert"},
    {masteries:Array(4).fill("2024:mastery-spear")}]){
    assert.throws(()=>resolveCharacter(c,{...template,...patch}));
  }
  assert(!characterInput.safeParse({...template,name:"QA",userId:"another"}).success);
});

test("save and reload preserve ownership, choices and spent inventory",async t=>{
  const c=await catalog(local(t,"content"));
  const p=local(t,"players");
  p.db.exec("INSERT INTO user(id,name,email) VALUES ('owner','Test','test@example.test')");
  const b=characterInput.parse({...template,name:"Test",style:"2024:archery",classKit:"2024:fighter-b",tool:"2024:dragonchess-set"});
  const s=resolveCharacter(c,b);
  p.batch(creationStatements(p,"owner","hero",b,s));
  assert.equal(await readCharacter(p,"other","hero",c),null);
  p.db.exec("UPDATE character_wallet SET amount=1; UPDATE character_health SET current_hp=9");
  const {sheet}=await readCharacter(p,"owner","hero",c);
  assert.deepEqual([sheet.gold,sheet.currentHp,sheet.hp,sheet.ac],[1,9,44,13]);
  assert(sheet.gear.some(i=>i.item_id===b.tool));
  assert.equal(sheet.gear.find(i=>i.item_id==="2024:arrow").quantity,40);
  assert.equal(p.db.prepare("SELECT count(*) n FROM character_feature").get().n,2);
  const remove=p.db.prepare(deleteQueries.characters);
  assert.equal(remove.run("other","hero").changes,0);
  assert.equal(remove.run("owner","hero").changes,1);
  assert.equal(p.db.prepare("SELECT count(*) n FROM character_feature").get().n,0);
  assert.deepEqual(p.db.prepare("PRAGMA foreign_key_check").all(),[]);
});

import {deleteQueries,cardQuery,builderInput,readSheet,sheetStatements} from "../worker/builder.ts";

test("Builder sheets preserve large images, isolate owners and replace all previous parts",async t=>{
  const {db}=local(t,"players");
  db.exec("INSERT INTO user(id,name,email) VALUES ('owner','Test','test@example.test')");
  const store={prepare(sql){
    const statement=db.prepare(sql);
    return {bind(...args){
      const params=args.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v);
      return {run:()=>statement.run(...params),all:()=>({results:statement.all(...params)})};
    }};
  }};
  const sheet=builderInput.parse({name:"Rúna",image:"data:image/jpeg;base64,"+"a".repeat(1024000),classId:"bard",
    rules:{edition:"mixed",noUA:true},training:{level:6,picks:{}},health:{classId:"bard",method:"Rolled",rolls:{2:6}}});
  for(const image of [sheet.image,""]){
    const value={...sheet,image,origin:{id:"elf",lineage:"High Elf",picks:{}},extra:[{id:"fighter",training:{level:2,picks:{}},at:[7,8]}]};
    for(const stmt of sheetStatements(store,"owner","id",value))stmt.run();
    const [card]=db.prepare(cardQuery).all({"?1":"owner"});
    assert.equal(card.image,image);
    assert.equal(card.level,8);
    assert.equal(card.lineage,"High Elf");
    assert.deepEqual(JSON.parse(card.classes),[{id:"bard",level:6},{id:"fighter",level:2}]);
    assert.deepEqual(db.prepare(cardQuery).all({"?1":"other"}),[]);
    assert.deepEqual(await readSheet(store,"owner","id"),value);
    assert.equal(await readSheet(store,"other","id"),null);
  }
  const remove=db.prepare(deleteQueries.builds);
  assert.equal(remove.run("other","id").changes,0);
  assert.equal(db.prepare("SELECT count(*) n FROM builder_part").get().n,1);
  assert.equal(remove.run("owner","id").changes,1);
  assert.equal(await readSheet(store,"owner","id"),null);
});
