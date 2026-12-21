import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test, after } from "node:test";

const db = new DatabaseSync(":memory:");
after(() => db.close());
const folder = new URL("../database/content/migrations/", import.meta.url);
for (const file of readdirSync(folder).filter(f => f.endsWith(".sql")).sort()) {
  db.exec(readFileSync(new URL(file, folder), "utf8"));
}

test("all reference entries have readable text and a source", () => {
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  const rows = db.prepare(
    "SELECT a.*, s.title, s.url FROM article a LEFT JOIN reference_source s ON a.source=s.code"
  ).all();
  for (const row of rows) {
    assert.ok(row.title && row.summary.trim() && row.name.trim(), row.id);
    if (row.url.startsWith("document:")) {
      assert.match(row.url, /^document:(races|classes|Subclasses|subclasses2024|species2024|Backgrounds2014|Backgrounds2024)\.docx$/);
      assert.ok(JSON.parse(row.detail).document);
    } else assert.match(row.url, /^https:\/\//);
    assert.doesNotMatch(row.summary + row.detail, /undefined|\[object Object\]|\{@/, row.id);
    assert.ok(Array.isArray(JSON.parse(row.detail).blocks), row.id);
  }
});

test("spell cards preserve saved IDs and separate the two editions",()=>{
  const spells=db.prepare("SELECT id,edition,detail FROM article WHERE section='Spells'").all();
  const byId=new Map(spells.map(s=>[s.id,JSON.parse(s.detail)]));
  for(const [year,count] of [[2014,487],[2024,456]]){
    const cards=spells.filter(s=>s.edition===year&&byId.get(s.id).spellCard);
    assert.equal(cards.length,count);
    for(const {id} of cards){
      const card=byId.get(id);
      assert.equal(card.spellUrl,undefined,id);
      for(const field of ["School","Duration","Range","Components","Casting","Classes"])assert.ok(card.facts[field],id);
      assert.ok(card.blocks.some(([,body])=>body.trim()),id);
    }
  }
  assert.equal(byId.get("2014-Spells-acid-splash-phb").facts.School,"Conjuration");
  assert.equal(byId.get("2024-Spells-acid-splash-xphb").facts.School,"Evocation");
  assert.ok(Object.keys(byId.get("2024-Spells-confusion-xphb").tables).length);
});

test("feat imports retain edition IDs, prerequisites and playtest sources",()=>{
  const feats=db.prepare("SELECT id,edition,name,source,topic,detail FROM article WHERE section='Feats'").all();
  const imported=feats.filter(f=>f.source!=="DMG"&&JSON.parse(f.detail).featCard);
  assert.equal(imported.filter(f=>f.edition===2014).length,99);
  assert.equal(imported.filter(f=>f.edition===2024).length,159);
  assert.equal(imported.filter(f=>f.source==="UA24").length,8);
  assert.equal(imported.filter(f=>f.name==="Dwarven Fortitude").length,1);
  assert.equal(imported.filter(f=>f.name==="Spell Resistant").length,1);
  const facts=id=>JSON.parse(feats.find(f=>f.id===id).detail).facts;
  assert.equal(facts("2014-Feats-actor-phb").Prerequisite,undefined);
  assert.match(facts("2024-Feats-actor-xphb").Prerequisite,/Charisma 13/);
  assert.equal(facts("2024-Feats-boon-of-the-bandit-king-ua")["Prerequisite tags"],"Level 19+");
  assert.equal(db.prepare("SELECT count(*) n FROM article WHERE lower(detail) LIKE '%aidedd.org%'").get().n,0);
});

test("handbook sections remain populated independently", () => {
  const count = db.prepare(
    "SELECT count(*) AS n FROM article WHERE edition=? AND source=? AND section=?"
  );
  for (const [section, legacy, revised] of [
    ["Classes", 12, 12], ["Subclasses", 40, 48], ["Species", 19, 10],
    ["Backgrounds", 20, 16], ["Spells", 361, 391], ["Feats", 42, 77],
  ]) {
    assert.ok(count.get(2014, "PHB", section).n >= legacy, section);
    assert.ok(count.get(2024, "XPHB", section).n >= revised, section);
  }
});

test("Champion progression and Alert benefits depend on edition", () => {
  const find = db.prepare("SELECT * FROM article WHERE source=? AND name=?");
  assert.match(find.get("PHB", "Champion").detail, /Level 7 · Remarkable Athlete/);
  assert.match(find.get("XPHB", "Champion").detail, /Level 3 · Remarkable Athlete/);
  assert.match(find.get("PHB", "Alert").summary, /surprise/);
  assert.match(find.get("XPHB", "Alert").summary, /exchange initiative/);
});

test("every class has progression and each handbook subclass has explanations", () => {
  for (const {detail} of db.prepare("SELECT detail FROM article WHERE section='Classes'").all()) {
    const {titles, values} = JSON.parse(detail).progression;
    assert.equal(values.length, 20);
    assert.ok(values.every(row => row.length === titles.length));
  }
  for (const {detail, name} of db.prepare("SELECT detail,name FROM article WHERE section='Subclasses' AND source IN ('PHB','XPHB')").all()) {
    const features = JSON.parse(detail).blocks.filter(([h]) => /^Levels? /.test(h));
    const levels = features.flatMap(([h]) => h.split(" · ")[0].match(/\d+/g) ?? []);
    assert.ok(new Set(levels).size >= 3, name);
    assert.ok(features.every(([h,b]) => h.includes(" · ") && b.length > 25), name);
  }
});

test("species import preserves printings, trait tables and source credits", () => {
  const rows = db.prepare("SELECT * FROM article WHERE json_extract(detail, '$.document')='races.docx'").all();
  assert.equal(rows.length, 271);
  const from = code => rows.filter(row => row.source === code);
  assert.equal(from("VSSPP").length, 10);
  assert.equal(from("EBON").length, 37);
  assert.equal(from("UA").length, 20);
  assert.ok(from("UA").every(row => JSON.parse(row.detail).facts.Status === "Playtest"));
  assert.equal(rows.filter(row => row.name === "Spiritfarer Erina").length, 1);
  assert.equal(rows.filter(row => row.name === "Kalashtar").length, 2);
  assert.equal(rows.flatMap(row => Object.keys(JSON.parse(row.detail).tables ?? {})).length, 45);
  for (const row of rows) {
    const {blocks, tables} = JSON.parse(row.detail);
    assert.ok(blocks.length && blocks.every(([h,b]) => h.trim() && b.trim()), row.id);
    for (const [i,grid] of Object.entries(tables ?? {})) {
      assert.ok(blocks[i] && grid.length > 1, row.id);
    }
  }
});

test("classes.docx groups repeated upgrades and keeps each class progression intact", () => {
  const entries = db.prepare("SELECT name, detail FROM article WHERE edition=2014 AND section='Classes' AND json_extract(detail,'$.document')='classes.docx'").all();
  const classes = new Map(entries.map(r => [r.name, JSON.parse(r.detail)]));
  assert.equal(classes.size, 14);
  for (const [name, {upgrades, blocks, progression, tables}] of classes) {
    assert.ok(Object.values(tables).some(t => t[0][1] === "Source"), name);
    for (const [i,row] of progression.values.entries()) {
      assert.equal(Number(row[0]), i + 1);
      assert.equal(Number(row[1]), 2 + Math.floor(i / 4));
    }
    for (const u of upgrades) {
      assert.equal(blocks[u.index][0], "Levels " + u.levels.join(", ") + " · " + u.name);
      assert.ok(blocks[u.index][1].trim());
      assert.deepEqual(u.levels, [...new Set(u.levels)].sort((a,b) => a-b));
    }
  }
  const levels = (name,feature) => classes.get(name).upgrades.find(u => u.name === feature).levels;
  assert.deepEqual(levels("Fighter","Extra Attack"), [5,11,20]);
  assert.deepEqual(levels("Fighter","Ability Score Improvement"), [4,6,8,12,14,16,19]);
  assert.deepEqual(levels("Ranger","Deft Explorer (Optional)"), [1,6,10]);
  assert.deepEqual(levels("Blood Hunter","Blood Maledict"), [1,6,13,17]);
  assert.ok(classes.get("Warlock").choices.items.some(i => i.name === "Agonizing Blast"));
});

test("2014 Artificer infusions retain prerequisites, servant stats and item tiers", () => {
  const rows = db.prepare("SELECT id, detail FROM article WHERE json_type(detail,'$.infusions') IS NOT NULL").all();
  assert.deepEqual(rows.map(r => r.id), ["2014-Classes-artificer-tce"]);
  const {options} = JSON.parse(rows[0].detail).infusions;
  assert.equal(new Set(options.map(o => o.name)).size, 17);
  assert.equal(options.find(o => o.playtest).name, "Armor of Tools (UA)");
  assert.equal(options.find(o => o.name === "Helm of Awareness").level, 10);
  assert.equal(options.find(o => o.servant).servant.abilities[1].length, 6);
  assert.deepEqual(options.find(o => o.tables).tables.map(t => [t.level,t.items.length]), [[2,8],[6,8],[10,22],[14,13]]);
});

test("2014 option lists keep published and playtest variants distinct", () => {
  const rows = db.prepare("SELECT name,edition,detail FROM article WHERE edition=2014 AND json_type(detail,'$.choices') IS NOT NULL").all();
  assert.equal(rows.length, 3);
  const counts = new Map([["Battle Master",23],["Warlock",73],["Way of the Four Elements",17]]);
  for (const {name,edition,detail} of rows) {
    const {choices:{items},blocks} = JSON.parse(detail);
    assert.equal(edition,2014);
    assert.equal(items.length,counts.get(name));
    assert.equal(new Set(items.map(i=>i.name+"-"+i.source)).size,items.length);
    assert.ok(items.every(i=>i.text.length && i.level >= 2 && i.level <= 20));
    if (name==="Warlock") {
      assert.equal(items.filter(i=>i.ua).length,19);
      assert.equal(items.filter(i=>i.name==="Maddening Hex").length,2);
      assert.ok(!blocks.some(([h])=>h.includes("Eldritch Invocation: ")));
    }
    if (name==="Way of the Four Elements") assert.equal(items.find(i=>i.spell==="Fireball").ki,4);
  }
});

test("Subclasses.docx keeps published and UA entries attached to the right classes", () => {
  const rows = db.prepare("SELECT * FROM article WHERE edition=2014 AND section='Subclasses'").all();
  assert.equal(rows.length, 222);
  const parents = new Set(db.prepare("SELECT name FROM article WHERE section='Classes' AND edition=2014").all().map(row => row.name));
  for (const row of rows) {
    const {document, facts, blocks, tables, upgrades} = JSON.parse(row.detail);
    assert.equal(document, "Subclasses.docx");
    assert.ok(parents.has(row.topic), row.id);
    assert.equal(facts.Class, row.topic);
    if (row.source === "UA") assert.equal(facts.Status, "Playtest");
    assert.ok(blocks.length && blocks.every(([h,b]) => h.trim() && b.trim()), row.id);
    for (const [index,grid] of Object.entries(tables)) assert.ok(blocks[index] && grid.length > 1, row.id);
    for (const u of upgrades) assert.ok(blocks[u.index][0].endsWith(u.name));
  }
  assert.equal(rows.filter(r => r.topic === "Blood Hunter").length, 4);
  assert.deepEqual(rows.filter(r => r.name === "Armorer").map(r => r.source).sort(), ["TCE","UA"]);
  const revised = rows.filter(r => r.topic === "Ranger, Revised");
  assert.deepEqual(revised.map(r => r.name).sort(), ["Beast Conclave","Deep Stalker Conclave","Hunter Conclave","Monster Slayer Conclave"]);
  for (const r of revised) {
    assert.equal(r.source, "UA");
    assert.ok(JSON.parse(r.detail).blocks.some(([heading]) => heading.startsWith("Level 5 · ")));
  }
  const getClass = db.prepare("SELECT detail FROM article WHERE section='Classes' AND edition=2014 AND name=?");
  assert.match(JSON.parse(getClass.get("Ranger, Revised").detail).progression.values[4][2], /Conclave feature/);
  assert.match(JSON.parse(getClass.get("Ranger").detail).progression.values[4][2], /Extra Attack/);
});

test("2024 classes include core traits, merged progression and recurring features", () => {
  const rows = db.prepare("SELECT name,edition,detail FROM article WHERE json_extract(detail,'$.document')='classes2024.docx'").all();
  assert.equal(rows.length, 13);
  const classes = new Map(rows.map(row => [row.name,JSON.parse(row.detail)]));
  for (const row of rows) {
    assert.equal(row.edition, 2024);
    const {facts, progression, blocks, upgrades} = classes.get(row.name);
    assert.ok(facts["Primary Ability"] && facts["Skill choices"], row.name);
    assert.ok(blocks.some(([title,body]) => title === "Starting Equipment" && body.trim()));
    for (const [i,level] of progression.values.entries()) {
      assert.equal(Number(level[0]),i+1);
      assert.equal(Number(level[1]),2+Math.floor(i/4));
    }
    for (const u of upgrades) {
      assert.equal(blocks[u.index][0], "Levels "+u.levels.join(", ")+" · "+u.name);
    }
  }
  const levels = (name,feature) => classes.get(name).upgrades.find(u=>u.name===feature).levels;
  assert.deepEqual(levels("Fighter","Ability Score Improvement"), [4,6,8,12,14,16]);
  assert.deepEqual(levels("Fighter","Extra Attack"), [5,11,20]);
  assert.deepEqual(levels("Barbarian","Brutal Strike"), [9,13,17]);
  assert.deepEqual(levels("Warlock","Mystic Arcanum"), [11,13,15,17]);
  assert.equal(Object.keys(classes.get("Artificer").tables).length,5);
  assert.ok(classes.get("Barbarian").blocks.some(([h,b])=>h.includes("Variant Feature")&&b.includes("World of Warcraft")));
});

test("2024 subclass import resolves class lists and preserves the Alchemist", () => {
  const rows = db.prepare("SELECT * FROM article WHERE edition=2024 AND section='Subclasses'").all();
  const parents = db.prepare("SELECT name,detail FROM article WHERE edition=2024 AND section='Classes'").all();
  assert.equal(rows.length, 87);
  assert.equal(new Set(rows.map(r => r.topic + "/" + r.name)).size, rows.length);
  assert.ok(parents.every(p => !JSON.parse(p.detail).additionalSubclasses?.length));
  const entries = rows.filter(r => JSON.parse(r.detail).document === "subclasses2024.docx");
  assert.deepEqual(rows.filter(r => !entries.includes(r)).map(r => r.name), ["Alchemist"]);
  assert.equal(entries.length, 86);
  assert.equal(entries.filter(r => r.source === "WoW").length, 9);
  let count = 0;
  for (const r of entries) {
    const {facts, blocks, tables} = JSON.parse(r.detail);
    assert.ok(parents.some(p => p.name === r.topic), r.id);
    assert.equal(facts.Class, r.topic);
    assert.ok(blocks.every(([h,b]) => h.trim() && b.trim()), r.id);
    assert.ok(blocks.some(([h]) => h.startsWith("Level " + facts["First level"] + " · ") || h.startsWith("Levels " + facts["First level"] + ",")), r.id);
    for (const [i,grid] of Object.entries(tables)) {
      assert.ok(blocks[i] && grid.length > 1, r.id);
      count++;
    }
  }
  assert.equal(count, 67);
  const find = name => JSON.parse(entries.find(r => r.name === name).detail);
  assert.equal(find("Demon Hunter").facts.Class, "Ranger");
  assert.equal(find("Battle Master").choices.items.length, 25);
  assert.equal(find("Battle Master").choices.items.filter(i => i.source === "World of Warcraft").length, 5);
  assert.equal(find("Arcane Archer").choices.items.length, 8);
  assert.ok(find("Beast Master").blocks.some(([h]) => h === "Pet Families"));
});

test("species2024.docx keeps distinct book versions and nested lineages", () => {
  const rows = db.prepare("SELECT * FROM article WHERE edition=2024 AND section='Species'").all();
  assert.equal(rows.length,44);
  assert.equal(new Set(rows.map(r => r.source + "/" + r.name)).size,rows.length);
  const imports = rows.filter(r => JSON.parse(r.detail).document === "species2024.docx");
  assert.equal(imports.length,43);
  assert.deepEqual(rows.filter(r => !imports.includes(r)).map(r => r.name),["Geppettin"]);
  for (const row of imports) {
    const {facts, blocks, tables} = JSON.parse(row.detail);
    assert.ok(facts["Creature type"] && facts.Size && facts.Speed, row.id);
    assert.ok(blocks.length && blocks.every(([h,b]) => h.trim() && b.trim()), row.id);
    for (const [i,grid] of Object.entries(tables)) assert.ok(blocks[i] && grid.length > 1,row.id);
  }
  const get = (name, source) => JSON.parse(rows.find(r => r.name===name && (!source || r.source===source)).detail);
  const elves = source => Object.values(get("Elf",source).tables)[0].slice(1).map(r=>r[0]);
  assert.deepEqual(elves("XPHB"),["Drow","High Elf","Wood Elf"]);
  assert.deepEqual(elves("LFL"),["Lorwyn Elf","Shadowmoor Elf"]);
  assert.equal(elves("WoW").length,5);
  assert.equal(get("Mechagnome").facts.Parent,"Gnome");
  assert.equal(get("Kithkin").facts.Parent,"Halfling");
  assert.match(get("Kithkin").facts.Darkvision,/Shadowmoor only/);
  assert.match(get("Dhampir").facts["Also published in"],/Astarion/);
  for (const name of ["Haranir","Dhampir"]) assert.equal(rows.filter(r => r.name===name).length,1);
});

test("2024 backgrounds include source-specific proficiencies, feats and both equipment choices", () => {
  const rows = db.prepare("SELECT * FROM article WHERE edition=2024 AND section='Backgrounds'").all();
  assert.equal(rows.length, 77);
  assert.equal(new Set(rows.map(r => r.source)).size, 10);
  assert.equal(new Set(rows.map(r => r.source + "/" + r.name)).size, rows.length);
  for (const row of rows) {
    const { document, facts, blocks } = JSON.parse(row.detail);
    assert.equal(document, "Backgrounds2024.docx");
    for (const key of ["Abilities", "Skills", "Tools", "Feat"]) assert.ok(facts[key]?.trim(), row.name);
    assert.match(blocks.find(([title]) => title === "Starting equipment")[1], /\nA · .+\nB · .+/, row.name);
    assert.doesNotMatch(row.summary + row.detail, /Home »|arcanaau/);
  }
  for (const name of ["Flaming Fist Outcast", "Guild Debtor", "Pact Seeker"]) {
    assert.equal(rows.find(r => r.name === name).source, name === "Pact Seeker" ? "DDB0526" : "DDB1226");
  }
});

test("2014 background variants are standalone entries with their own rules and tables", () => {
  const rows = db.prepare("SELECT * FROM article WHERE edition=2014 AND section='Backgrounds'").all();
  assert.equal(rows.length, 120);
  const imported = rows.filter(r => JSON.parse(r.detail).document === "Backgrounds2014.docx");
  assert.equal(imported.length, 101);
  const get = name => JSON.parse(imported.find(r => r.name === name).detail);
  const variants = imported.filter(r => JSON.parse(r.detail).facts["Variant of"]);
  assert.equal(variants.length, 8);
  for (const row of variants) {
    const {facts, blocks} = get(row.name);
    assert.ok(imported.some(r => r.source === row.source && r.name === facts["Variant of"]));
    assert.ok(facts.Skills && facts.Feature);
    assert.equal(blocks[0][0], "Starting equipment");
  }
  for (const row of imported) {
    const {tables, blocks} = JSON.parse(row.detail);
    for (const [i, grid] of Object.entries(tables)) {
      assert.equal(blocks[i][1], grid.map(cells => cells.join(" · ")).join("\n"));
    }
  }
  assert.equal(get("Investigator").facts.Skills, "Insight, Investigation");
  assert.equal(get("Knight").facts.Feature, "Retainers");
  assert.match(get("Gladiator").blocks[0][1], /unusual weapon/);
  assert.match(get("Guild Merchant").blocks[0][1], /mule and cart/);
  assert.match(JSON.stringify(get("Pirate")), /Bad Reputation/);
  assert.doesNotMatch(JSON.stringify(get("Sailor")), /Bad Reputation/);
  assert.doesNotMatch(JSON.stringify(get("Noble")), /Retainers/);
  assert.equal(get("Custom Background").blocks.length, 10);
});

test("2014 races exclude DMG NPCs while retaining playable printings", () => {
  const races = db.prepare("SELECT name, source FROM article WHERE edition=2014 AND section='Species'").all();
  assert.ok(!races.some(r => r.source === "DMG"));
  assert.deepEqual(races.filter(r => r.name === "Aasimar").map(r => r.source).sort(), ["MPMM", "VGM"]);
  assert.deepEqual(races.filter(r => r.name === "Eladrin Elf").map(r => r.source), ["MTF"]);
  assert.deepEqual(races.filter(r => r.name === "Aarakocra").map(r => r.source).sort(), ["EEPC", "MPMM"]);
});
import { allowed, classPlan, eligible } from "../src/classRules.ts";

test("2014 DM boons stay separate from 2024 level 19 feat options",()=>{
  const boons=db.prepare("SELECT *,json_extract(detail,'$.facts') featFacts FROM article WHERE section='Feats' AND topic='Epic boon'").all();
  const classic=boons.filter(r=>r.edition===2014);
  assert.equal(classic.length,26);
  for(const row of classic){
    assert.equal(row.source,"DMG");
    assert.match(JSON.parse(row.featFacts).Prerequisite,/Level 20/);
    assert.equal(eligible(row,20,[],{},true,true),false);
  }
  assert.match(classic.find(r=>r.name==="Boon of Fortitude").summary,/40/);
  const revised=boons.find(r=>r.edition===2024&&r.name==="Boon of Fortitude");
  assert.equal(eligible(revised,19,[],{},true,true),true);
});
const classRows=db.prepare("SELECT *, source AS title, json_extract(detail,'$.facts.Classes') classes, json_extract(detail,'$.facts') featFacts FROM article").all();
function plan(name,level,picks={},edition=2024){
  const row=classRows.find(r=>r.name===name&&r.edition===edition&&r.section==="Classes");
  return classPlan(row,JSON.parse(row.detail),classRows,{level,picks},{edition,noUA:false});
}
test("every class has level-gated class skills, a subclass pool and improvement slots",()=>{
  for(const row of classRows.filter(r=>r.section==="Classes")){
    const {features}=plan(row.name,20,{},row.edition);
    const fields=features.flatMap(f=>f.fields);
    const skill=fields.find(f=>f.label==="Skill proficiency 1");
    assert.ok(skill.options.length>=5,row.id);
    assert.ok(fields.find(f=>f.label==="Subclass")?.options.length,row.id);
    assert.equal(fields.filter(f=>f.label==="Improvement or feat").length,row.name==="Fighter"?7:row.name==="Rogue"?6:5,row.id);
    assert.equal(new Set(fields.map(f=>f.key)).size,fields.length,row.id);
  }
  assert.ok(!plan("Fighter",1).features[0].fields[0].options.some(o=>o.name==="Arcana"));
});
test("Bard choices are unique, gated by level, and Expertise requires proficiency",()=>{
  const bard=plan("Bard",1);
  assert.equal(bard.features[0].fields.length,6);
  assert.equal(bard.features[0].fields[3].options.length,18);
  const picks={"1:Skill proficiency 1":"Arcana","1:Skill proficiency 2":"Arcana","2:Expertise 1":"Arcana","2:Expertise 2":"Arcana","9:Expertise 1":"Stealth"};
  assert.deepEqual(plan("Bard",9,picks).picks,{"1:Skill proficiency 1":"Arcana","2:Expertise 1":"Arcana"});
  assert.deepEqual(plan("Bard",1,picks).picks,{"1:Skill proficiency 1":"Arcana"});
  const features=plan("Bard",19).features;
  assert.deepEqual(features.filter(f=>f.name==="Expertise").map(f=>f.level),[2,9]);
  const slots=features.filter(f=>f.fields[0]?.label==="Improvement or feat");
  assert.deepEqual(slots.map(f=>f.level),[4,8,12,16,19]);
  const pool=slots[0].fields[0].options;
  assert.ok(!pool.some(o=>["Actor","Boon of Speed","Heavy Armor Master"].includes(o.name)));
  assert.ok(slots[4].fields[0].options.some(o=>o.name==="Boon of Speed"));
  const alert=pool.find(o=>o.name==="Alert").id;
  assert.deepEqual(plan("Bard",8,{"4:Improvement or feat":alert,"8:Improvement or feat":alert}).picks,{"4:Improvement or feat":alert});
});

test("settings filter class options independently of the class progression and defer spells",()=>{
  const bard=classRows.find(r=>r.section==="Classes"&&r.edition===2024&&r.name==="Bard");
  const mixed={edition:"mixed",noUA:true};
  const get=rules=>classPlan(bard,JSON.parse(bard.detail),classRows,{level:19,picks:{}},rules).features;
  const features=get(mixed);
  assert.ok(features.some(f=>f.name==="Spellcasting"));
  assert.ok(!features.some(f=>f.name==="Class spells"));
  for (const label of ["Subclass","Improvement or feat"]){
    const choices=features.flatMap(f=>f.fields).find(f=>f.label===label).options.filter(o=>o.edition);
    assert.deepEqual(new Set(choices.map(o=>o.edition)),new Set([2024,2014]));
    assert.ok(!choices.some(o=>o.source==="UA"));
    const strict=get({edition:2024,noUA:false}).flatMap(f=>f.fields).find(f=>f.label===label);
    assert.ok(strict.options.every(o=>!o.edition||o.edition===2024));
  }
  for(const row of classRows){
    assert.equal(allowed(row,{edition:2014,noUA:true}),row.edition===2014&&row.source!=="UA");
    assert.ok(allowed(row,{edition:"mixed",noUA:false}));
  }
});

import {originFields,bonusWarning} from "../src/originRules.ts";
import {backgroundFields} from "../src/backgroundRules.ts";
test("origin and background choices defer casting and keep the two edition warnings distinct",()=>{
  assert.equal(bonusWarning(2014,2014),"");
  assert.equal(bonusWarning(2024,2024),"");
  assert.match(bonusWarning(2014,2024),/both/);
  assert.match(bonusWarning(2024,2014),/no ability/);
  for(const row of classRows.filter(r=>["Species","Backgrounds"].includes(r.section))){
    const article=JSON.parse(row.detail);
    const fields=row.section==="Species"?originFields(row,[article],classRows):backgroundFields(row,article,classRows,{});
    assert.ok(!fields.some(f=>/spell|cantrip/i.test(f.label)),row.id);
    for(const f of fields)assert.ok(f.pool.length>=f.count,row.id+" "+f.label);
    if(row.section==="Backgrounds"&&row.edition===2024){
      assert.ok(fields.some(f=>f.label==="Ability increases"),row.id);
      assert.equal(fields.find(f=>f.label==="Starting equipment")?.pool.length,2,row.id);
    }
    if(row.source==="XPHB"&&row.name==="Dragonborn")assert.equal(fields.find(f=>f.label==="Draconic Ancestry").pool.length,10);
    if(row.source==="XPHB"&&row.name==="Elf")assert.deepEqual(fields.find(f=>f.label==="Skill proficiency").pool,["Insight","Perception","Survival"]);
    if(row.source==="PHB"&&row.name==="Criminal")assert.ok(fields.some(f=>f.label==="Gaming set"));
  }
});

test("origin choices follow the specific source, trait, level and bonus pattern",()=>{
  function choices(name,source,picks={},level=1){
    const row=classRows.find(r=>r.name===name&&r.source===source&&r.section==="Species");
    return Object.fromEntries(originFields(row,[JSON.parse(row.detail)],classRows,picks,level).map(f=>[f.label,f]));
  }
  assert.equal(choices("Kenku","MPMM")["Skill proficiency"].count,2);
  assert.equal(choices("Kenku","VGM")["Skill proficiency"].pool.length,4);
  assert.ok(!choices("Kobold","MPMM")["Skill proficiency"]);
  assert.ok(choices("Kobold","MPMM",{"Kobold Legacy0":"Craftiness"})["Skill proficiency"].pool.includes("Arcana"));
  assert.equal(choices("Shifter","MPMM").Shifting.pool.length,4);
  const hybrid=choices("Simic Hybrid","GGR");
  assert.deepEqual(hybrid.Languages.pool,["Elvish","Vedalken"]);
  assert.ok(!hybrid["Level 5 enhancement"]);
  const first=hybrid["Animal enhancement"].pool[0];
  assert.equal(choices("Simic Hybrid","GGR",{"Animal enhancement0":first},5)["Level 5 enhancement"].pool.length,5);
  assert.equal(choices("Kenku","MPMM",{"Ability increases0":"+1 / +1 / +1"})["Ability +1"].count,3);
  for(const name of ["Vizier","Mulmaster Aristocrat"]){
    const row=classRows.find(r=>r.name===name&&r.section==="Backgrounds");
    const labels=backgroundFields(row,JSON.parse(row.detail),classRows,{}).map(f=>f.label);
    assert.ok(labels.includes("Musical instrument")&&labels.includes("Tool proficiency"));
  }
});

import {subclassPlan} from "../src/subclassRules.ts";
function specialization(row,level,picks={},known=[]){
  return subclassPlan(row,JSON.parse(row.detail),level,{edition:"mixed",noUA:false},known,"Athletics, Acrobatics, History, Perception",picks);
}
test("subclass features respect the level cap and defer spells across the catalog",()=>{
  for(const row of classRows.filter(r=>r.section==="Subclasses")){
    for(const level of [3,6,20]){
      const {features}=specialization(row,level);
      assert.ok(features.every(f=>f.level<=level),row.id);
      for(const field of features.flatMap(f=>f.fields)){
        assert.ok(field.options.length,row.id+" "+field.label);
        assert.doesNotMatch(field.label,/cantrip|spellcasting ability/i);
      }
    }
  }
});
test("Lore skills stay unique, exclude prior skills and unlock expertise",()=>{
  const lore=classRows.find(r=>r.name==="College of Lore"&&r.source==="XPHB");
  const fields=specialization(lore,3).features.flatMap(f=>f.fields);
  assert.equal(fields.length,3);
  const picks=Object.fromEntries(fields.map((f,i)=>[f.key,["Stealth","Athletics","Insight"][i]]));
  const result=specialization(lore,6,picks,["Insight"]);
  assert.deepEqual(result.learned,["Stealth","Athletics"]);
  assert.ok(result.features.some(f=>f.name==="Magical Discoveries"&&f.body.includes("Step 8")));
  const bard=classRows.find(r=>r.name==="Bard"&&r.source==="XPHB");
  const plan=classPlan(bard,JSON.parse(bard.detail),classRows,{level:6,picks:{}},{edition:2024,noUA:true},[],result.learned);
  assert.ok(plan.features.flatMap(f=>f.fields).find(f=>f.label==="Expertise 1").options.some(o=>o.id==="Stealth"));
});
test("subclass option guides scale with level",()=>{
  for(const [name,source,count] of [["Battle Master","XPHB",9],["Arcane Archer","XGE",6],["Way of the Four Elements","PHB",4]]){
    const row=classRows.find(r=>r.name===name&&r.source===source);
    assert.equal(specialization(row,20).features[0].fields.length,count,name);
  }
});

import {classEquipment,backgroundEquipment,kit} from "../src/equipment.ts";
test("all starting class kits resolve into inventory and alternatives stay separate",()=>{
  for(const row of classRows.filter(r=>r.section==="Classes")){
    const text=kit(JSON.parse(row.detail));
    assert.ok(text,row.id);
    const picks={};
    for(let i=0;i<8;i++){
      const {choices}=classEquipment(text,picks,{});
      const next=choices.find(c=>!picks[c.key]);
      if(!next)break;
      assert.ok(next.options.length>=2,row.id);
      picks[next.key]=next.options[0];
    }
    const {items,choices}=classEquipment(text,picks,{});
    assert.ok(items.length&&choices.every(c=>c.options.includes(picks[c.key])),row.id);
    if(row.edition===2024){
      const gold=choices[0].options.at(-1);
      assert.deepEqual(classEquipment(text,{...picks,pack:gold},{}).items,[gold]);
      assert.match(gold,/^\d+ GP$/);
    }
    if(row.name==="Bard"&&row.edition===2014)assert.ok(items.includes("Leather armor"));
    if(row.name==="Fighter"&&row.edition===2024)assert.equal(choices[0].options.length,3);
  }
});
test("background inventory uses the selected equipment, instruments and gold",()=>{
  for(const row of classRows.filter(r=>r.section==="Backgrounds")){
    const text=kit(JSON.parse(row.detail));
    if(row.edition===2024){
      const items=backgroundEquipment(row,text,{"Starting equipment0":"B · 50 GP"});
      assert.deepEqual(items,[text.split("B · ")[1].trim().replace(/\.$/,"")],row.id);
    }
    if(row.name==="Entertainer"&&row.source==="PHB"){
      const items=backgroundEquipment(row,text,{"Equipment choice 10":"Trinket","Tool proficiency0":"Lute"});
      assert.deepEqual(items.slice(0,2),["Lute","Trinket"]);
    }
    if(row.name==="Acolyte"&&row.source==="PHB"){
      const items=backgroundEquipment(row,text,{"Equipment choice 10":"Prayer wheel"});
      assert.equal(items[1],"Prayer wheel");
      assert.ok(!items.join().includes("prayer book"));
    }
  }
});



import {spellPlan,rank} from "../src/spellRules.ts";
import {totals} from "../src/abilityRules.ts";
function source(section,name,source){
  const row=classRows.find(r=>r.section===section&&r.name===name&&r.source===source);
  return {row,data:JSON.parse(row.detail)};
}
function spellContext(name="Bard",book="XPHB",level=6){
  const base=source("Classes",name,book);
  return {base,training:{level,picks:{}},feats:classRows.filter(r=>r.section==="Feats"),
    catalog:classRows.filter(r=>r.section==="Spells"&&r.edition===base.row.edition).map(r=>{
      const facts=JSON.parse(r.detail).facts;
      return {...r,school:facts.School,ritual:facts.Ritual==="Yes"};
    })};
}
const emptyBook={spells:{},settings:{}};
test("class lists respect slots across the catalog, including Pact Magic",()=>{
  for(const row of classRows.filter(r=>r.section==="Classes")){
    const ctx=spellContext(row.name,row.source,5);
    const plan=spellPlan(ctx,emptyBook,{CHA:3,WIS:3,INT:3});
    assert.equal(plan.slots.length,9);
    for(const pool of plan.groups[0].pools)for(const option of pool.options){
      assert.ok(rank(option)<=plan.slots.findLastIndex(n=>n>0)+1,row.id);
      assert.equal(option.edition,row.edition);
      assert.ok(option.classes.split(", ").includes(row.name.replace(", Revised","")),row.id);
    }
    if(row.name==="Warlock")assert.deepEqual(plan.slots.slice(0,4),[0,0,2,0]);
  }
});
test("automatic grants exclude duplicates, with Telekinetic enhancing learned Mage Hand",()=>{
  const ctx=spellContext();
  ctx.training.picks["4:Improvement or feat"]=source("Feats","Telekinetic","XPHB").row.id;
  ctx.race=source("Species","Aasimar","XPHB");
  ctx.sub=source("Subclasses","College of Lore","XPHB");
  const plan=spellPlan(ctx,emptyBook);
  const cantrips=plan.groups[0].pools[0];
  assert.ok(!cantrips.options.some(r=>r.name==="Light"));
  const hand=cantrips.options.find(r=>r.name==="Mage Hand");
  const chosen=spellPlan(ctx,{settings:{},spells:{[cantrips.key]:[hand.id,hand.id]}});
  assert.equal(chosen.groups[0].pools[0].chosen.length,1);
  assert.equal(chosen.all.filter(s=>s.name==="Mage Hand").length,1);
  assert.equal(chosen.all.find(s=>s.name==="Mage Hand").sources.length,2);
  assert.ok(!chosen.groups[1].pools[0].options.includes(hand));
  assert.equal(chosen.groups[1].pools[0].count,2);
});
test("spell sources include level-gated lineages, backgrounds and exact spell names",()=>{
  const ctx=spellContext();
  ctx.origin={lineage:"High Elf",picks:{}};
  ctx.race=source("Species","Elf","XPHB");
  ctx.bg=source("Backgrounds","Acolyte","XPHB");
  const plan=spellPlan(ctx,emptyBook);
  assert.deepEqual(plan.groups[1].pools.map(p=>p.count),[2,1]);
  assert.ok(plan.groups[1].pools.every(p=>p.options.every(o=>o.classes.includes("Cleric"))));
  assert.deepEqual(plan.groups[2].grants.map(g=>g.name),["Prestidigitation","Detect Magic","Misty Step"]);
  ctx.training.level=2;
  assert.equal(spellPlan(ctx,emptyBook).groups[2].grants.length,1);
  ctx.training.level=6;
  ctx.race=source("Species","Aarakocra","MPMM");
  assert.deepEqual(spellPlan(ctx,emptyBook).groups[2].grants.map(g=>g.name),["Gust of Wind"]);
});
test("2014 prepared spell limits use the combined scores from Step 7",()=>{
  const ctx=spellContext("Cleric","PHB",5);
  ctx.race=source("Species","Wood Elf","PHB");
  ctx.parent=source("Species","Elf","PHB");
  ctx.bg=source("Backgrounds","Acolyte","XPHB");
  ctx.background={picks:{"+2 ability0":"Wisdom","+1 ability0":"Charisma"}};
  const stats=totals(ctx,{method:"Standard array",base:{WIS:15,DEX:10}});
  assert.equal(stats.find(s=>s.code==="DEX").total,12);
  const wis=stats.find(s=>s.code==="WIS");
  assert.equal(wis.total,18);
  assert.equal(spellPlan(ctx,emptyBook,{WIS:wis.modifier}).prepared,9);
});
test("Wizard preparation is a subset of the book, and subclass spellcasters gain slots",()=>{
  const wizard=spellContext("Wizard","XPHB",3);
  const book=spellPlan(wizard,emptyBook).groups[0].pools.find(p=>p.label==="Spellbook");
  const selected=book.options[0];
  const plan=spellPlan(wizard,{settings:{},spells:{[book.key]:[selected.id]}});
  assert.deepEqual(plan.groups[0].pools.find(p=>p.prepare).options,[selected]);
  const rogue=spellContext("Rogue","XPHB",3);
  rogue.sub=source("Subclasses","Arcane Trickster","XPHB");
  const arcane=spellPlan(rogue,emptyBook);
  assert.equal(arcane.slots[0],2);
  assert.ok(arcane.all.some(s=>s.name==="Mage Hand"));
});


test("spell tables respect land choices and exclude resource costs",()=>{
  const ctx=spellContext("Druid","XPHB",5);
  ctx.sub=source("Subclasses","Circle of the Land","XPHB");
  const land=spellPlan(ctx,emptyBook).groups[1];
  assert.equal(land.grants.length,0);
  assert.equal(land.settings[0].options.length,4);
  const picked=spellPlan(ctx,{spells:{},settings:{[land.settings[0].key]:"Arid Land"}}).groups[1];
  assert.ok(picked.grants.some(g=>g.name==="Fireball"));
  assert.ok(!picked.grants.some(g=>g.name==="Sleet Storm"));
  const monk=spellContext("Monk","PHB",15);
  monk.sub=source("Subclasses","Way of the Four Elements","PHB");
  assert.equal(spellPlan(monk,emptyBook).all.length,0);
});
test("Gust of Wind is a single grant even if Gust is in the catalog",()=>{
  const ctx=spellContext("Fighter","PHB",5);
  ctx.race=source("Species","Aarakocra","MPMM");
  assert.ok(ctx.catalog.some(r=>r.name==="Gust"));
  assert.deepEqual(spellPlan(ctx,emptyBook).all.map(s=>s.name),["Gust of Wind"]);
});
import {rollSet,rollTotal,switchMethod} from "../src/abilityRules.ts";
test("ability rolls drop exactly one low die and retain duplicate assignments across methods",()=>{
  assert.equal(rollTotal([1,1,6,6]),13);
  assert.equal(rollTotal([5,4,2,6]),15);
  const rolls=rollSet("Rolled (4d6)",()=>0.999);
  assert.deepEqual(rolls.map(rollTotal),Array(6).fill(18));
  assert.deepEqual(rollSet("Rolled (d20)",()=>0.999).map(rollTotal),Array(6).fill(20));
  const scores={method:"Rolled (4d6)",base:{STR:18,DEX:18},assigned:{STR:"0",DEX:"1"},rolls};
  const restored=switchMethod(switchMethod(scores,"Manual"),scores.method);
  assert.deepEqual(restored.assigned,scores.assigned);
  assert.deepEqual(restored.base,scores.base);
});
import {pointCost} from "../src/abilityRules.ts";
test("flexible point buy extends the standard costs in both directions",()=>{
  assert.deepEqual([15,14,13,12,10,8].map(pointCost),[9,7,5,4,2,0]);
  assert.deepEqual([1,7,16,20].map(pointCost),[-7,-1,11,19]);
});

import {healthPlan,defense,checks,wearable} from "../src/characterStats.ts";
test("Health preserves rolls across Constitution and method changes",()=>{
  const ctx=spellContext("Bard","XPHB",3);
  const state={classId:ctx.base.row.id,method:"Rolled",rolls:{2:1,3:6}};
  assert.equal(healthPlan(ctx,2,state).total,21);
  assert.equal(healthPlan(ctx,3,state).total,24);
  assert.equal(healthPlan(ctx,2,{...state,method:"Fixed"}).total,24);
});
test("Only worn inventory contributes to armor class",()=>{
  const ctx=spellContext();
  const inv={items:[{id:"a",name:"Scale Mail"},{id:"s",name:"Shield"}],armor:"a",shield:"s"};
  assert.equal(wearable("a","Leather Armor").base,11);
  assert.equal(defense(ctx,{DEX:4},inv).value,18);
  assert.equal(defense(ctx,{DEX:4},{...inv,items:inv.items.slice(1)}).value,16);
});
test("Skill totals include Expertise or Jack of All Trades",()=>{
  const ctx=spellContext();
  ctx.training.picks={"1:Skill proficiency 1":"Stealth","2:Expertise 1":"Stealth"};
  const stats=totals(ctx,{method:"Manual",base:{DEX:16}});
  const {groups}=checks(ctx,stats,classRows,{edition:2024,noUA:true});
  assert.equal(groups.flatMap(g=>g.skills).length,18);
  assert.equal(groups[1].skills.find(s=>s.name==="Stealth").value,9);
  assert.equal(groups[1].skills.find(s=>s.name==="Acrobatics").value,4);
});

import {prerequisite,totalLevel,keyName} from "../src/multiclass.ts";
test("multiclass prerequisites use final scores, including AND and OR requirements",()=>{
 const stats=["STR","DEX","INT","WIS","CHA"].map((code,i)=>({code,total:i===0?12:13,modifier:1}));
 for(const name of ["Fighter","Ranger","Monk","Blood Hunter","Artificer"])assert.ok(prerequisite(name,stats).ok);
 for(const name of ["Paladin","Barbarian"])assert.ok(!prerequisite(name,stats).ok);
});
test("all ordered class pairs within each edition preserve separate limits, HP and training",()=>{
 const list=classRows.filter(r=>r.section==="Classes");
 const scores={method:"Manual",base:{STR:14,DEX:14,CON:14,INT:14,WIS:14,CHA:14}};
 let pairs=0;
 for(const a of list)for(const b of list){
   if(a.edition!==b.edition||keyName(a.name)===keyName(b.name))continue;
   const ctx=spellContext(a.name,a.source,3);
   ctx.catalog=[];
   const base=source("Classes",b.name,b.source);
   ctx.extra=[{base,id:b.id,training:{level:2,picks:{}},at:[3,5]}];
   const plan=spellPlan(ctx,emptyBook,{CHA:2,INT:2,WIS:2});
   const hp=healthPlan(ctx,2,{classId:a.id,method:"Fixed",rolls:{}});
   const die=Number(base.data.facts["Hit die"].match(/d(\d+)/i)[1]);
   assert.equal(hp.total,hp.die+2*hp.fixed+die+2+10);
   assert.equal(totalLevel(ctx),5);
   const result=checks(ctx,totals(ctx,scores),classRows,{edition:"mixed",noUA:false});
   assert.equal(result.pb,3);
   assert.equal(result.others[0].plan.features[0].fields.filter(f=>f.label.startsWith("Skill proficiency")).length,
     ["Bard","Rogue","Ranger"].includes(keyName(b.name))||b.name==="Artificer"&&b.edition===2024?1:0);
   assert.equal(plan.parts.length,2);
   assert.equal(plan.parts[1].level,2);
   assert.equal(plan.pact.some(Boolean),[a.name,b.name].includes("Warlock"));
   pairs++;
 }
 assert.equal(pairs,364);
});
test("shared slots use edition rounding while separate lists stay capped",()=>{
 for(const [book,n] of [["PHB",4],["XPHB",5]]){
   const ctx=spellContext("Wizard",book,3);
   const base=source("Classes","Paladin",book);
   ctx.extra=[{base,id:base.row.id,training:{level:3,picks:{}},at:[4,5,6]}];
   const plan=spellPlan(ctx,emptyBook,{INT:3,CHA:3});
   assert.equal(plan.effective,n);
   assert.equal(plan.slots[2],book==="PHB"?0:2);
   assert.deepEqual(plan.parts.map(p=>p.max),[2,1]);
   for(const p of plan.parts)for(const pool of p.groups[0].pools)
     assert.ok(pool.options.every(r=>rank(r)<=p.max));
 }
});

test("Eldritch Knight and Arcane Trickster contribute thirds and use separate lists",()=>{
 for(const book of ["PHB","XPHB"]){
   const ctx=spellContext("Fighter",book,6);
   ctx.sub=source("Subclasses","Eldritch Knight",book);
   const base=source("Classes","Rogue",book);
   ctx.extra=[{base,id:base.row.id,training:{level:3,picks:{}},at:[7,8,9],sub:source("Subclasses","Arcane Trickster",book)}];
   const plan=spellPlan(ctx,emptyBook,{INT:2});
   assert.equal(plan.effective,3);
   assert.deepEqual(plan.slots.slice(0,3),[4,2,0]);
   assert.deepEqual(plan.parts.map(p=>p.max),[1,1]);
 }
});

test("Warlock and Profane Soul share Pact Magic alongside long-rest slots",()=>{
 const ctx=spellContext("Warlock","PHB",2);
 const base=source("Classes","Blood Hunter","DDB");
 const wizard=source("Classes","Wizard","PHB");
 ctx.extra=[{base,id:base.row.id,training:{level:6,picks:{}},at:[3,4,5,6,7,8],sub:source("Subclasses","Order of the Profane Soul","DDB")},
   {base:wizard,id:wizard.row.id,training:{level:1,picks:{}},at:[9]}];
 const plan=spellPlan(ctx,emptyBook,{INT:3,CHA:2});
 assert.deepEqual(plan.pact.slice(0,3),[0,2,0]);
 assert.deepEqual(plan.slots.slice(0,3),[2,0,0]);
 assert.equal(plan.parts[0].cantrips+plan.parts[1].cantrips,3);
});

test("background weapons use registered categories and follow the selected pack",()=>{
 const {row,data}=source("Backgrounds","Gladiator","PHB");
 const picks={"Equipment choice 10":"Unusual weapon"};
 const field=backgroundFields(row,data,classRows,picks).find(f=>f.label==="Unusual weapon 1");
 assert.equal(field.pool.length,38);
 picks[field.label+"0"]="Whip";
 assert.equal(backgroundEquipment(row,kit(data),picks)[0],"Whip");
 picks["Equipment choice 10"]="Musical instrument";
 assert.ok(!backgroundEquipment(row,kit(data),picks).includes("Whip"));
 const text="A · Any Simple Weapon, 10 GP\nB · 50 GP";
 const modern={...row,edition:2024};
 const pack={"Starting equipment0":"A · Equipment pack"};
 const fields=backgroundFields(modern,{facts:{},blocks:[["Starting equipment",text]]},[],pack);
 const simple=fields.find(f=>f.label==="Simple weapon 1");
 assert.equal(simple.pool.length,15);
 assert.ok(simple.pool.includes("Pitchfork"));
 assert.deepEqual(backgroundEquipment(modern,text,{...pack,"Simple weapon 10":"Longbow"}),["10 GP"]);
 assert.deepEqual(backgroundEquipment(modern,text,{...pack,"Simple weapon 10":"Shortbow"}),["Shortbow","10 GP"]);
 assert.deepEqual(backgroundEquipment(modern,text,{"Starting equipment0":"B · 50 GP","Simple weapon 10":"Shortbow"}),["50 GP"]);
});

test("class weapon choices support doubles, category restrictions and independent kit lines",()=>{
 const kitText="(a) a martial weapon and a shield or (b) two martial weapons\nany simple melee weapon";
 const picks={line0:"two martial weapons"};
 const {choices}=classEquipment(kitText,picks,{});
 const [first,second,melee]=choices.slice(1);
 assert.ok(first.options.includes("Longbow")&&!first.options.includes("Club"));
 assert.ok(melee.options.includes("Dagger")&&!melee.options.includes("Dart"));
 Object.assign(picks,{[first.key]:"Rapier",[second.key]:"Rapier",[melee.key]:"Spear"});
 assert.deepEqual(classEquipment(kitText,picks,{}).items,["Rapier","Rapier","Spear"]);
 picks.line0="a martial weapon and a shield";
 assert.deepEqual(classEquipment(kitText,picks,{}).items,["Rapier","a shield","Spear"]);
});

import {boosts,knownOptions,skillCode} from "../src/proficiencies.ts";
test("creator filters inherited and flexible boosts, fixed grants and selected languages",()=>{
 const sql=readFileSync(new URL("../worker/index.ts",import.meta.url),"utf8").match(/SELECT a\.id,[\s\S]*?COLLATE NOCASE, a.source/)[0];
 const rows=db.prepare(sql).all();
 const get=(name,source)=>rows.find(r=>r.name===name&&r.source===source);
 const high=get("High Elf","PHB");
 assert.ok(boosts(high,rows,"Intelligence")&&boosts(high,rows,"Dexterity"));
 assert.ok(!boosts(high,rows,"Strength"));
 assert.ok(boosts(get("Half-Elf","PHB"),rows,"Wisdom"));
 assert.ok(!boosts(get("Elf","XPHB"),rows,"Dexterity"));
 assert.ok(boosts(get("Acolyte","XPHB"),rows,"Charisma"));
 assert.ok(!boosts(get("Acolyte","PHB"),rows,"Charisma"));
 const known=knownOptions({origin:{id:high.id,picks:{Languages0:"Giant"}},background:{id:get("Acolyte","XPHB").id,picks:{}},
   classId:get("Ranger","XPHB").id,training:{level:4,picks:{"2:Language 1":"Infernal","1:Skill proficiency 1":"Survival","4:Skilled 1":"Arcana","4:Feat language 1":"Goblin"}}},rows);
 for(const value of ["Perception","Elvish","Giant","Insight","Religion","Infernal","Survival","Arcana","Goblin"])assert.ok(known.has(value),value);
 assert.ok(!known.has("Stealth"));
 assert.equal(skillCode("Persuasion"),"CHA");
 assert.equal(skillCode("Sleight of Hand"),"DEX");
});
test("manual hit dice respect each class, retain rolls and apply CON once",()=>{
 const ctx=spellContext("Wizard","PHB",2);
 const base=source("Classes","Fighter","PHB");
 ctx.extra=[{base,id:base.row.id,at:[2],training:{level:1,picks:{}}}];
 const state={classId:ctx.base.row.id,method:"Manual",manual:{2:10,3:6},rolls:{2:3,3:1}};
 assert.equal(healthPlan(ctx,2,state).total,28);
 assert.equal(healthPlan(ctx,2,{...state,method:"Rolled"}).total,16);
 assert.equal(healthPlan(ctx,2,{...state,manual:{2:10,3:7}}).missing,1);
});
import {preparations} from "../src/restRules.ts";
test("rest preparation follows class and edition",()=>{
  for(const book of ["PHB","XPHB"]){
    for(const name of ["Druid","Cleric","Wizard","Paladin","Ranger","Bard"]){
      const plan=spellPlan(spellContext(name,book),emptyBook,{CHA:3,WIS:3,INT:3});
      const result=preparations(plan,book==="XPHB");
      const excluded=name==="Bard"||name==="Ranger"&&book==="PHB";
      assert.deepEqual(result.map(r=>r.single),excluded?[]:[book==="XPHB"&&["Paladin","Ranger"].includes(name)],name+book);
    }
  }
});
import {raceParent,raceFacts,inCatalogue} from "../src/raceRules.ts";
test("subraces resolve their own printing then PHB and never borrow unrelated printings",()=>{
 const races=classRows.filter(r=>inCatalogue(r)&&r.section==="Species"&&r.edition===2014).map(r=>({...r,parent:JSON.parse(r.detail).facts.Parent}));
 const missing=races.filter(r=>r.parent&&!raceParent(r,races)).map(r=>r.source+" "+r.name).sort();
 assert.deepEqual(missing,[]);
 for(const [name,source,book,label] of [
   ["High Elf","PHB","PHB","DEX +2, INT +1"],
   ["Juraga Elf","PSZ","PSZ","WIS +2, DEX +1"],
   ["Ghostwise Halfling","SCAG","PHB","DEX +2, WIS +1"],
   ["Fire Genasi","EEPC","EEPC","CON +2, INT +1"],
   ["Deep Gnome","EEPC","PHB","INT +2, DEX +1"],
   ["Mountain Dwarf","PHB","PHB","CON +2, STR +2"],
   ["Fallen Aasimar","VGM","VGM","CHA +2, STR +1"],
   ["Draconblood Dragonborn","EGW","PHB","INT +2, CHA +1"],
   ["Dispater Tiefling","MTF","PHB","DEX +1, CHA +2"]
 ]){
   const row=races.find(r=>r.name===name&&r.source===source);
   const p=raceParent(row,races);
   assert.equal(p.source,book,name);
   const race={row,data:JSON.parse(row.detail)},parent={row:p,data:JSON.parse(p.detail)};
   assert.deepEqual(raceFacts(row,race.data,parent.data).Abilities.split(", ").sort(),label.split(", ").sort(),name);
   const stats=totals({...spellContext(),race,parent},{method:"Manual",base:{}});
   for(const stat of stats)assert.equal(stat.total,Number(label.match(new RegExp(stat.code+" [+](.)"))?.[1]??0),name+" "+stat.code);
 }
});

test("retire only UA races and keep Shadow Goblin independent of Goblin",()=>{
  const sql=readFileSync(new URL("../worker/index.ts",import.meta.url),"utf8").match(/SELECT a\.id,[\s\S]*?COLLATE NOCASE, a.source/)[0];
  const rows=db.prepare(sql).all().filter(inCatalogue);
  assert.ok(!rows.some(r=>r.section==="Species"&&r.source==="UA"));
  assert.ok(rows.some(r=>r.section==="Subclasses"&&r.source==="UA"));
  const row=rows.find(r=>r.name==="Shadow Goblin"&&r.source==="EBON");
  assert.equal(row.parent,null);
  assert.equal(raceParent(row,rows),undefined);
  const data=JSON.parse(classRows.find(r=>r.id===row.id).detail);
  const stats=totals({...spellContext(),race:{row,data}},{method:"Manual",base:{}});
  assert.deepEqual(stats.map(stat=>stat.total),[0,2,0,0,0,1]);
  const known=knownOptions({origin:{id:row.id,picks:{}}},rows);
  for(const name of ["Goblin","Umbral","Deception","Insight"])assert.equal(known.get(name),"Shadow Goblin");
  assert.ok(!known.has("Stealth"));
});

test("Mage Armor uses a base formula and separate spell bonuses stack with a worn shield",()=>{
 const ctx=spellContext();
 const inv={items:[{id:"a",name:"Scale Mail"},{id:"s",name:"Shield"}],armor:"a",shield:"s"};
 const magic=[{name:"Mage Armor"},{name:"Shield of Faith"},{name:"Shield"}];
 assert.equal(defense(ctx,{DEX:3},undefined,[],magic).value,23);
 assert.equal(defense(ctx,{DEX:3},inv,[],magic.slice(0,1)).value,18);
 assert.equal(defense(ctx,{DEX:4},{...inv,armor:undefined},[],magic).value,26);
 assert.equal(defense(ctx,{DEX:2},undefined,[],[{name:"Barkskin",edition:2024}]).value,17);
});

test("class and subclass choices expose separate explanations for each option",()=>{
 for(const edition of [2014,2024]){
  for(const [name,label] of [["Sorcerer","Metamagic"],["Warlock","Invocation"]]){
   const {features}=plan(name,20,{},edition);
   const options=features.flatMap(f=>f.fields).filter(f=>f.label.startsWith(label)).flatMap(f=>f.options);
   assert.ok(options.length>=10);
   for(const o of options)assert.ok(o.detail,edition+" "+o.name);
   assert.ok(!features.some(f=>f.body.includes("Careful Spell.")));
  }
 }
 const archer=classRows.find(r=>r.id==="2014-Subclasses-arcane-archer-xge-fighter");
 const arrows=specialization(archer,3).features.flatMap(f=>f.fields).flatMap(f=>f.options);
 assert.ok(arrows.some(o=>o.name==="Banishing Arrow"&&o.detail));
});

test("named class and subclass features have a description or catalogue lookup",()=>{
 const simple=/^(?:Ability|Additional proficiency|Artisan|Bonus skill|Expertise|Feat |Gaming set|Language|Musical instrument|Skill|Tool or instrument|Skilled|Increase)/;
 for(const row of classRows.filter(r=>["Classes","Subclasses"].includes(r.section))){
   const {features}=row.section==="Classes"?classPlan(row,JSON.parse(row.detail),classRows,{level:20,picks:{}},{edition:row.edition,noUA:false}):specialization(row,20);
   for(const field of features.flatMap(f=>f.fields)){
     if(simple.test(field.label))continue;
     for(const o of field.options){
       assert.ok(o.detail||o.title||/^(Mastery|Plan) /.test(field.label),row.id+" "+field.label+" "+o.name);
       assert.ok(o.name.length<100,o.name);
     }
   }
 }
});
test("2024 supplied option guides include costs, sources and pact requirements",()=>{
 const guide=name=>JSON.parse(classRows.find(r=>r.section==="Classes"&&r.edition===2024&&r.name===name).detail).choices.items;
 const spells=guide("Sorcerer"),invocations=guide("Warlock");
 assert.equal(spells.length,10);
 assert.deepEqual(spells.filter(i=>i.cost==="2 Sorcery Points").map(i=>i.name),["Heightened Spell","Quickened Spell"]);
 assert.equal(invocations.length,35);
 assert.equal(invocations.filter(i=>i.source==="World of Warcraft").length,7);
 const options=(level,picks)=>plan("Warlock",level,picks).features.flatMap(f=>f.fields).filter(f=>f.label.startsWith("Invocation")).flatMap(f=>f.options);
 const legion={"1:Invocation 1":"Pact of the Legion"};
 assert.ok(!options(20,{}).some(i=>i.name==="Call of the Void"));
 assert.ok(!options(4,legion).some(i=>i.name==="Call of the Void"));
 assert.ok(options(5,legion).some(i=>i.name==="Call of the Void"&&i.detail.includes("Shadow Shield")));
 assert.ok(options(9,legion).some(i=>i.name==="Legion Summoning"));
});

import {traits} from "../src/playRules.ts";
test("selected shots and Metamagic spend their own class resource",()=>{
 const article=row=>({row,data:JSON.parse(row.detail)});
 const base=(name,edition)=>article(classRows.find(r=>r.section==="Classes"&&r.name===name&&r.edition===edition));
 const sub=article(classRows.find(r=>r.id==="2014-Subclasses-arcane-archer-xge-fighter"));
 const training={level:3,picks:{}};
 const spec=specialization(sub.row,3,{"guide:1":"Banishing Arrow","guide:2":"Bursting Arrow"});
 const arrows=traits({base:base("Fighter",2014),sub,training},{plan:plan("Fighter",3,{},2014),spec,pb:2},{}).filter(t=>t.choice);
 assert.deepEqual(arrows.map(t=>t.name),["Banishing Arrow","Bursting Arrow"]);
 assert.ok(arrows.every(t=>t.short&&t.limit===2&&t.key==="feature:Arcane Shot"&&t.body));
 const sorcery=plan("Sorcerer",3,{"2:Metamagic 1":"Quickened Spell","2:Metamagic 2":"Careful Spell"});
 const options=traits({base:base("Sorcerer",2024),training},{plan:sorcery,pb:2},{}).filter(t=>t.choice);
 assert.deepEqual(options.map(t=>[t.name,t.cost]),[["Quickened Spell",2],["Careful Spell",1]]);
 assert.ok(options.every(t=>t.limit===3&&t.key==="feature:Font of Magic"));
});

import {catalogueIndex,lookup,equipmentLabel,packContents,stack,pack as inventoryPack} from "../src/bagRules.ts";
test("all packs have edition-specific, individually transferable contents",()=>{
 const packs=db.prepare("SELECT name,data FROM entry WHERE kind='Equipment' AND name LIKE '% Pack'").all();
 assert.equal(packs.length,15);
 for(const row of packs){
   const entry={name:row.name,...JSON.parse(row.data)};
   const contents=packContents(entry);
   assert.ok(contents.length>=7&&contents.every(c=>c.name&&c.quantity>0),entry.name);
   if(!entry.name.startsWith("Dungeoneer"))continue;
   const source=[{name:entry.name,id:"kit",edition:entry.edition}];
   const load=state=>inventoryPack(source,[],[entry],[entry],undefined,state);
   const [pack]=load({});
   const torches=pack.contents.find(c=>/^torches$/i.test(c.name));
   assert.equal(torches.quantity,10);
   assert.ok(pack.contents.some(c=>entry.edition===2014?c.name==="50 Feet of Hempen Rope"&&c.quantity===1:c.name==="Caltrops"));
   const [partial]=load({unpacked:{[torches.key]:3}});
   assert.equal(partial.contents.find(c=>c.key===torches.key).quantity,7);
   assert.deepEqual(load({discarded:{kit:1}}),[]);
 }
});
test("stack sizes include ammunition bundles and separate quivers",()=>{
 for(const name of ["20 arrows","20 x arrows","20×arrows","Arrows (20)","Arrows x20"])assert.equal(stack(name).quantity,20);
 assert.equal(stack("two handaxes").quantity,2);
 assert.equal(stack("10 feet of string").quantity,1);
 const ammo={name:"Arrows",category:"Weapons",group:"Ammunition",stats:{Amount:"20"}};
 const items=[{id:"kit",name:"a quiver of 20 arrows",edition:2014},{id:"added",name:"Arrows",edition:2024}];
 const rows=inventoryPack(items,[],[],[ammo],undefined,{discarded:{"kit:ammo":1,added:19}});
 assert.deepEqual(rows.map(i=>i.quantity),[1,19,1]);
 assert.equal(rows[2].stacked,true);
});

test("starting gear, aliases and every pack component resolve in the correct edition",()=>{
 for(const year of [2014,2024]){
   const rows=db.prepare("SELECT id,name,data FROM entry WHERE kind='Equipment' AND id LIKE ?").all(year+":%")
     .map(r=>({...JSON.parse(r.data),id:r.id,name:r.name}));
   const index=catalogueIndex(rows);
   for(const text of ["A crowbar","an CROWBAR","Crowbar"]){
     assert.equal(lookup(index,text)?.id,year+":crowbar");
     assert.equal(equipmentLabel(text,index),"Crowbar");
   }
   for(const r of rows){
     for(const part of packContents(r))assert.equal(lookup(index,part.name)?.edition,year,r.name+" / "+part.name);
     for(const alias of r.aliases??[])assert.equal(lookup(index,alias)?.id,r.id,alias);
   }
   if(year===2014){
     assert.equal(equipmentLabel("three small knives",index),"3 × Small Knife");
     assert.equal(lookup(index,"a set of rusty manacles")?.name,"Manacles");
     assert.equal(lookup(index,"A monster hunter’s pack")?.stats.Contents.includes("3 Wooden Stakes"),true);
   }
 }
});
