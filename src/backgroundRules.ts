import type {Article,Row} from "./Compendium";
import {artisan,instruments,skills} from "./classRules.ts";

const games=["Dice Set","Dragonchess Set","Playing Card Set","Three-Dragon Ante Set"];
const exotic=["Draconic","Abyssal","Celestial","Deep Speech","Infernal","Primordial","Sylvan","Undercommon"];
const languages=["Dwarvish","Elvish","Giant","Gnomish","Goblin","Halfling","Orc",...exotic];
export const tools=[...artisan,...games,...instruments,"Disguise Kit","Forgery Kit","Herbalism Kit","Navigator’s Tools","Poisoner’s Kit","Thieves’ Tools","Vehicles (land)","Vehicles (water)"];
const equipment:Record<string,string[][]>={
  Acolyte:[["Prayer book","Prayer wheel"]],
  Athlete:[["Bronze discus","Leather ball"],["Lucky charm","Past trophy"]],
  Charlatan:[["Ten bottles of colored liquid","Weighted dice","Marked cards","False signet ring"]],
  Entertainer:[["Love letter","Lock of hair","Trinket"]],
  Fisher:[["Fishing lure","Wading boots"]],
  "Gate Warden":[["Ink pen","Quill"]],
  "Giant Foundling":[["Small stone","Sprig"]],
  "Golgari Agent":[["Pet beetle","Pet spider"]],
  "Prismari Student":[["Artisan’s tools","Musical instrument"]],
  Smuggler:[["Leather vest","Leather boots"]],
  Soldier:[["Dagger","Broken blade","Piece of a banner"],["Bone dice","Deck of cards"]],
  "Uthgardt Tribe Member":[["Totemic token","Tattoos"]],
  Gladiator:[["Musical instrument","Unusual weapon"],["Love letter","Lock of hair","Trinket"]],
  "Guild Merchant":[["Artisan’s tools","Mule and cart"]],
  "Waterdhavian Noble":[["Signet ring","Brooch"],["Zzar","Wine"]],
  "Witchlight Hand":[["Carnival uniform","Costume"]],
  "Earthspur Miner":[["Shovel","Miner’s pick"]],
  Harborfolk:[["Dice Set","Playing Card Set","Three-Dragon Ante Set"]],
  "Gate Urchin":[["Military jacket","Cap","Scarf"]],
  Vizier:[["Artisan’s tools","Musical instrument"]]
};

