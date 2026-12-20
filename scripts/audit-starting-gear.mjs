// Run from the repository root with Node's TypeScript support.
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
import {classEquipment,backgroundEquipment,kit} from "../src/equipment.ts";
import {backgroundFields} from "../src/backgroundRules.ts";
import {catalogueIndex,money,lookup,packContents} from "../src/bagRules.ts";

const db=new DatabaseSync(":memory:");
const dir="database/content/migrations/";
for(const file of readdirSync(dir).filter(x=>x.endsWith(".sql")).sort())db.exec(readFileSync(dir+file,"utf8"));
const rows=db.prepare("SELECT * FROM article").all();
const gear=db.prepare("SELECT * FROM entry WHERE kind IN ('Equipment','Gaming set')").all().map(r=>({name:r.name,id:r.id,...JSON.parse(r.data)}));
db.close();
const csv=["Edition,Item,Sources,Category"];
for(const edition of [2014,2024]){
 const index=catalogueIndex(gear.filter(i=>i.id.startsWith(edition+":")));
 const missing=new Map();
 for(const entry of new Set(index.values()))for(const {name} of packContents(entry)){
  if(!lookup(index,name))missing.set(name.toLowerCase(),{name,sources:new Set([entry.name])});
 }
 for(const row of rows.filter(r=>r.edition===edition)){
  const data=JSON.parse(row.detail),text=kit(data);
  if(!text)continue;
  const fromClass=row.section==="Classes",background=row.section==="Backgrounds";
  if(!fromClass&&!background&&!/^(Species|Races|Subraces)$/.test(row.section))continue;
  const source=row.section+" · "+row.name+" ("+row.source+")";
  function check(raw){
   const {item}=money(raw);
   if(!item||lookup(index,item)||item.includes("(choose in Class Traits)"))return;
   const name=item.replace(/^(?:an? |one )/i,"").replaceAll("’","'");
   const key=name.toLowerCase();
   if(!missing.has(key))missing.set(key,{name,sources:new Set()});
   missing.get(key).sources.add(source);
  }
  if(!fromClass&&!background){check(text);continue}
  // Follow each newly available choice (including alternate packs) without
  // generating a Cartesian product of unrelated tool and weapon selections.
  const queue=[{}],seen=new Set();
  for(const picks of queue){
   const {items,choices}=fromClass?classEquipment(text,picks,{},edition):{
    items:backgroundEquipment(row,text,picks),
    choices:backgroundFields(row,data,rows,picks).filter(x=>/equipment|tool|instrument|weapon|focus|gaming/i.test(x.label))
      .map(x=>({key:x.label+"0",options:x.pool}))
   };
   const next=choices.find(x=>x.options.length&&!x.options.includes(picks[x.key]));
   if(!next){items.forEach(check);continue}
   for(const [i,v] of next.options.entries()){
    const k=JSON.stringify([next.key,v]);
    if(i===0||!seen.has(k))queue.push({...picks,[next.key]:v});
    seen.add(k);
   }
  }
 }
 for(const {name,sources} of [...missing.values()].sort((a,b)=>a.name.localeCompare(b.name))){
  csv.push([edition,name,[...sources].sort().join(" / "),""].map(s=>'"'+String(s).replaceAll('"','""')+'"').join(","));
 }
 console.log(edition,missing.size);
}
writeFileSync(process.argv[2]??"equipment-unmatched.csv","\ufeff"+csv.join("\r\n")+"\r\n");
