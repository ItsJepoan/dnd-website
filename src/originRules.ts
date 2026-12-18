import {raceBonuses,increaseText} from "./raceRules.ts";
import type {Article,Row} from "./Compendium";
import {artisan,instruments,skills,eligible} from "./classRules.ts";

import {tools} from "./backgroundRules.ts";

export type Origin={id:string;lineage?:string;picks:Record<string,string>};
export function bonusWarning(origin:number,background?:number){
  if(!background||origin===background)return "";
  return origin===2014?"Your 2014 race and 2024 background can both grant ability score increases. You can keep both.":
    "Your 2024 species and 2014 background normally grant no ability score increases. You can keep this combination.";
}
export function originFields(row:Row,articles:Article[],rows:Row[],picks:Record<string,string>={},level=1){
  const blocks=articles.flatMap(a=>a.blocks);
  const facts=Object.assign({},...articles.map(a=>a.facts));
  const modern=row.edition===2024;
  const fields:{label:string;pool:string[];count:number}[]=[];
  function add(label:string,pool:string[],count=1){
    const unique=[...new Set(pool.filter(Boolean))];
    if(unique.length&&!fields.some(f=>f.label===label))fields.push({label,pool:unique,count});
  }
  const tables=articles.flatMap(a=>Object.values(a.tables??{}));
  const dragon=tables.find(t=>/^Dragon( Color)?$/i.test(t[0][0]));
  if(dragon)add("Draconic Ancestry",dragon.slice(1).map(r=>r.join(" · ")));
  if(/small/i.test(facts.Size)&&/medium/i.test(facts.Size))add("Size",["Small","Medium"]);
  if(modern&&row.name==="Goliath")add("Giant Ancestry",blocks.map(([h])=>h).filter(h=>h.endsWith("Giant)")));
  if(blocks.some(([h])=>h==="Beasthide")&&row.name==="Shifter")add("Shifting",["Beasthide","Longtooth","Swiftstride","Wildhunt"]);
  if(row.parent==="Dwarf"&&blocks.some(([h])=>h==="Tool Proficiency"))add("Tool Proficiency",["Smith’s Tools","Brewer’s Supplies","Mason’s Tools"]);
  const has=(title:string)=>blocks.some(([h])=>h===title);
  if(has("Kobold Legacy"))add("Kobold Legacy",["Craftiness","Defiance","Draconic Sorcery"]);
  if(has("Gepettin Construction"))add("Construction",["Bisque","Marionette","Plushie"]);
  for(const name of ["Tauren","Troll"]){
    const index=blocks.findIndex(([h])=>h===name+" Lineage");
    if(index>=0)add(name+" Lineage",blocks.slice(index+1,index+4).map(([h])=>h));
  }
  if(row.name==="Custom Lineage"){
    add("Variable trait",["Darkvision · 60 ft.","Skill proficiency"]);
    if(picks["Variable trait0"]==="Skill proficiency")add("Skill proficiency",skills);
  }
  const originFeat=picks["Origin feat0"]||picks.Feat0?.split(" · ")[0];
  if(originFeat==="Skilled")add("Skilled",[...skills,...tools],3);
  if(originFeat==="Linguist")add("Feat languages",["Abyssal","Celestial","Deep Speech","Draconic","Dwarvish","Elvish","Giant","Gnomish","Goblin","Halfling","Infernal","Orc","Primordial","Sylvan","Undercommon"],3);
  if(originFeat==="Musician")add("Musician",instruments,3);
  for(const [h,s] of blocks){
    if(h==="Animal Enhancements"){
      const names=s.split("\n").slice(1).map(l=>l.split(/(?<=level\))\. /)[0]).filter(l=>l.endsWith("level)"));
      add("Animal enhancement",names.filter(l=>l.includes("1st")));
      if(level>=5)add("Level 5 enhancement",names.filter(l=>l!==picks["Animal enhancement0"]));
    }
    if(h==="Shadow Gift"||h==="Draconic Legacy"&&s.includes("legacy options"))add(h,s.split("\n").slice(1));
    if(h==="Cosmic Musician")add("Musical instrument",instruments);
    if(h==="Breadth of Knowledge"||h==="Decadent Mastery")add("Skill proficiency or tool",[...skills,...tools],h==="Breadth of Knowledge"?4:1);
    if(/^(Specialized Design|Tireless Precision|Versatility|Sharp Mind)$/.test(h)&&/tool/i.test(s))
      add("Tool Proficiency",tools,/two tool/i.test(s)?2:1);
    if(/Artisan.s (Expertise|Intuition)/.test(h)&&/choice/i.test(s))add("Artisan’s tools",artisan,h.includes("Expertise")?2:1);
    if(h==="Craftiness"&&picks["Kobold Legacy0"]!=="Craftiness")continue;
    if(/^(Kender Aptitude|Kenku Recall|Kenku Training|Craftiness|Hunter.s Instincts|Hunter.s Lore|Knowledge from a Past Life|Tireless Precision|Psychic Glamour|Versatility|Learned|Convincing|Keen Senses|Skillful|Skill Versatility \(General\)|Skills|Specialized Design|Changeling Instincts|Bestial Instincts|Primal Intuition|Natural Affinity|Nature's Intuition|Imposing Presence|Reveler|Ancestral Legacy|Skill Versatility)$/.test(h)&&/choice|choose| or /i.test(s)&&/skill/i.test(s)){
      const listed=skills.filter(k=>s.includes(k));
      add(h==="Convincing"?"Skill proficiency · Convincing":"Skill proficiency",listed.length>1?listed:skills,/\btwo\b|2 skills/i.test(s)?2:1);
    }
  }
  if(modern&&row.name==="Human"){
    add("Skill proficiency",skills);
    add("Origin feat",rows.filter(r=>r.section==="Feats"&&r.topic==="Origin").map(r=>r.name));
  }
  if(row.name==="Variant Human"||row.name==="Custom Lineage")add("Feat",rows.filter(r=>r.section==="Feats"&&eligible(r,1,[],{},false,false)).map(r=>r.name+" · "+r.source));
  if(!modern){
    const abilities=["Strength","Dexterity","Constitution","Intelligence","Wisdom","Charisma"];
    const own=increaseText(articles[articles.length-1]);
    const inherited=articles.length>1?increaseText(articles[0]):"";
    const bonus=raceBonuses(row,own,inherited);
    if(bonus.choiceTwo)
      add("Ability +1",abilities.filter(a=>!bonus.halfElf||a!=="Charisma"),2);
    else if(/other than Constitution/i.test(own))add("+2 ability",abilities.filter(a=>a!=="Constitution"));
    else if(/Either Intelligence or Charisma/i.test(own))add("+1 ability",["Intelligence","Charisma"]);
    else if(bonus.flexibleChoice){
      add("Ability increases",/three different/i.test(own+inherited)?["+2 / +1","+1 / +1 / +1"]:["+2 / +1"]);
      if(picks["Ability increases0"]==="+2 / +1"){
        add("+2 ability",abilities);
        add("+1 ability",abilities.filter(a=>a!==picks["+2 ability0"]));
      }else if(picks["Ability increases0"]==="+1 / +1 / +1")add("Ability +1",abilities,3);
    }else if(row.name==="Custom Lineage")add("+2 ability",abilities);
    else if(/^[A-Z]{3} \+2, Choice/.test(facts.Abilities))
      add("+1 ability",abilities.filter(a=>!facts.Abilities.startsWith(a.slice(0,3).toUpperCase())));
    else if(row.name==="Changeling"&&row.source==="UA")add("+1 ability",["Dexterity","Intelligence"]);
  }
  const languages="Common Sign Language|Draconic|Dwarvish|Elvish|Giant|Gnomish|Goblin|Halfling|Orc".split("|");
  const languageText=articles.map(a=>a.facts.Languages||a.blocks.find(([h])=>h==="Languages")?.[1]||"").join(" ");
  const n=modern?2:/two.*choice|2 of your choice/i.test(languageText)?2:
    /choice/i.test(languageText)||row.source==="MPMM"||blocks.some(([h])=>h==="Extra Language")?1:0;
  if(row.name==="Simic Hybrid")add("Languages",["Elvish","Vedalken"]);
  else if(row.name==="Bearfolk"&&blocks.some(([,s])=>s.includes("Northern or Umbral")))add("Languages",["Northern","Umbral"]);
  else if(row.name==="Spiritfarer Erina")add("Languages",["Common","Elvish","Sylvan"]);
  else if(n){
    if(!modern)languages.splice(0,1,"Abyssal","Celestial","Deep Speech","Infernal","Primordial","Sylvan","Undercommon");
    add("Languages",languages.sort(),n);
  }
  return fields;
}
