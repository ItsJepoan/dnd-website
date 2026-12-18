import {endEffects,type Effect} from "./spellEffects.ts";
import type {SpellContext} from "./spellRules.ts";
import type {checks} from "./characterStats.ts";

export type Play={
  effects?:Effect[];tempSource?:string;
  damage:number;temp:number;wins:number;fails:number;stable:boolean;
  spent:Record<string,number>;limits:Record<string,number>;removed:string[];
  log:string[];previous?:number;lastRoll?:number;
};
export const fresh:Play={damage:0,temp:0,wins:0,fails:0,stable:false,spent:{},limits:{},removed:[],log:[]};
export const roll=(sides:number)=>1+Math.floor(Math.random()*sides);
export function note(p:Play,line:string):Play{return {...p,log:[line,...p.log].slice(0,12)}}
export function spend(p:Play,key:string,n=1):Play{
  return {...p,spent:{...p.spent,[key]:Math.max(0,(p.spent[key]||0)+n)}};
}
export function heal(p:Play,max:number,n:number):Play{
  const {damage}=p;
  return {...p,damage:Math.max(0,Math.min(max,damage)-n),wins:0,fails:0,stable:false,previous:undefined,lastRoll:undefined};
}
export function stabilize(p:Play):Play{
  return {...p,wins:0,fails:0,stable:true,previous:undefined};
}
export function hit(p:Play,max:number,n:number):Play{
  const loss=Math.max(0,n-p.temp);
  const damage=Math.min(max,p.damage+loss);
  const temp=Math.max(0,p.temp-n);
  return endEffects({...p,damage,temp,previous:damage===max?max-p.damage:undefined},
    e=>(!temp&&e.name===p.tempSource)||(damage===max&&e.concentration));
}
export function deathSave(p:Play,max:number,d20:number):Play{
  if(p.damage<max||p.stable||p.fails>=3||!Number.isInteger(d20)||d20<1||d20>20)return p;
  const next=note(p,"Death save · "+d20);
  if(d20===20)return heal(next,max,1);
  next.lastRoll=d20;
  if(d20>=10)next.wins++;
  else next.fails=Math.min(3,next.fails+(d20===1?2:1));
  return next.wins===3?stabilize(next):next;
}
export type Trait={name:string;body:string;limit:number;short:boolean;kind:string;key:string};
export function traits(ctx:SpellContext,result:ReturnType<typeof checks>,mods:Record<string,number|undefined>,feats:{name:string;body:string}[]=[]){
  const {base,training,race,parent,origin,bg}=ctx;
  const level=training.level;
  const character=level+(ctx.extra??[]).reduce((n,c)=>n+c.training.level,0);
  const modern=base.row.edition===2024;
  const table=base.data.progression;
  const count=(column:string)=>parseInt(table?.values[level-1]?.[table.titles.indexOf(column)]||"")||0;
  const defaults:Record<string,number>={
    "Second Wind":count("Second Wind")||1,"Action Surge":level>=17?2:1,
    Indomitable:level>=17?3:level>=13?2:1,
    "Bardic Inspiration":Math.max(1,mods.CHA||0),Rage:count("Rages"),
    "Wild Shape":count("Wild Shape")||2,"Channel Divinity":count("Channel Divinity")||(!modern&&base.row.name==="Cleric"?(level>=18?3:level>=6?2:1):1),
    "Lay On Hands":level*5,"Lay on Hands":level*5,
    "Adrenaline Rush":result.pb,"Large Form":1,"Draconic Flight":1,"Breath Weapon":race?.row.edition===2024?result.pb:1,
    "Relentless Endurance":1,"Undying Sentinel":1,"Strength of the Grave":1,"Blazing Revival":1,
    "Stone's Endurance":race?.row.source==="MPMM"?result.pb:1,
    "Innate Sorcery":2,"Favored Enemy":count("Favored Enemy"),"Arcane Recovery":1,
    "Monk's Focus":count("Focus Points")||level,Ki:count("Ki Points")||level,
    "Font of Magic":count("Sorcery Points")||level,"Divine Sense":Math.max(1,1+(mods.CHA||0)),
    "Arcane Shot":2,"Uncanny Metabolism":1,"Magical Cunning":1,"Tactical Mind":count("Second Wind"),
    "Wholeness of Body":1,"Sneak Attack":0,"Reckless Attack":0
  };
  const giant=origin?.picks["Giant Ancestry0"];
  const features=[...feats,...result.plan.features,...result.spec?.features??[],
    ...[parent,race,bg].flatMap(s=>s?.data.blocks.map(([name,body])=>({name,body}))??[])];

  const entries=new Map<string,Trait>();
  for(const f of features){
    if(f.name.endsWith("Giant)")&&f.name!==giant)continue;
    if(f.name==="Giant Ancestry"||character<5&&race?.row.edition===2024&&["Large Form","Draconic Flight"].includes(f.name))continue;
    const name=f.name.replaceAll("’","'");
    const body=f.body||"";

    const once=/once (?:you|per)|can.t use (?:it|this|the).*again|finish a (?:short|long) rest before/i.test(body);
    const modifierMatch=body.match(/(?:number of times|uses) equal to your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier/i);
    const limit=f.name===giant?result.pb:defaults[name]??(modifierMatch?Math.max(1,mods[modifierMatch[1].slice(0,3).toUpperCase()]??1):/(?:number of times|uses) equal to your proficiency bonus/i.test(body)?result.pb:once&&/rest/i.test(body)?1:0);
    const kind=["Rage","Bardic Inspiration","Second Wind","Cunning Action","Misty Step"].includes(name)?"Bonus actions":
      ["Action Surge","Relentless Endurance","Relentless Rage","Undying Sentinel"].includes(name)?"Free actions & triggers":
      ["Breath Weapon","Extra Attack","Divine Sense"].includes(name)?"Actions":
      /as a bonus action|use (?:a|your) bonus action/i.test(body)?"Bonus actions":
      /as a reaction|use (?:a|your) reaction/i.test(body)?"Reactions":
      /as an action|as a magic action|take (?:a|the) magic action|use (?:an|your) action/i.test(body)?"Actions":"Free actions & triggers";
    const short=name==="Ki"||name==="Monk's Focus"||/short (?:or long )?rest/i.test(body)||name==="Action Surge"||name==="Bardic Inspiration"&&level>=5;
    if(["Spellcasting","Overview","Starting Equipment","Class features","Pact Magic"].includes(name))continue;
    const pool=name==="Tactical Mind"?"Second Wind":name;
    if(!entries.has(name))entries.set(name,{name,body,kind,short,limit,key:"feature:"+pool});
    if(name==="Monk's Focus"||name==="Ki"){
      for(const move of ["Flurry of Blows","Patient Defense","Step of the Wind"])
        entries.set(move,{name:move,body,kind:"Bonus actions",short:true,limit,key:"feature:"+pool});
    }
    if(name==="Channel Divinity"&&base.row.name==="Cleric"){
      for(const move of modern?["Divine Spark","Turn Undead"]:["Turn Undead"])
        entries.set(move,{name:move,body,kind:"Actions",short,limit,key:"feature:"+pool});
    }
  }
  for(const {c,plan,spec} of result.others??[]){
    for(const t of traits({...c,catalog:ctx.catalog,feats:ctx.feats},{...result,plan,spec,others:[]},mods)){
      if(t.name==="Extra Attack"&&entries.has(t.name)&&c.base.row.name!=="Fighter")continue;
      if(t.key==="feature:Channel Divinity"&&!modern){
        t.limit=Math.max(t.limit,entries.get("Channel Divinity")?.limit??0);
      }else t.key=c.id+":"+t.key;
      entries.set(modern&&t.name==="Channel Divinity"?c.id+t.name:t.name,modern&&t.name==="Channel Divinity"?{...t,name:c.base.row.name+" · "+t.name}:t);
    }
  }
  if(!modern){
    const limit=entries.get("Channel Divinity")?.limit;
    if(limit)for(const t of entries.values())if(t.key==="feature:Channel Divinity")t.limit=limit;
  }
  return [...entries.values()];
}
