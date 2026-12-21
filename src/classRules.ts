import {featureDescriptions} from "./featureDescriptions.ts";
import {fixedSkills,grantedSkills} from "./proficiencies.ts";
import {weaponNames} from "./weapons.ts";
import {gains,keyName} from "./multiclass.ts";
import type { Article, Row } from "./Compendium";

export type ClassDraft = {specialization?:{id:string;picks:Record<string,string>};level:number; picks:Record<string,string>};
export type Rules = {edition:2014|2024|"mixed";noUA:boolean};
export function allowed(row:Row,rules:Rules){
  return (rules.edition==="mixed"||rules.edition===row.edition)&&(!rules.noUA||!["UA","UA24"].includes(row.source));
}
export type Option = {id:string;name:string;detail?:string;title?:string};
export type Field = {key:string;label:string;options:Option[];blocked?:Option[];later?:boolean};
export type Feature = {level:number;name:string;body:string;fields:Field[]};
export const skills="Acrobatics|Animal Handling|Arcana|Athletics|Deception|History|Insight|Intimidation|Investigation|Medicine|Nature|Perception|Performance|Persuasion|Religion|Sleight of Hand|Stealth|Survival".split("|");
export const instruments="Bagpipes|Drum|Dulcimer|Flute|Horn|Lute|Lyre|Pan Flute|Shawm|Viol".split("|");
export const artisan="Alchemist’s Supplies|Brewer’s Supplies|Calligrapher’s Supplies|Carpenter’s Tools|Cartographer’s Tools|Cobbler’s Tools|Cook’s Utensils|Glassblower’s Tools|Jeweler’s Tools|Leatherworker’s Tools|Mason’s Tools|Painter’s Supplies|Potter’s Tools|Smith’s Tools|Tinker’s Tools|Weaver’s Tools|Woodcarver’s Tools".split("|");
const abilities="Strength Dexterity Constitution Intelligence Wisdom Charisma".split(" ");
const options=(names:string[])=>names.map(name=>({id:name,name}));
const subclass2014:Record<string,number>={Cleric:1,Warlock:1,Sorcerer:1,Druid:2,Wizard:2};
const styleLists:Record<string,string[]>={
  Fighter:["Archery","Defense","Dueling","Great Weapon Fighting","Protection","Two-Weapon Fighting"],
  Ranger:["Archery","Defense","Dueling","Two-Weapon Fighting"],
  Paladin:["Defense","Dueling","Great Weapon Fighting","Protection"],
  "Blood Hunter":["Archery","Dueling","Great Weapon Fighting","Two-Weapon Fighting"]
};

export function eligible(feat:Row, level:number, previous:string[], facts:Article["facts"], caster:boolean,style:boolean){
  if(!feat.featFacts||feat.name==="Ability Score Improvement")return false;
  const f=JSON.parse(feat.featFacts);
  if(previous.includes(feat.name)&&f.Repeatable!=="Yes")return false;
  // 2014 boons are DM awards, never ordinary improvement picks.
  if(feat.topic==="Epic boon"&&(feat.edition===2014||level<19))return false;
  if(feat.name==="Boon of Spell Recall"&&!caster)return false;
  if(["Boon of Siberys","Potent Dragonmark"].includes(feat.name)&&!previous.some(n=>n.startsWith("Mark of ")))return false;
  if(feat.topic==="Fighting style"&&!style)return false;
  if(/ style$/.test(feat.topic)&&feat.topic!=="Fighting style")return false;
  if(feat.edition===2024&&feat.topic==="Feats")return false;
  if(feat.topic==="Dragonmark"&&previous.some(n=>/^(Mark of |Aberrant Dragonmark)/.test(n)))return false;
  const armor=facts.Armor||"";
  const heavy=/heavy|all armor/i.test(armor)||previous.includes("Heavily Armored");
  const medium=heavy||/medium/i.test(armor)||previous.includes("Moderately Armored");
  const light=medium||/light/i.test(armor)||previous.includes("Lightly Armored");
  if(feat.name==="Heavy Armor Master"&&!heavy)return false;
  if(["Heavily Armored","Medium Armor Master"].includes(feat.name)&&!medium)return false;
  if(feat.name==="Moderately Armored"&&!light)return false;
  if(feat.name==="Shield Master"&&feat.edition===2024&&!/shield/i.test(armor)&&!previous.includes("Lightly Armored"))return false;
  if(feat.name==="Fighting Initiate"&&!/martial/i.test(facts.Weapons||""))return false;
  if(["Eldritch Adept","Metamagic Adept","War Caster","Spell Sniper","Elemental Adept","Cartomancer","Rune Shaper"].includes(feat.name)&&!caster)return false;
  if(feat.name==="Cartomancer"&&level<4)return false;
  // Unknown prerequisites (including scores and origin) must wait for later steps.
  return (f["Prerequisite tags"]||"").split(" · ").every((tag:string)=>{
    const min=tag.match(/^Level (\d+)\+$/);
    if(min)return level>=Number(min[1]);
    return !tag||(tag==="Spellcasting"&&caster)||previous.some(n=>n.toLowerCase()===tag.toLowerCase());
  });
}