export function backgroundFields(row:Row,data:Article,rows:Row[],picks:Record<string,string>){
  const {name,edition}=row;
  const {Skills="",Tools="",Languages="",Abilities="",Feat=""}=data.facts;
  const fields:{label:string;pool:string[];count:number}[]=[];
  function add(label:string,pool:string[],count=1){
    const choices=[...new Set(pool.filter(Boolean))];
    if(choices.length)fields.push({label,pool:choices,count});
  }
  const scores=Abilities.match(/Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma/g)??[];
  if(scores.length===3){
    add("Ability increases",["+2 / +1","+1 / +1 / +1"]);
    if(picks["Ability increases0"]==="+2 / +1"){
      add("+2 ability",scores);
      add("+1 ability",scores.filter(s=>s!==picks["+2 ability0"]));
    }
  }
  if(/choose|choice|any|one from/i.test(Skills)){
    const listed=skills.filter(s=>Skills.includes(s)&&!Skills.startsWith(s+", plus"));
    const pool=name==="Faction Agent"?skills.filter(s=>!["Insight","Acrobatics","Athletics","Sleight of Hand","Stealth"].includes(s)):
      listed.length>1?listed:skills.filter(s=>!listed.includes(s));
    add("Skill proficiency",pool,/two|choose 2/i.test(Skills)?2:1);
  }
  let toolText=Tools;
  if(/House Tool Proficiencies/i.test(Tools)){
    add("House",data.blocks.find(([h])=>h==="House Tool Proficiencies")?.[1].split("\n").slice(1)??[]);
    toolText=picks.House0||"";
  }
  if(name==="Dragon Casualty"){
    const table=Object.values(data.tables??{}).find(t=>t[0].includes("Tool Proficiency"));
    add("Occupation",table?.slice(1).map(l=>l.slice(1).join(" · "))??[]);
    toolText=picks.Occupation0||"";
  }
  const pool:string[]=[];
  if(/Alchemist.* or Herbalism/i.test(toolText))pool.push("Alchemist’s Supplies","Herbalism Kit");
  if(/gaming set or vehicles/i.test(toolText))pool.push("Vehicles (land)");
  if(/gaming set/i.test(toolText))pool.push(...games);
  if(/artisan.*(?: and |, )one (?:type of )?musical instrument/i.test(toolText))add("Musical instrument",instruments);
  else if(/musical instrument/i.test(toolText))pool.push(...instruments);
  if(/artisan/i.test(toolText))pool.push(...artisan);
  if(/navigator.*tools/i.test(toolText)&&/ or /i.test(toolText))pool.push("Navigator’s Tools");
  if(/cartographer.* or /i.test(toolText))pool.push("Cartographer’s Tools");
  if(/disguise kit or/i.test(toolText))pool.push("Disguise Kit");
  if(name==="Urban Bounty Hunter")pool.push("Thieves’ Tools");
  if(name==="Guild Merchant")pool.push("Additional language");
  if(pool.length)add(/gaming set/i.test(toolText)&&pool.length===games.length?"Gaming set":"Tool proficiency",pool,/choose two/i.test(toolText)?2:1);
  if(name==="Custom Background"){
    add("Tools or languages",[...tools,...languages],2);
    add("Feature",data.blocks.slice(1).map(([h])=>h));
  }else if(/choi|any|choose|choos|one racial/i.test(Languages)){
    const specific=[...languages,"Kraul","Vedalken","Loxodon","Minotaur"].filter(l=>Languages.includes(l));
    if(Languages==="Any Standard")add("Languages",languages.filter(l=>!exotic.includes(l)));
    else if(/exotic language/i.test(Languages)){
      add("Exotic language",exotic);
      add("Languages",languages.filter(l=>l!==picks["Exotic language0"]));
    }else add("Languages",/^(choose one of|one of your choice of)/i.test(Languages)?specific:languages.filter(l=>!Languages.startsWith(l+" and")),/two|any 2/i.test(Languages)?2:1);
  }
  if(picks["Tool proficiency0"]==="Additional language")add("Extra language",languages.filter(l=>l!==picks.Languages0));
  if(/Dark Gift/i.test(Feat)){
    const gifts=rows.filter(r=>r.section==="Feats"&&r.source==="RHW"&&r.topic==="Feats").map(r=>r.name);
    add("Granted feat",[...(Feat.includes(" or ")?[Feat.split(" or ")[0]]:[]),...gifts]);
  }else if(Feat.includes(", "))add("Granted feat",Feat.split(", "));
  if((picks["Granted feat0"]||Feat)==="Skilled")add("Skilled",[...skills.filter(s=>!Skills.includes(s)),...tools],3);
  if((picks["Granted feat0"]||Feat)==="Musician")add("Musician",instruments.filter(s=>s!==picks["Tool proficiency0"]),3);
  const kit=data.blocks.find(([h])=>h==="Starting equipment")?.[1]||"";
  if(edition===2024){
    add("Starting equipment",kit.split("\n").filter(l=>/^[AB] ·/.test(l)).map(l=>l.startsWith("A")?"A · Equipment pack":l));
    if(picks["Starting equipment0"]?.startsWith("A")&&/Crystal or Wand/.test(kit))add("Arcane focus",["Crystal","Wand"]);
  }else{
    (equipment[name]??[]).forEach((items,i)=>add("Equipment choice "+(i+1),items));
    if(/Choice \d+A/.test(kit)){
      const choices=kit.split("\n").filter(l=>l.startsWith("Choice "));
      for(const group of new Set(choices.map(l=>l.match(/\d+/)?.[0])))if(group)add("Equipment "+group,choices.filter(l=>l.startsWith("Choice "+group)));
    }
  }
  return fields;
}
