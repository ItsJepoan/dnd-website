import type {ClassDraft} from "./classRules.ts";
import type {SpellContext,SpellSource} from "./spellRules.ts";

export type Extra={id:string;training:ClassDraft;at:number[]};
export type Track=Extra & {base:SpellSource;sub?:SpellSource};
export const totalLevel=(ctx:SpellContext)=>ctx.training.level+(ctx.extra??[]).reduce((n,c)=>n+c.training.level,0);
export const classes=(ctx:SpellContext)=>[ctx,...ctx.extra??[]];
export const keyName=(name:string)=>name.replace(", Revised","");
const requirements:Record<string,string>={
 Artificer:"INT",Barbarian:"STR",Bard:"CHA",Cleric:"WIS",Druid:"WIS",Fighter:"STR/DEX",Monk:"DEX WIS",
 Paladin:"STR CHA",Ranger:"DEX WIS",Rogue:"DEX",Sorcerer:"CHA",Warlock:"CHA",Wizard:"INT","Blood Hunter":"STR/DEX INT"
};
export function prerequisite(name:string,stats:{code:string;total:number;modifier?:number}[]){
 const rule=requirements[keyName(name)];
 return {label:rule?rule.split(" ").map(v=>v.replace("/"," or ")+" 13+").join(" and "):"No multiclass rules available",
 ok:!!rule&&rule.split(" ").every(part=>part.split("/").some(code=>stats.some(s=>s.code===code&&s.modifier!==undefined&&s.total>=13)))};
}
export function gains(name:string,modern:boolean){
 const armor="Light armor, medium armor and shields";
 const list:Record<string,string>={
 Artificer:modern?armor+", one skill and tinker’s tools":armor+", thieves’ tools and tinker’s tools",
 Barbarian:(modern?"":"Simple weapons, ")+"martial weapons and shields",
 Bard:"Light armor, one skill and one musical instrument",Cleric:armor,Druid:modern?"Light armor and shields":armor,
 Fighter:armor+(modern?", martial weapons":", simple and martial weapons"),
 Warlock:modern?"Light armor":"Light armor and simple weapons",Monk:modern?"No additional proficiencies":"Simple weapons and shortswords",
 Paladin:armor+(modern?", martial weapons":", simple and martial weapons"),
 Ranger:armor+", one skill"+(modern?", martial weapons":", simple and martial weapons"),
 Rogue:"Light armor, one skill and thieves’ tools","Blood Hunter":armor+", simple and martial weapons"
 };
 return list[keyName(name)]??"No additional proficiencies";
}
const table=["","2","3","42","43","432","433","4331","4332","43331","43332","433321","433321","4333211","4333211","43332111","43332111","433321111","433331111","433332111","433332211"];
export function combinedSlots(parts:{name:string;level:number;third:boolean;profane?:boolean;slots:number[]}[],modern:boolean){
 const casters=parts.filter(p=>!p.profane&&p.name!=="Warlock"&&p.slots.some(Boolean));
 const warlock=parts.find(p=>p.name==="Warlock");
 const soul=parts.find(p=>p.profane);
 const pact=warlock&&soul?Array.from({length:9},(_,i)=>{
   const level=warlock.level+Math.floor(soul.level/3);
   return i===Math.min(4,Math.floor((level-1)/2))?(level>=17?4:level>=11?3:level>=2?2:1):0;
 }):warlock?.slots??soul?.slots??[];
 let halves=0,thirds=0,full=0;
 for(const p of casters){
   if(p.third)thirds+=p.level;
   else if(["Ranger","Paladin"].includes(keyName(p.name)))halves+=p.level;
   else full+=p.name==="Artificer"?Math.ceil(p.level/2):p.level;
 }
 const effective=full+(modern?Math.ceil:Math.floor)(halves/2)+Math.floor(thirds/3);
 const slots=casters.length===1?casters[0].slots:Array.from({length:9},(_,i)=>Number(table[effective]?.[i]??0));
 return {slots,pact,effective:casters.length>1?effective:undefined};
}
