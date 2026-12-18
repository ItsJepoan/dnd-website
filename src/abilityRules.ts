import type {SpellContext} from "./spellRules.ts";

export const abilities=["Strength","Dexterity","Constitution","Intelligence","Wisdom","Charisma"];
export const short=(s:string)=>s.slice(0,3).toUpperCase();
export const array=[15,14,13,12,10,8];
export function pointCost(score:number){
  return score<=13?score-8:5+2*(score-13);
}
export const methods=["Standard array","Point buy","Flexible point buy","Manual","Rolled (4d6)","Rolled (d20)"] as const;
type Method=typeof methods[number];
type Assignment={base:Record<string,number>;rolls?:number[][];assigned?:Record<string,string>};
export type Scores=Assignment&{method:Method;saved?:Partial<Record<Method,Assignment>>};
export function switchMethod(scores:Scores,method:Method):Scores{
  if(scores.method===method)return scores;
  const {base,rolls,assigned}=scores;
  return {method,...(scores.saved?.[method]??{base:{}}),saved:{...scores.saved,[scores.method]:{base,rolls,assigned}}};
}
export function rollSet(method:Method,random=Math.random){
  const four=method==="Rolled (4d6)";
  return abilities.map(()=>Array.from({length:four?4:1},()=>1+Math.floor(random()*(four?6:20))));
}
export function rollTotal(dice:number[]){
  return dice.reduce((a,b)=>a+b,0)-(dice.length===4?Math.min(...dice):0);
}
export function totals(ctx:SpellContext,scores:Scores){
  const {race,parent,bg,origin,background,training}=ctx;
  return abilities.map(name=>{
    const code=short(name);
    const bonuses:{label:string;amount:number;boon:boolean}[]=[];
    const add=(label:string,amount:number,boon=false)=>bonuses.push({label,amount,boon});
    if(race?.row.edition===2014){
      for(const source of [parent,race]){
        if(!source||source.row.name==="Human"&&source!==race)continue;
        const stats=source.data.facts.Abilities;
        const n=stats?.match(new RegExp(code+" \\+(\\d)"))?.[1];
        if(n)add(source.row.name,Number(n));
        else if(source.row.name==="Human"&&source.row.source==="PHB")add("Human",1);
        else if(!stats){
          const text=source.data.blocks.find(([h])=>h==="Ability Score Increase")?.[1]??"";
          const delta=text.match(new RegExp(name+" score increases by (\\d)","i"))?.[1];
          if(delta)add(source.row.name,Number(delta));
        }
      }
    }
    for(const entry of [origin,background]){
      if(!entry)continue;
      const label=entry===origin?"Race":"Background";
      for(const [key,value] of Object.entries(entry.picks)){
        if(value===name&&/^(\+[12] ability|Ability \+1)\d+$/.test(key))add(label,key.startsWith("+2")?2:1);
      }
    }
    if(background?.picks["Ability increases0"]==="+1 / +1 / +1"&&bg?.data.facts.Abilities?.includes(name))add("Background",1);
    for(const {training} of [ctx,...ctx.extra??[]])for(const [key,value] of Object.entries(training.picks)){
      const [lvl,field]=key.split(":");
      if(Number(lvl)>training.level||value!==name||!/^Ability( bonus)? \d+$/.test(field))continue;
      const feat=ctx.feats.find(f=>f.id===training.picks[lvl+":Improvement or feat"]);
      add((feat?.name||"ASI")+" · L"+lvl,field.startsWith("Ability bonus")?1:training.picks[lvl+":Increase"]?.startsWith("One")?2:1,feat?.topic==="Epic boon");
    }
    if(training.level===20&&(ctx.base.row.name==="Barbarian"&&["STR","CON"].includes(code)))add("Primal Champion",4,true);
    else if(training.level===20&&ctx.base.row.name==="Monk"&&ctx.base.row.edition===2024&&["DEX","WIS"].includes(code))add("Body and Mind",4,true);
    const base=scores.base[code]??(scores.method==="Point buy"||scores.method==="Flexible point buy"?8:0);
    const normal=bonuses.filter(b=>!b.boon).reduce((n,b)=>n+b.amount,base);
    const total=Math.min(30,Math.min(20,normal)+bonuses.filter(b=>b.boon).reduce((n,b)=>n+b.amount,0));
    return {name,code,base,bonuses,total,modifier:base?Math.floor((total-10)/2):undefined,capped:normal>20};
  });
}
