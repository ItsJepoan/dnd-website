import {endEffects,expiresAtRest} from "./spellEffects.ts";
import {heal,spend,type Play,type Trait} from "./playRules.ts";
import type {healthPlan} from "./characterStats.ts";
import type {spellPlan} from "./spellRules.ts";

type HP=ReturnType<typeof healthPlan>;
export function hitDice(hp:HP,p:Play){
  return [...new Set(hp.levels.map(l=>l.size))].sort((a,b)=>b-a).map(size=>{
    const key="die:"+size;
    const total=hp.levels.filter(l=>l.size===size).length;
    const used=Math.min(total,p.spent[key]??0);
    return {size,key,total,used,left:total-used};
  });
}

export function spendDie(hp:HP,p:Play,modern:boolean,size:number,result:number){
  const pool=hitDice(hp,p).find(d=>d.size===size);
  if(!pool?.left||!hp.total||hp.con===undefined||!p.damage||!Number.isInteger(result)||result<1||result>size)return;
  const gain=Math.min(p.damage,Math.max(modern?1:0,result+hp.con));
  const next=heal(spend(p,pool.key),hp.total,gain);
  return {next,line:"d"+size+" rolled "+result+" · CON "+(hp.con>=0?"+":"")+hp.con+" · +"+gain+" HP"};
}

export function recover(hp:HP,p:Play,list:Trait[],modern:boolean,long:boolean,priority?:number){
  const spent={...p.spent},lines:string[]=[];
  if(long){
    if(p.damage)lines.push("Hit points · +"+p.damage);
    let remaining=modern?hp.levels.length:Math.max(1,Math.floor(hp.levels.length/2));
    const dice=hitDice(hp,p).sort((a,b)=>Number(b.size===priority)-Number(a.size===priority));
    for(const d of dice){
      const restored=Math.min(d.used,remaining);
      if(!restored)continue;
      spent[d.key]=d.used-restored;
      remaining-=restored;
      lines.push("Hit Dice · +"+restored+"d"+d.size);
    }
  }
  for(const [key,n] of Object.entries(p.spent)){
    if(!n||key.startsWith("item:")||key.startsWith("die:"))continue;
    const trait=list.find(t=>t.key===key);
    const partial=modern&&["Second Wind","Rage","Wild Shape","Channel Divinity"].some(name=>trait?.name.endsWith(name));
    const pact=key.startsWith("pact:");
    if(!long&&!partial&&!trait?.short&&!pact&&!key.startsWith("spell:Signature Spells:"))continue;
    const restored=!long&&partial?1:n;
    if(restored===n)delete spent[key];
    else spent[key]=n-restored;
    const label=trait?.name??(pact?"Pact Magic · level "+key.slice(5):
      key.startsWith("slot:")?"Level "+key.slice(5)+" spell slots":
      key.replace(/^custom:[^:]+:|^spell:(?:Signature Spells:)?|^.*feature:/,""));
    const cap=trait?.limit??p.limits[key];
    if(cap!==0)lines.push(label+" · +"+Math.min(cap??restored,restored));
  }
  const expired=p.effects?.filter(e=>expiresAtRest(e,long))??[];
  for(const e of expired)lines.push(e.name+" · Ended");
  const rested=endEffects(p,e=>expired.includes(e));
  if(long&&p.temp)lines.push("Temporary HP expired · −"+p.temp);
  return {next:{...rested,spent,...(long?{temp:0,damage:0}:{})},lines};
}

export function preparations(plan:ReturnType<typeof spellPlan>,modern:boolean){
  return plan.parts.flatMap(part=>{
    const name=part.name;
    const single=modern&&["Ranger","Paladin"].includes(name);
    if(!single&&!["Druid","Cleric","Wizard","Artificer","Paladin"].includes(name))return [];
    const pool=part.groups[0].pools.find(p=>p.label==="Prepared spells");
    return pool?[{name,pool,single}]:[];
  });
}
