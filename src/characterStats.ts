import {totalLevel,classes} from "./multiclass.ts";
import type {SpellContext} from "./spellRules.ts";
import type {Inventory} from "./equipment.ts";
import {kit,backgroundEquipment,classEquipment} from "./equipment.ts";

export type Health={classId:string;method:"Rolled"|"Fixed"|"Manual";manual?:Record<number,number>;rolls:Record<number,number>};
export const signed=(n:number)=>n>=0?"+"+n:String(n);
export function featNames(ctx:SpellContext){
  const ids=new Set(classes(ctx).flatMap(c=>Object.values(c.training.picks)));
  return new Set([...ctx.feats.filter(r=>ids.has(r.id)).map(r=>r.name),
    ctx.origin?.picks["Origin feat0"],ctx.origin?.picks.Feat0?.split(" · ")[0],
    ctx.background?.picks["Granted feat0"]||ctx.bg?.data.facts.Feat]);
}
export function healthPlan(ctx:SpellContext,con:number|undefined,saved?:Health){
  const {base,race,parent}=ctx;
  const die=Number(base.data.facts["Hit die"].match(/d(\d+)/i)?.[1]);
  const fixed=die/2+1;
  const state:Health=saved?.classId===base.row.id?saved:{classId:base.row.id,method:"Rolled",rolls:{}};
  const bonus:Record<string,number>={};
  const feats=featNames(ctx);
  if(feats.has("Tough"))bonus.Tough=2;
  if([race,parent].some(r=>r?.data.blocks.some(([h])=>h==="Dwarven Toughness")))bonus["Dwarven Toughness"]=1;
  const extra=Object.values(bonus).reduce((a,b)=>a+b,0);
  const once=feats.has("Boon of Fortitude")?40:0;
  const levels=Array.from({length:totalLevel(ctx)},(_,i)=>{
    const level=i+1;
    const c=ctx.extra?.find(c=>c.at.includes(level))??ctx;
    const size=Number(c.base.data.facts["Hit die"].match(/d(\d+)/i)?.[1]);
    const resilience=c.sub?.data.blocks.some(([h])=>h.endsWith("Draconic Resilience"))?1:0;
    const entered=state.method==="Manual"?state.manual?.[level]:state.rolls[level];
    const value=level===1?die:state.method==="Fixed"?size/2+1:entered&&entered<=size?entered:undefined;
    const gain=value&&con!==undefined?Math.max(1,value+con)+extra+resilience:undefined;
    return {level,value,gain,size,name:c.base.row.name};
  });
  const missing=levels.filter(l=>!l.value).length;
  const total=missing||con===undefined?undefined:levels.reduce((n,l)=>n+l.gain!,once);
  const dice=[...new Set(levels.map(l=>l.size))].map(d=>levels.filter(l=>l.size===d).length+"d"+d).join(" + ");
  return {dice,state,die,fixed,bonus,extra,once,levels,missing,total,con};
}

