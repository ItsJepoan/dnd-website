import type {Row} from "./Compendium";
import type {Draft} from "./Creator";
import {createContext} from "react";

export const abilityNames=["Strength","Dexterity","Constitution","Intelligence","Wisdom","Charisma"];
export const byAbility:Record<string,string[]>={
  STR:["Athletics"],DEX:["Acrobatics","Sleight of Hand","Stealth"],CON:[],
  INT:["Arcana","History","Investigation","Nature","Religion"],
  WIS:["Animal Handling","Insight","Medicine","Perception","Survival"],
  CHA:["Deception","Intimidation","Performance","Persuasion"]
};
export const skillCode=(name:string)=>Object.keys(byAbility).find(k=>byAbility[k].includes(name));
const skills=Object.values(byAbility).flat();
import {raceParent as parent,raceBonuses} from "./raceRules.ts";
export function boosts(row:Row,rows:Row[],ability:string){
  if(row.section==="Species"&&row.edition===2024||row.section==="Backgrounds"&&row.edition===2014)return false;
  if(row.section==="Species"&&row.parent){
    const bonus=raceBonuses(row,row.increases,parent(row,rows)?.increases);
    const key=ability.slice(0,3).toUpperCase();
    return !!(bonus.base[key]||bonus.child[key]||bonus.choiceTwo||bonus.flexibleChoice||/choice/i.test(row.increases??""));
  }
  const text=row.increases??"";
  return new RegExp("\\b("+ability+"|"+ability.slice(0,3)+")\\b","i").test(text)||
    /three different scores|^Your ability scores each increase by 1|choice/i.test(text)||["Variant Human","Custom Lineage"].includes(row.name);
}
export function fixedSkills(text:string){
  const fixed=/choose|choice|any/i.test(text)?text.split(/,| and one /)[0]:text;
  return skills.filter(s=>fixed===s||(!/choose|choice|any/i.test(fixed)&&fixed.includes(s)));
}
export function grantedSkills(blocks:[string,string][],level=20){
  return blocks.flatMap(([title,body])=>{
    if(Number(title.match(/^Level (\d+)/)?.[1]??0)>level)return [];
    return body.split(/[.!?]/).flatMap(sentence=>{
      if(!/proficien(?:t|cy) (?:in|with)/i.test(sentence)||/choice|choose| or |as if|considered|already proficient/i.test(sentence))return [];
      return skills.filter(s=>new RegExp("\\b"+s+"\\b").test(sentence));
    });
  });
}
export const Known=createContext(new Map<string,string>());
export function knownOptions(draft:Partial<Draft>,rows:Row[]){
  const known=new Map<string,string>();
  function record(name:string,source:string){if(!known.has(name))known.set(name,source)}
  function grants(row?:Row,level?:number){
    if(row?.grants)for(const skill of grantedSkills(JSON.parse(row.grants),level))record(skill,row.name);
  }
  function choices(picks:Record<string,string>,source:string){
    for(const [k,v] of Object.entries(picks)){
      if(!v||/expertise/i.test(k))continue;
      if(skillCode(v)||/language/i.test(k))record(v,/Skilled|Feat language/i.test(k)?"Feat · "+source:source);
      if(/feat/i.test(k))grants(rows.find(r=>r.section==="Feats"&&(r.id===v||r.name===v.split(" · ")[0])));
    }
  }
  for(const entry of [draft.origin,draft.background]){
    const row=rows.find(r=>r.id===entry?.id);
    if(!entry||!row)continue;
    for(const r of [row,parent(row,rows)]){
      if(!r)continue;
      grants(r);
      for(const s of fixedSkills(r.fixedSkills??""))record(s,r.name);
      const text=(r.fixedLanguages??"").split(/[.(]| and one | or one |, (?:1|2) of your choice/i)[0];
      if(!/choose|choice| or |any standard/i.test(text))for(const l of text.match(/\b(Common|Draconic|Dwarvish|Dwarven|Elvish|Elven|Giant|Gnomish|Goblin|Halfling|Orc|Abyssal|Celestial|Deep Speech|Infernal|Primordial|Sylvan|Undercommon|Minotaur|Vedalken|Kraul|Loxodon|Umbral|Netherese)\b/gi)??[]){
        const lang=l.replace(/elven/i,"Elvish").replace(/dwarven/i,"Dwarvish");
        record(lang[0].toUpperCase()+lang.slice(1),r.name);
      }
    }
    choices(entry.picks,row.name);
  }
  for(const {id,training} of [{id:draft.classId,training:draft.training},...draft.extra??[]]){
    if(!training)continue;
    const source=rows.find(r=>r.id===id)?.name??"Class";
    choices(training.picks,source);
    const sub=rows.find(r=>r.id===Object.entries(training.picks).find(([k])=>k.endsWith(":Subclass"))?.[1]);
    grants(sub,training.level);
    if(sub&&training.specialization?.id===sub.id)choices(training.specialization.picks,sub.name);
  }
  return known;
}
