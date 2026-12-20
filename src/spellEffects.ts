import type {Play} from "./playRules.ts";

export type Effect={name:string;level:number;edition:number;duration:string;concentration:boolean;other?:boolean};
const reminders:Record<string,string>={
  "Mage Armor":"Base AC 13 + DEX while unarmored. Uses the better AC formula.",
  Shield:"+5 AC and protection from Magic Missile until your next turn.",
  "Shield of Faith":"+2 AC",
  Haste:"+2 AC · Double speed · Advantage on DEX saves · Extra limited action",
  Longstrider:"+10 ft. speed",
  Bless:"+1d4 to attack rolls and saving throws",
  "Pass without Trace":"+10 to Stealth checks",
  "Pass Without Trace":"+10 to Stealth checks",
  "Protection from Energy":"Resistance to the chosen damage type",
  "Protection from Evil and Good":"Protection against the listed creature types",
  "Mirror Image":"Three illusory duplicates",
  Blur:"Disadvantage on attacks against you by creatures relying on sight",
  Fly:"Flying speed of 60 ft.",
  Darkvision:"Darkvision to 60 ft.",
  "Greater Invisibility":"Invisible, even when attacking or casting",
  Invisibility:"Invisible until the spell ends",
  "Spider Climb":"Climb on walls and ceilings",
  "Water Breathing":"Breathe underwater",
  "Water Walk":"Move over liquid surfaces",
  "Feather Fall":"Slow descent · No fall damage on landing",
  "Freedom of Movement":"Ignore difficult terrain and magical movement restrictions",
  "Death Ward":"Protection against dropping to 0 HP",
  "Enhance Ability":"Advantage on checks using the chosen ability",
  Heroism:"Immune to fear · Refresh temporary HP at the start of your turn",
  "Divine Favor":"+1d4 radiant damage on weapon hits",
  "Mind Blank":"Immune to psychic damage and the Charmed condition",
  "Expeditious Retreat":"Dash as a bonus action",
  "Zephyr Strike":"Movement doesn’t provoke opportunity attacks",
};
export function effectText(e:Effect){
  if(e.other)return "Other target · No changes to your stats";
  const modern=e.edition===2024;
  if(e.name.startsWith("Potion of Giant Strength · "))return "Minimum Strength "+e.name.slice(-2);
  switch(e.name){
    case "Potion of Heroism":return "Bless · +1d4 to attack rolls and saving throws";
    case "Potion of Animal Friendship":return "Cast Animal Friendship at will";
    case "Aid":return "+"+aidBonus([e])+" current and maximum HP";
    case "Barkskin":return "Minimum AC "+(modern?17:16);
    case "False Life":return "Temporary HP";
    case "Armor of Agathys":return "Temporary HP · "+5*e.level+" cold damage to melee attackers";
    case "Guidance":return modern?"+1d4 to checks with the chosen skill":"+1d4 to one ability check";
    case "Resistance":return modern?"Reduce the chosen damage type by 1d4 once per turn":"+1d4 to one saving throw";
    case "Blade Ward":return modern?"Subtract 1d4 from incoming attack rolls":"Resistance to physical weapon damage";
    case "Jump":return modern?"Jump up to 30 ft. for 10 ft. of movement":"Triple jump distance";
    default:return reminders[e.name]??"";
  }
}
export function aidBonus(effects:Effect[]){
  const aid=effects.find(e=>e.name==="Aid"&&!e.other);
  return aid?5*Math.max(1,aid.level-1):0;
}
export function spellSpeed(speed:string|undefined,effects:Effect[]){
  const active=effects.filter(e=>!e.other).map(e=>e.name);
  const extra=active.includes("Longstrider")?10:0;
  const factor=active.includes("Haste")?2:1;
  return speed?.replace(/^\d+/,n=>String((Number(n)+extra)*factor));
}
export function endEffects(p:Play,remove:(e:Effect)=>boolean){
  if(!p.effects?.some(remove))return p;
  const effects=p.effects.filter(e=>!remove(e));
  const clear=p.tempSource&&!effects.some(e=>e.name===p.tempSource);
  return {...p,effects,...(clear?{temp:0,tempSource:undefined}:{})};
}
export function castEffect(p:Play,e:Effect,self:boolean,d4:()=>number):Play{
  const temp=e.name==="False Life"||e.name==="Armor of Agathys";
  const amount=!self||!temp?0:e.name==="Armor of Agathys"?5*e.level:
    d4()+(e.edition===2024?d4():0)+4+5*Math.max(0,e.level-1);
  if(temp&&amount<=p.temp)return p;
  const active=self||e.concentration;
  const next=endEffects(p,a=>!!(e.concentration&&a.concentration)||
    (active&&a.name===e.name)||(temp&&a.name===p.tempSource));
  if(!active)return next;
  return {...next,effects:[...next.effects??[],{...e,other:!self}],
    ...(temp?{temp:amount,tempSource:e.name}:{})};
}
export function expiresAtRest(e:Effect,long:boolean){
  if(e.concentration)return true;
  const hours=e.duration.match(/(\d+)\s*hour/i);
  return hours?Number(hours[1])<=(long?8:1):/round|minute/i.test(e.duration)||long&&e.name==="False Life";
}
