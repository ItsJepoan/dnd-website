import type {Article} from "./Compendium";

export function featureDescriptions(name:string,modern:boolean,article:Article){
 const details=new Map<string,string>();
 for(const [heading,body] of article.blocks){
   const title=heading.split(" · ").at(-1);
   if(/^Pact of the (Blade|Chain|Tome|Talisman)$/.test(heading))details.set(heading.slice(12),body);
   if(!title||!["Divine Order","Primal Order","Elemental Fury","Blessed Strikes","Fighting Style","Crimson Rites"].includes(title))continue;
   for(const line of body.split("\n")){
     const part=line.match(/^([\w ’'-]+?)(?: \([A-Z]+\))?\. (.+)$/);
     if(part)details.set(part[1],part[2]);
   }
 }
 if(name==="Blood Hunter"){
   const curses={
    Anxious:"Gain Advantage on Intimidation against the target. Amplifying can hinder its next Wisdom save.",
    Binding:"On a failed Strength save the target cannot move or take Reactions. Amplifying extends the duration and removes the size restriction.",
    "Bloated Agony":"Hinder Strength and Dexterity checks and punish the target for making multiple attacks.",
    Exposure:"Use your Reaction to suppress resistance against a specific damage instance. Amplifying can reduce immunity to resistance.",
    Eyeless:"Use your Reaction to subtract a Hemocraft die from an attack roll.",
    "Fallen Puppet":"Use your Reaction when a creature falls to 0 HP to make it attack a nearby creature.",
    Marked:"Deal an extra Hemocraft die of rite damage when hitting the marked creature with an active rite this turn.",
    "Muddled Mind":"Give the target Disadvantage on its next save to maintain Concentration."
   };
   for(const [key,text] of Object.entries(curses))details.set(key,text);
 }
 if(!modern&&name==="Sorcerer"){
   const body=article.blocks.find(([h])=>h.endsWith(" · Metamagic"))?.[1]??"";
   for(const part of body.split(/\n(?=\w+ Spell(?: \(UA\))?\. )/)){
     const match=part.match(/^(\w+ Spell)\. ([\s\S]+)/);
     if(match)details.set(match[1],match[2]);
   }
 }
 for(const i of article.choices?.items??[])details.set(i.name,[i.source,i.cost,i.prerequisite&&"Requires "+i.prerequisite,i.ki!==undefined?i.ki+" ki":null,...i.text].filter(Boolean).join("\n"));
 for(const i of article.infusions?.options??[])details.set(i.name,[i.item,...i.text].filter(Boolean).join("\n"));
 return details;
}