export function classPlan(row:Row,article:Article,rows:Row[],draft:ClassDraft,rules:Rules,proficiencies:string[]=[],bonusSkills:string[]=[],secondary=false,at:number[]=[],knownExpert:string[]=[]){
  const {name,edition}=row, modern=edition===2024;
  const sources=rows.filter(r=>allowed(r,rules)&&(r.section==="Feats"||r.section==="Subclasses"))
    .map(r=>rules.edition==="mixed"&&!r.title.includes(String(r.edition))?{...r,title:r.title+" ("+r.edition+")"}:r)
    .sort((a,b)=>b.edition-a.edition);
  const feats=sources.filter(r=>r.section==="Feats");
  const subclassLevel=modern?3:subclass2014[name]??3;
  const features:Feature[]=[];
  const picks:ClassDraft["picks"]={};
  const trained:string[]=[...new Set(proficiencies)],expert:string[]=[...knownExpert],prior:string[]=[];
  const rites:string[]=[],curses:string[]=[];
  const {facts,progression}=article;
  const value=(level:number,title:string)=>Number(progression?.values[level-1]?.[progression.titles.indexOf(title)])||0;
  function feature(level:number,name:string,body=""){
    const fields:Field[]=[];
    features.push({level,name,body,fields});
    return (label:string,options:Option[],later=false,blocked:Option[]=[])=>{
      const key=level+":"+label;
      const choice=options.find(o=>o.id===draft.picks[key]);
      if(choice)picks[key]=choice.id;
      fields.push({key,label,options,later,blocked});
      return choice;
    };
  }
  function multiple(add:ReturnType<typeof feature>,label:string,count:number,pool:string[],used:string[]=[],later=false){
    for(let i=1;i<=count;i++){
      const choice=add(label+" "+i,options(pool.filter(s=>!used.includes(s))),later,options(pool.filter(s=>used.includes(s))));
      if(choice)used.push(choice.name);
    }
  }
  const core=feature(1,"Core "+name+" Traits",secondary?gains(name,modern):[facts.Tools&&facts.Tools!=="None"?"Tools · "+facts.Tools:"", "Skills · "+facts["Skill choices"],"Saving throws · "+facts["Saving throws"]].filter(Boolean).join("\n"));
  if(name==="Bard")multiple(core,"Musical instrument",secondary?1:3,instruments);
  if(name==="Blood Hunter")core("Hemocraft ability",options(["Intelligence","Wisdom (DM permission)"]));
  if(!secondary&&name==="Monk")multiple(core,"Tool or instrument",1,[...artisan,...instruments]);
  if(!secondary&&name==="Artificer")multiple(core,"Artisan’s tools",1,artisan.filter(s=>s!=="Tinker’s Tools"));
  const skillText=facts["Skill choices"];
  const count=secondary?(modern&&name==="Artificer"||["Bard","Rogue","Ranger"].includes(keyName(name))?1:0):/four|4/i.test(skillText)?4:/three|3/i.test(skillText)?3:2;
  multiple(core,"Skill proficiency",count,skills.filter(s=>/any/i.test(skillText)||skillText.includes(s)),trained);
  const blocks=article.blocks.flatMap(([heading,body])=>{
    const match=heading.match(/^Levels? ([\d, ]+) · (.+)$/);
    return match?[{levels:match[1].split(",").map(Number),title:match[2],body}]:[];
  });
  const subclasses=sources.filter(r=>r.section==="Subclasses"&&r.topic===name);
  let mastery=0;
  const mastered:string[]=[],metamagic:string[]=[];
  const languages="Common Sign Language|Draconic|Dwarvish|Elvish|Giant|Gnomish|Goblin|Halfling|Orc|Abyssal|Celestial|Deep Speech|Infernal|Primordial|Sylvan|Undercommon".split("|");
  const spoken:string[]=[],plans:string[]=[],invocations:string[]=[],enemies:string[]=[],terrain:string[]=[];
  for(let level=1;level<=draft.level;level++){
    if(level===subclassLevel){
      const add=feature(level,name+" Subclass",draft.level>=3?"Subclass-specific choices follow in Step 5.":"Subclass traits open at level 3.");
      add("Subclass",subclasses);
    }
    for(const {levels,title,body} of blocks){
      if(!levels.includes(level))continue;
      if(level===subclassLevel&&/Subclass|Bard College|Divine Domain|Otherworldly Patron|Sorcerous Origin|Druid Circle|Arcane Tradition|Martial Archetype|Primal Path|Monastic Tradition|Sacred Oath|Ranger Archetype|Roguish Archetype|Artificer Specialist|Blood Hunter Order|Ranger Conclave/i.test(title))continue;
      const add=feature(level,title,body);
      if(title==="Crimson Rite"){
        const choices=article.blocks.find(([h])=>h==="Crimson Rites")?.[1].split("\n")
          .filter(line=>level>=14||!line.includes("Prerequisite")).map(line=>line.split(".")[0])??[];
        multiple(add,"Rite",1,choices,rites);
      }
      if(title.startsWith("Primal Knowledge")){
        const choice=add("Additional proficiency",options(skills.filter(s=>skillText.includes(s)&&!trained.includes(s))),!modern,options(skills.filter(s=>skillText.includes(s)&&trained.includes(s))));
        if(choice)trained.push(choice.name);
      }
      if(title==="Blessed Strikes")add(title,options(["Divine Strike","Potent Spellcasting"]));
      if(title==="Elemental Fury")add(title,options(["Primal Strike","Potent Spellcasting"]));
      if(modern&&title==="Thieves' Cant")multiple(add,"Language",1,languages,spoken);
      if(modern&&title==="Deft Explorer")multiple(add,"Language",2,languages,spoken);
      if(!modern&&title==="Natural Explorer"&&name==="Ranger")
        multiple(add,"Favored terrain",1,["Arctic","Coast","Desert","Forest","Grassland","Mountain","Swamp","Underdark"],terrain);
      if(!modern&&title==="Favored Enemy"){
        const pool=name==="Ranger, Revised"?["Beasts","Fey","Humanoids","Monstrosities","Undead"]:
          "Aberrations|Beasts|Celestials|Constructs|Dragons|Elementals|Fey|Fiends|Giants|Monstrosities|Oozes|Plants|Undead|Two humanoid races".split("|");
        multiple(add,"Favored enemy",1,pool,enemies);
        multiple(add,"Language",1,languages,spoken,true);
      }
      if(title==="Expertise"||title==="Scholar"||(modern&&title==="Deft Explorer")){
        const proficient=[...new Set([...trained,...bonusSkills])];
        const pool=title==="Scholar"?proficient.filter(s=>/^(Arcana|History|Investigation|Medicine|Nature|Religion)$/.test(s)):proficient;
        if(!modern&&name==="Rogue")pool.push("Thieves’ Tools");
        multiple(add,"Expertise",title==="Expertise"?2:1,pool,expert,true);
      }
      if(title==="Ability Score Improvement"||title==="Epic Boon"){
        const caster=blocks.some(b=>/^(Spellcasting|Pact Magic)$/.test(b.title)&&b.levels[0]<=level);
        const style=modern&&blocks.some(b=>b.title==="Fighting Style"&&b.levels[0]<=level);
        const pool=feats.filter(f=>eligible(f,at[level-1]??level,prior,facts,caster,style));
        const choice=add("Improvement or feat",[{id:"asi",name:"Ability Score Improvement",detail:"Increase one score by 2 or two different scores by 1, up to 20."},...pool.sort((a,b)=>Number(b.topic==="Epic boon")-Number(a.topic==="Epic boon"))]);
        if(choice?.id==="asi"){
          const mode=add("Increase",options(["One ability by 2","Two abilities by 1"]));
          if(mode)multiple(add,"Ability",mode.name.startsWith("One")?1:2,abilities);
        }else if(choice){
          prior.push(choice.name);
          const feat=pool.find(f=>f.id===choice.id)!;
          const bonus=JSON.parse(feat.featFacts!)["Ability options"];
          if(bonus){
            const valid=abilities.filter(a=>bonus.includes(a.slice(0,3).toUpperCase()));
            if(valid.length)multiple(add,"Ability bonus",1,valid);
          }
          if(choice.name==="Linguist")multiple(add,"Feat language",3,languages,spoken);
          if(choice.name==="Skilled"){
            const pool=[...skills,...artisan,...instruments,"Disguise Kit","Forgery Kit","Herbalism Kit","Navigator’s Tools","Poisoner’s Kit","Thieves’ Tools","Dice Set","Dragonchess Set","Playing Card Set","Three-Dragon Ante Set"];
            const used=[...trained];
            multiple(add,"Skilled",3,pool,used);
            for(const s of used)if(skills.includes(s)&&!trained.includes(s))trained.push(s);
          }
          if(choice.name==="Skill Expert"){
            const skill=add("Additional proficiency",options(skills.filter(s=>!trained.includes(s))),false,options(trained));
            if(skill)trained.push(skill.name);
            multiple(add,"Feat expertise",1,trained,expert,true);
          }
        }
      }
      if(title==="Divine Order")add(title,options(["Protector","Thaumaturge"]));
      if(title==="Primal Order")add(title,options(["Magician","Warden"]));
      if(title==="Pact Boon")add(title,options(["Blade","Chain","Tome","Talisman"]));
      if(title==="Fighting Style"){
        const styles=modern?feats.filter(r=>r.topic==="Fighting style"||r.topic===name+" style"):options(styleLists[name.replace(", Revised","")]??[]);
        add(title,styles);
        const style=styles.find(s=>s.id===picks[level+":"+title]);
        if(style)prior.push(style.name);
      }
      if(title==="Metamagic")multiple(add,"Metamagic",modern||level===3?2:1,modern&&article.choices?article.choices.items.map(o=>o.name):["Careful","Distant","Empowered","Extended","Heightened","Quickened","Seeking","Subtle","Transmuted","Twinned"].map(s=>s+" Spell"),metamagic);
    }
    if(name==="Blood Hunter"&&value(level,"Blood Curses Known")>value(level-1,"Blood Curses Known")){
      multiple(feature(level,"Blood Curse"),"Curse",1,["Anxious","Binding","Bloated Agony","Exposure","Eyeless","Fallen Puppet","Marked","Muddled Mind"],curses);
    }
    if(name==="Artificer"){
      const column=modern?"Plans Known":"Infusions Known";
      const increase=value(level,column)-value(level-1,column);
      if(increase>0){
        const pool=modern?article.blocks.flatMap(([h,b])=>{
          const min=h.match(/^Magic Item Plans .*Level (\d+)/);
          return min&&Number(min[1])<=level?b.split("\n").slice(1).map(l=>l.split(" · ")[0]):[];
        }):article.infusions?.options.filter(o=>o.level<=level&&(!rules.noUA||!o.playtest)).map(o=>o.name)??[];
        multiple(feature(level,column),modern?"Plan":"Infusion",increase,pool,plans);
      }
    }
    if(name==="Warlock"){
      const column=modern?"Eldritch Invocations":"Invocations Known";
      const increase=value(level,column)-value(level-1,column);
      if(increase>0){
        const pool=article.choices?.items.filter(o=>o.level<=level&&(!rules.noUA||!o.ua))??[];
        const add=feature(level,"Invocation choices");
        for(let i=1;i<=increase;i++){
          const choices=pool.filter(o=>{
            const required=modern&&o.prerequisite?.match(/, (.+) Invocation$/)?.[1];
            return !required||invocations.includes(required);
          }).map(o=>o.name);
          const selected=add("Invocation "+i,options([...new Set(choices)].filter(s=>!invocations.includes(s)).sort()));
          if(selected)invocations.push(selected.name);
        }
      }
    }
    const total=value(level,"Weapon Mastery")||(modern&&["Paladin","Ranger","Rogue"].includes(name)?2:0);
    if(total>mastery){
      const pool=name==="Rogue"?[...weaponNames("simple","",modern?2024:2014),"Rapier","Scimitar","Shortsword","Whip","Hand Crossbow"]:weaponNames("","",modern?2024:2014);
      multiple(feature(level,"Mastery choices"),"Mastery",total-mastery,pool.sort(),mastered);
      mastery=total;
    }
  }
  const details=featureDescriptions(name,modern,article);
  for(const f of features)for(const field of f.fields){
    if(field.label.startsWith("Plan "))field.options=field.options.map(o=>{
      const category=o.name.split(" that isn’t ")[0];
      return category===o.name?o:{...o,name:category,detail:o.name};
    });
    if(/^Favored (enemy|terrain) /.test(field.label)&&f.body)field.options=field.options.map(o=>({...o,detail:f.body}));
    if(field.label==="Hemocraft ability")field.options=field.options.map(o=>({...o,detail:"Use "+o.name.split(" ")[0]+" for Hemocraft saving throw DCs and features."+ (o.name.startsWith("Wisdom")?" Requires DM permission.":"")}));
  }
  if(details.size){
    for(const f of features)if(f.name==="Metamagic"&&details.has("Careful Spell"))f.body=f.body.split("\nCareful Spell. ")[0];
    for(const feature of features)for(const field of feature.fields){
      field.options=field.options.map(o=>!o.title&&details.has(o.name)?{...o,detail:details.get(o.name)}:o);
      const names=new Set(field.options.filter(o=>o.detail).map(o=>o.name));
      feature.body=feature.body.split("\n").filter(line=>!names.has(line.split(". ")[0].replace(/ \([A-Z]+\)$/,""))).join("\n");
    }
  }
  return {features,picks,trained,expert};
}

export function originSkills(race?:Article,bg?:Article,origin?:import("./originRules").Origin,background?:import("./originRules").Origin){
  const skillText=bg?.facts.Skills||"";
  const inherited=[...fixedSkills(skillText),...grantedSkills(race?.blocks??[])];
  for(const entry of [origin,background]){
    for(const [key,value] of Object.entries(entry?.picks??{})){
      if(/^(Skill proficiency|Skilled)/.test(key)&&skills.includes(value))inherited.push(value);
    }
  }
  if(race?.blocks.some(([h,b])=>h==="Keen Senses"&&b.includes("in the Perception skill")))inherited.push("Perception");
  if(race?.blocks.some(([h])=>h==="Menacing"))inherited.push("Intimidation");
  return [...new Set(inherited)];
}
