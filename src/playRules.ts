import {endEffects,type Effect} from "./spellEffects.ts";
import type {SpellContext} from "./spellRules.ts";
import type {checks} from "./characterStats.ts";

export type Play={
  discarded?:Record<string,number>;unpacked?:Record<string,number>;
  startingGold?:number;coinChanges?:Record<string,number>;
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
export type Trait={choice?:string;cost?:number;source:"Class"|"Species"|"Background"|"Feat";origin:string;name:string;body:string;limit:number;short:boolean;kind:string;key:string};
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
    "Healing Hands":1,"Healing Light":level+1,"Balm of the Summer Court":level,"Lay On Hands":level*5,"Lay on Hands":level*5,
    "Adrenaline Rush":result.pb,"Large Form":1,"Draconic Flight":1,"Breath Weapon":race?.row.edition===2024?result.pb:1,
    "Relentless Endurance":1,"Undying Sentinel":1,"Strength of the Grave":1,"Blazing Revival":1,
    "Stone's Endurance":race?.row.source==="MPMM"?result.pb:1,
    "Innate Sorcery":2,"Favored Enemy":count("Favored Enemy"),"Arcane Recovery":1,
    "Monk's Focus":count("Focus Points")||level,Ki:count("Ki Points")||level,
    "Font of Magic":count("Sorcery Points")||level,"Divine Sense":Math.max(1,1+(mods.CHA||0)),
    "Combat Superiority":level>=15?6:level>=7?5:4,"Arcane Shot":ctx.sub?.row.edition===2024?Math.max(1,mods.INT||0):2,"Uncanny Metabolism":1,"Magical Cunning":1,"Tactical Mind":count("Second Wind"),
    "Wholeness of Body":modern?Math.max(1,mods.WIS??0):1,"Sneak Attack":0,"Reckless Attack":0
  };
  const giant=origin?.picks["Giant Ancestry0"];
  const features=[
    ...feats.map(f=>({...f,origin:f.name,
      source:(ctx.background?.picks["Granted feat0"]||bg?.data.facts.Feat)===f.name?"Background" as const:
        [origin?.picks["Origin feat0"],origin?.picks.Feat0?.split(" · ")[0]].includes(f.name)?"Species" as const:"Feat" as const})),
    ...result.plan.features.map(f=>({...f,source:"Class" as const,origin:base.row.name})),
    ...(result.spec?.features??[]).map(f=>({...f,source:"Class" as const,origin:ctx.sub?.row.name??base.row.name})),
    ...[parent,race,bg].flatMap(s=>s?.data.blocks.map(([name,body])=>({name,body,origin:s.row.name,
      source:s===bg?"Background" as const:"Species" as const}))??[])];

  const entries=new Map<string,Trait>();
  for(const f of features){
    if(f.name.endsWith("Giant)")&&f.name!==giant)continue;
    if(f.name==="Giant Ancestry"||character<5&&race?.row.edition===2024&&["Large Form","Draconic Flight"].includes(f.name))continue;
    if(f.source==="Species"){
      if(race?.row.name==="Shifter"&&/^(Beasthide|Longtooth|Swiftstride|Wildhunt)$/.test(f.name)&&origin?.picks.Shifting0!==f.name)continue;
      if(f.name==="Animal Enhancements"){
        for(const key of ["Animal enhancement0","Level 5 enhancement0"]){
          const selected=origin?.picks[key];
          const line=selected&&f.body.split("\n").find(l=>l.startsWith(selected));
          if(line)entries.set(selected,{source:f.source,origin:f.origin,name:selected.split(" (")[0],body:line,
            key:"feature:"+selected,kind:"Actions",limit:/acid spit/i.test(selected)?Math.max(1,mods.CON||0):0,short:false});
        }
        continue;
      }
      if(f.name==="Draconic Legacy"&&f.body.includes("legacy options")){
        const body=origin?.picks["Draconic Legacy0"];
        if(body?.includes("unarmed strikes"))entries.set("Tail",{source:f.source,origin:f.origin,name:"Tail",body,key:"feature:Tail",kind:"Actions",limit:0,short:false});
        continue;
      }
    }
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
    const short=name==="Arcane Shot"||name==="Combat Superiority"||name==="Ki"||name==="Monk's Focus"||/short (?:or long )?rest/i.test(body)||name==="Action Surge"||name==="Bardic Inspiration"&&level>=5;
    if(["Spellcasting","Overview","Starting Equipment","Class features","Pact Magic"].includes(name))continue;
    const poolName=/Preserve Life$/.test(name)?"Channel Divinity":name==="Land's Aid"?"Wild Shape":"";
    const monkHeal=/^(Hands? of Healing|Quickened Healing)/.test(name);
    const pool=poolName||(monkHeal?(modern?"Monk's Focus":"Ki"):name==="Tactical Mind"?"Second Wind":name);
    if(!entries.has(name))entries.set(name,{source:f.source,origin:f.origin,name,body,kind,short:short||monkHeal||!!poolName,limit:monkHeal||poolName?defaults[pool]:limit,cost:name.startsWith("Quickened Healing")?2:1,key:"feature:"+pool});
    if(name==="Monk's Focus"||name==="Ki"){
      for(const move of ["Flurry of Blows","Patient Defense","Step of the Wind"])
        entries.set(move,{source:f.source,origin:f.origin,name:move,body,kind:"Bonus actions",short:true,limit,key:"feature:"+pool});
    }
    if(name==="Channel Divinity"&&base.row.name==="Cleric"){
      for(const move of modern?["Divine Spark","Turn Undead"]:["Turn Undead"])
        entries.set(move,{source:f.source,origin:f.origin,name:move,body,kind:"Actions",short,limit,key:"feature:"+pool});
    }
  }
  for(const plan of [result.plan,result.spec]){
    if(!plan)continue;
    for(const f of plan.features)for(const field of f.fields??[]){
      const picked=plan.picks?.[field.key];
      if(!picked||/^(Improvement|Favored |Hemocraft|Weapon Mastery|Dragon ancestry|Subclass|Epic Boon)/i.test(field.label))continue;
      const option=field.options.find(o=>o.id===picked);
      if(!option?.detail||option.title)continue;
      const body=option.detail;
      const pool=/^Arcane Shot/.test(field.label)?"Arcane Shot":/^Metamagic/.test(field.label)?"Font of Magic":
        /Maneuver/.test(field.label)?"Combat Superiority":/Disciplines/.test(field.label)?"Ki":
        /^Curse /.test(field.label)?"Blood Maledict":"";
      const shared=entries.get(pool);
      const cost=pool==="Font of Magic"?Number(body.match(/(?:spend |cost: )?(\d+) sorcery points?/i)?.[1])||
        (option.name==="Quickened Spell"||!modern&&option.name==="Seeking Spell"?2:option.name==="Heightened Spell"?modern?2:3:1):
        pool==="Ki"?Number(body.match(/(\d+) ki/i)?.[1])||1:1;
      const kind=/as a bonus action|use (?:a|your) bonus action/i.test(body)?"Bonus actions":
        /as a reaction|use (?:a|your) reaction/i.test(body)?"Reactions":
        /as an action|as a magic action|use (?:an|your) action/i.test(body)?"Actions":"Free actions & triggers";
      const limit=shared?.limit??defaults[pool]??(/(?:once|again).*?(?:short|long) rest/is.test(body)?1:0);
      entries.set(field.key+option.id,{source:"Class",origin:plan===result.spec?ctx.sub?.row.name??base.row.name:base.row.name,
        name:option.name,body,choice:f.name,cost,kind,limit,short:shared?.short??/short (?:or long )?rest/i.test(body),
        key:"feature:"+(pool||option.name)});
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
