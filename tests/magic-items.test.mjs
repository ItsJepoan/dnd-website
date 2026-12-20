import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {attackNote,resolveMagic,relics,itemSpells,protect,empower,variants,recover} from "../src/magicRules.ts";

const db=new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("../database/content/migrations/0021_magic_items_2014.sql",import.meta.url),"utf8"));
db.exec(readFileSync(new URL("../database/content/migrations/0022_magic_items_high_2014.sql",import.meta.url),"utf8"));
db.exec(readFileSync(new URL("../database/content/migrations/0023_magic_item_descriptions.sql",import.meta.url),"utf8"));
const all=db.prepare("SELECT detail FROM magic_item").all().map(row=>JSON.parse(row.detail));
db.exec(readFileSync(new URL("../database/content/migrations/0025_magic_items_2024.sql",import.meta.url),"utf8"));
const modern=db.prepare("SELECT detail FROM magic_item WHERE id LIKE '2024:%'").all().map(row=>JSON.parse(row.detail));
const guides=db.prepare("SELECT detail FROM magic_guide").all();
db.close();
test("2024 catalogue preserves separate edition rules",()=>{
 assert.equal(modern.length,570);
 assert.equal(guides.length,3);
 for(const x of modern){
  assert.ok(x.body.length&&x.source&&x.price,x.name);
  for(const s of x.spells)assert.ok(s.cost<=x.charges,x.name);
 }
 const both=all.concat(modern),staff={name:"Staff of the Woodlands"};
 assert.equal(resolveMagic(both,staff,2014).charges,10);
 assert.equal(resolveMagic(both,staff,2024).charges,6);
 assert.equal(resolveMagic(both,{...staff,edition:2014},2024).charges,10);
});
const get=name=>all.find(x=>x.name===name);
test("2014 document index and grants",()=>{
 assert.equal(all.length,912);
 assert.equal(new Set(all.map(x=>x.type)).size,9);
 assert.deepEqual(["Common","Uncommon","Rare","Very Rare","Legendary","Artifact","Unique","???"].map(r=>all.filter(x=>x.rarity===r).length),[94,201,245,183,136,43,3,7]);
 for(const x of all){
  assert.ok(x.body.length&&x.source,x.name);
  for(const s of x.spells)assert.ok(s.cost<=x.charges,x.name);
 }
 assert.equal(variants(get("Instrument of the Bards")).length,3);
 assert.equal(variants(get("Guild Signet")).length,10);
 assert.equal(get("Shield +2").rarity,"Rare");
});
test("inventory matching respects editions, identity, ambiguity and removal",()=>{
 const item={id:"test",name:"+1 Plate Armor",description:"",type:"Armor"};
 assert.equal(resolveMagic(all,item,2014).name,"Armor +1");
 assert.equal(resolveMagic(all,{...item,edition:2024},2014),undefined);
 assert.equal(resolveMagic(all,{...item,name:"Spell Scroll"},2014),undefined);
 assert.equal(resolveMagic(all,{...item,name:"Spell Scroll",type:"Rare"},2014).rarity,"Rare");
 assert.equal(relics(all,{items:[item],armor:item.id},2014)[0].active,true);
 assert.equal(relics(all,{items:[item]},2014,["test"]).length,0);
});
test("two staves spend independently, with shared charges per staff",()=>{
 const [one,two]=relics(all,{items:["a","b"].map(id=>({id,name:"Staff of Defense",active:true}))},2014);
 const [mage,shield]=itemSpells(one);
 assert.equal(mage.cost,1);
 assert.equal(shield.cost,2);
 assert.equal(mage.limit,10);
 assert.equal(mage.key,shield.key);
 assert.notEqual(mage.key,itemSpells(two)[0].key);
 assert.equal(recover(one.data,()=>3),7);
 assert.equal(recover(get("Potion of Healing"),()=>4),0);
});
test("magic ability floors, saves, skills and unarmored defense",()=>{
 const stats=[{code:"STR",base:10,total:10,bonuses:[]}];
 empower(stats,new Set(["Gauntlets of Ogre Power"]));
 assert.equal(stats[0].modifier,4);
 const ac={value:12,text:"Unarmored"};
 const result={groups:[{save:1,skills:[{name:"Perception",extras:{},value:2,passive:12}]}],initiative:0};
 protect(ac,result,new Set(["Cloak of Protection","Stone of Good Luck (Luckstone)","Bracers of Defense"]));
 assert.equal(ac.value,15);
 assert.equal(result.groups[0].save,3);
 assert.equal(result.groups[0].skills[0].passive,13);
});
test("higher tiers preserve the earlier enchantments and grant the correct spells",()=>{
 const legacy={name:"Belt of Giant Strength",description:"",type:"Very Rare"};
 const belt=resolveMagic(all,legacy,2014);
 assert.equal(belt.rarity,"Very Rare");
 assert.equal(variants(belt).length,2);
 assert.equal(resolveMagic(all,{...legacy,type:"Rare"},2014).rarity,"Rare");
 assert.equal(resolveMagic(all,{...legacy,name:"Shield +3"},2014).id.startsWith("2014:very-rare:"),true);
 assert.equal(get("Staff of Power").spells.find(x=>x.name==="Fireball").cost,5);
 assert.equal(get("Staff of the Magi").charges,50);
 assert.equal(get("Ring of Three Wishes").charges,3);
 assert.equal(get("Wand of Orcus").spells.length,6);
 assert.equal(get("Gnomengarde Grenade").rarity,"Unique");
 assert.equal(get("Yester Hill Axe").rarity,"???");
});
test("supplied rules replace all eleven summaries and retain the original catalogue IDs",()=>{
 assert.ok(all.every(x=>x.subtitle&&!x.link&&x.body.length));
 assert.equal(get("Robe of Useful Items").body.at(-1).length,14);
 assert.equal(get("Dodecahedron of Doom").body.at(-1).length,7);
 assert.deepEqual(get("Crown Of Whirling Comets").spells,[{name:"Ice Storm",cost:3}]);
 const mace=get("Nightbringer");
 assert.equal(mace.charges,6);
 assert.equal(recover(mace,()=>5),5);
 assert.equal(attackNote({active:true,data:mace},mace.name,new Set()),"Nightbringer · +3 attack & damage · +4d4 radiant");
 assert.equal(get("Keycharm").spells.length,0);
 assert.equal(get("Potion of Supreme Healing").body.at(-1).at(-1)[2],"10d4 + 20");
});