export const armorTypes:Record<string,[number,number]>={
  padded:[11,10],leather:[11,10],"studded leather":[12,10],hide:[12,2],"chain shirt":[13,2],
  "scale mail":[14,2],breastplate:[14,2],"half plate":[15,2],"ring mail":[14,0],"chain mail":[16,0],splint:[17,0],plate:[18,0]
};
const wearableArmor:Record<string,[number,number]>={...armorTypes,spiked:[14,2],halfplate:[15,2]};
export function wearable(id:string,name:string,type=""){
  const clean=(v:string)=>v.toLowerCase().replace("half-plate","half plate").replace(/^\+[123] |,? \+[123]$/g,"").replace(/^(?:sentinel shield|boomerang shield|arrow-catching shield|battering shield|pariah[’']s shield|shield of (?:expression|the tortoise|far sight|missile attraction))$/,"shield").replace(/^(?:an? |the )/,"").replace(/ \(if proficient\)$/,"").replace(/ armou?r$/,"").trim();
  const key=[clean(name),clean(type)].find(k=>Object.hasOwn(wearableArmor,k)||/^(wooden )?shield$/.test(k));
  if(!key)return;
  const [base,cap]=wearableArmor[key]??[2,0];
  return {id,name,base,cap,slot:key.endsWith("shield")?"shield" as const:"armor" as const};
}
export function gearSources(ctx:SpellContext,inv?:Inventory){
  const {base,bg,background,training,race,parent}=ctx;
  const cls=classEquipment(kit(base.data),inv?.classId===base.row.id?inv.picks:{},training.picks,base.row.edition);
  const groups=[
    {label:"Class",edition:base.row.edition,id:base.row.id,items:cls.items},
    {label:"Background",edition:bg?.row.edition,id:bg?.row.id,items:bg&&background?backgroundEquipment(bg.row,kit(bg.data),background.picks):[]},
    {label:"Species / Race",edition:race?.row.edition,id:race?.row.id,items:[kit(parent?.data),kit(race?.data)].filter(Boolean)}
  ];
  return groups.map(g=>({...g,items:g.items.map((name,i)=>({name,id:g.id+":"+i+":"+name}))}));
}
export function defense(ctx:SpellContext,mods:Record<string,number|undefined>,inventory?:Inventory,removed:string[]=[],effects:import("./spellEffects.ts").Effect[]=[],robe=false){
  const active=effects.filter(e=>!e.other);
  const items=[...gearSources(ctx,inventory).flatMap(g=>g.items),...inventory?.items??[]];
  const worn=items.filter(i=>!removed.includes(i.id)).flatMap(item=>wearable(item.id,item.name,inventory?.kitMagic?.[item.id]?.type??("type" in item?String(item.type):""))??[]);
  const armor=ctx.race?.row.name==="Tortle"?undefined:worn.find(w=>w.slot==="armor"&&w.id===inventory?.armor);
  const shield=worn.find(w=>w.slot==="shield"&&w.id===inventory?.shield);
  const feats=featNames(ctx);
  const dex=mods.DEX;
  const race=ctx.race?.row.name;
  const candidates:{value:number;text:string}[]=[];
  function formula(label:string,base:number,add:Record<string,number|undefined>={}){
    let value=base,text=label+" "+base;
    for(const [stat,n] of Object.entries(add)){
      if(n===undefined)return;
      value+=n;text+=" · "+stat+" "+signed(n);
    }
    candidates.push({value,text});
  }
  if(armor){
    const limit=armor.name==="Serpent Scale Armor"?10:armor.cap===2&&feats.has("Medium Armor Master")?3:armor.cap;
    formula(armor.name,armor.base,limit?{[limit===10?"DEX":"DEX (max "+limit+")"]:dex===undefined?undefined:Math.min(dex,limit)}:{});
  }else{
    formula("Unarmored",10,{DEX:dex});
    if(robe)formula("Robe of the Archmagi",15,{DEX:dex});
    if(active.some(e=>e.name==="Mage Armor"))formula("Mage Armor (temporary)",13,{DEX:dex});
    let unarmored=false;
    for(const c of classes(ctx)){
    if(c.base.row.edition===2014&&unarmored&&["Monk","Barbarian"].includes(c.base.row.name))continue;
    if(["Monk","Barbarian"].includes(c.base.row.name))unarmored=true;
    if(c.base.row.name==="Barbarian")formula("Unarmored Defense",10,{DEX:dex,CON:mods.CON});
    if(c.base.row.name==="Monk"&&!shield)formula("Unarmored Defense",10,{DEX:dex,WIS:mods.WIS});
    if(c.sub?.row.name==="Draconic Sorcery")formula("Draconic Resilience",10,{DEX:dex,CHA:mods.CHA});
    if(c.sub?.row.name==="Draconic Bloodline")formula("Draconic Resilience",13,{DEX:dex});
    }
  }
  if(race==="Tortle")formula("Shell",17);
  if(race&&["Bearfolk","Lizardfolk","Locathah"].includes(race))formula("Natural Armor",race==="Locathah"?12:13,{DEX:dex});
  const best=candidates.sort((a,b)=>b.value-a.value)[0];
  if(!best)return {value:undefined,text:"Assign Dexterity to calculate AC.",armor,shield};
  function add(name:string,n:number){best.value+=n;best.text+=" · "+name+" +"+n}
  if(shield)add(shield.name,2);
  if(armor&&(feats.has("Defense")||classes(ctx).flatMap(c=>Object.values(c.training.picks)).includes("Defense")))add("Defense",1);
  if(race==="Warforged"&&ctx.race?.row.source!=="UA")add("Integrated Protection",1);
  for(const e of active){
    if(["Shield","Shield of Faith","Haste"].includes(e.name))add(e.name+" (temporary)",e.name==="Shield"?5:2);
  }
  const bark=active.find(e=>e.name==="Barkskin");
  if(bark&&best.value<(bark.edition===2024?17:16)){
    best.value=bark.edition===2024?17:16;
    best.text+=" · Barkskin (temporary) minimum "+best.value;
  }
  return {...best,armor,shield};
}

import {classPlan,originSkills,type Rules} from "./classRules.ts";
import {subclassPlan} from "./subclassRules.ts";
import type {Row,Article} from "./Compendium";
import type {totals} from "./abilityRules.ts";

import {byAbility,grantedSkills} from "./proficiencies.ts";
export function checks(ctx:SpellContext,stats:ReturnType<typeof totals>,rows:Row[],rules:Rules,effects:import("./spellEffects.ts").Effect[]=[]){
  const {base,training,sub,race,bg,parent,background,origin}=ctx;
  const inherited=originSkills(race?.data,bg?.data,origin,background);
  if(parent)inherited.push(...originSkills(parent.data));
  const start=Array.from({length:totalLevel(ctx)},(_,i)=>i+1).filter(n=>!ctx.extra?.some(c=>c.at.includes(n)));
  const core=classPlan(base.row,base.data,rows,training,rules,inherited);
  const spec=sub?subclassPlan(sub.row,sub.data,training.level,rules,core.trained,base.data.facts["Skill choices"],training.specialization?.id===sub.row.id?training.specialization.picks:{}):undefined;
  const plan=classPlan(base.row,base.data,rows,training,rules,inherited,spec?.learned,false,start);
  const pb=2+Math.floor((totalLevel(ctx)-1)/4);
  const trained=new Set([...plan.trained,...grantedSkills(sub?.data.blocks??[],training.level),...spec?.learned??[]]);
  const expertise=new Set(plan.expert);
  const features=[...plan.features,...spec?.features??[]];
  const others=(ctx.extra??[]).map(c=>{
    const args:[Row,Article,Row[],typeof training,Rules,string[]]=[c.base.row,c.base.data,rows,c.training,rules,[...trained]];
    const core=classPlan(...args,[],true,c.at,[...expertise]);
    const spec=c.sub?subclassPlan(c.sub.row,c.sub.data,c.training.level,rules,core.trained,c.base.data.facts["Skill choices"],c.training.specialization?.id===c.sub.row.id?c.training.specialization.picks:{}):undefined;
    const plan=classPlan(...args,spec?.learned,true,c.at,[...expertise]);
    for(const skill of [...plan.trained,...grantedSkills(c.sub?.data.blocks??[],c.training.level),...spec?.learned??[]])trained.add(skill);
    for(const skill of plan.expert)expertise.add(skill);
    features.push(...plan.features,...spec?.features??[]);
    return {c,plan,spec};
  });
  const has=(name:string)=>features.some(f=>f.name.toLowerCase()===name.toLowerCase());
  const picks=classes(ctx).flatMap(c=>Object.values(c.training.picks));
  const feats=featNames(ctx);
  const wis=stats.find(s=>s.code==="WIS")?.modifier;
  const jack=has("Jack of All Trades");
  const remarkable=has("Remarkable Athlete")&&sub?.row.edition===2014;
  const groups=stats.map(s=>{
    const proficient=base.data.facts["Saving throws"].includes(s.name)||has("Diamond Soul")||has("Disciplined Survivor")||
      (s.code==="WIS"&&has("Slippery Mind"))||(s.code==="CHA"&&has("Slippery Mind")&&base.row.edition===2024)||
      classes(ctx).some(({training})=>Object.entries(training.picks).some(([k,v])=>v===s.name&&k.includes("Ability bonus")&&ctx.feats.some(f=>f.name==="Resilient"&&f.id===training.picks[k.split(":")[0]+":Improvement or feat"])));
    const save=s.modifier===undefined?undefined:s.modifier+(proficient?pb:0);
    const skills=byAbility[s.code].map(name=>{
      const expert=expertise.has(name)||(sub?.row.name==="Knowledge Domain"&&!!spec?.learned.includes(name));
      const trainedHere=expert||trained.has(name);
      const extras:Record<string,number>={};
      if(name==="Stealth"&&effects.some(e=>!e.other&&/^Pass without Trace$/i.test(e.name)))extras["Spell · Pass without Trace"]=10;
      const source=expert?"Expertise":trainedHere?"Proficient":"";
      if(trainedHere)extras[source]=expert?2*pb:pb;
      else if(remarkable&&["STR","DEX","CON"].includes(s.code))extras["Remarkable Athlete"]=Math.ceil(pb/2);
      else if(jack)extras["Jack of All Trades"]=Math.floor(pb/2);
      if(picks.includes("Thaumaturge")&&["Arcana","Religion"].includes(name)&&wis!==undefined)extras.Thaumaturge=Math.max(1,wis);
      if(picks.includes("Magician")&&["Arcana","Nature"].includes(name)&&wis!==undefined)extras.Magician=Math.max(1,wis);
      if(has("Otherworldly Glamour")&&s.code==="CHA"&&wis!==undefined)extras["Otherworldly Glamour"]=Math.max(1,wis);
      if(has("Elegant Courtier")&&name==="Persuasion"&&wis!==undefined)extras["Elegant Courtier"]=wis;
      const bonus=Object.values(extras).reduce((a,b)=>a+b,0);
      const value=s.modifier===undefined?undefined:s.modifier+bonus;
      const passive=value===undefined?undefined:10+value+(feats.has("Observant")&&ctx.feats.some(f=>f.name==="Observant"&&f.edition===2014&&picks.includes(f.id))&&["Investigation","Perception"].includes(name)?5:0);
      return {name,value,source,extras,passive,trainedHere,expert};
    });
    return {...s,proficient,save,skills};
  });
  const dex=groups[1].modifier;
  const alert=ctx.feats.find(f=>f.name==="Alert"&&picks.includes(f.id))?.edition??bg?.row.edition??race?.row.edition;
  const initiative=dex===undefined?undefined:dex+(feats.has("Alert")?(alert===2014?5:pb):0)+(jack&&base.row.edition===2014?Math.floor(pb/2):remarkable?Math.ceil(pb/2):0);
  return {others,groups,pb,plan,spec,initiative};
}
