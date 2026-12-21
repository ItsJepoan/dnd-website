import {resolveWeapons} from "./weapons.ts";
import type {Article,Row} from "./Compendium";
import {artisan,instruments} from "./classRules.ts";

export type CustomItem={quantity?:number;id:string;name:string;image:string;type:string;description:string;magicId?:string;edition?:number;active?:boolean;variant?:string;grants?:string[]};
export type Inventory={notes?:Record<string,string>;kitMagic?:Record<string,Partial<Pick<CustomItem,"active"|"variant"|"grants"|"type">>>;armor?:string;shield?:string;items:CustomItem[];classId?:string;picks:Record<string,string>};
type Picks=Record<string,string>;
type Choice={key:string;label:string;options:string[]};
export function kit(article?:Article){
  return article?.blocks.find(([h])=>/^starting equipment$|^equipment$/i.test(h))?.[1]||article?.facts.Equipment||"";
}

// Keep parenthetical examples and quantities with the item they describe.
function splitItems(text:string){
  return text.split(/(?:,\s*(?:and\s+)?|\s+and\s+(?=\d+ GP\b))(?![^()]*\))/i)
    .map(item=>item.trim().replace(/\.$/,"")).filter(Boolean);
}
export function classEquipment(text:string,picks:Picks,training:Picks,edition=2014){
  const choices:Choice[]=[];
  const items:string[]=[];
  function choose(key:string,label:string,options:string[]){
    choices.push({key,label,options});
    return options.includes(picks[key])?picks[key]:"";
  }
  const lines=text.split("\n").map(l=>l.replace(/^[•\s]+/,"")).filter(l=>l&&!/^You start|^Alternatively/i.test(l));
  const alternative=text.match(/Alternatively, you may start with (.+)/i)?.[1];
  if(alternative&&choose("method","Starting equipment",["Equipment",alternative])!=="Equipment"){
    if(picks.method===alternative)items.push(alternative);
    return {choices,items};
  }
  let weaponNumber=0;
  for(const [i,line] of lines.entries()){
    function addItems(parts:string[]){
      items.push(...resolveWeapons(parts,(label,options)=>
        choose("weapon:"+i+":"+label,label.replace(/\d+$/,String(++weaponNumber)),options),edition));
    }
    const packs=line.split(/\([ABC]\)\s+/).slice(1).map(l=>l.replace(/;\s*or\s*$|;\s*$/,"").trim());
    if(packs.length){
      let selected=choose("pack","Starting equipment",packs);
      if(selected.includes("Musical Instrument of your choice")){
        const instrument=choose("instrument","Musical instrument",instruments);
        selected=selected.replace("Musical Instrument of your choice",instrument||"Musical instrument (choose above)");
      }
      selected=selected.replace(/Artisan's Tools or Musical Instrument chosen for the tool proficiency above/,training["1:Tool or instrument 1"]||"Tool or instrument (choose in Class Traits)");
      addItems(splitItems(selected));
      continue;
    }
    const parts=line.split(/\([abc]\)\s+/).slice(1).map(l=>l.replace(/,?(?:\s+or)?\s*$/,"").trim());
    let selected=parts.length?choose("line"+i,"Equipment choice "+(i+1),parts):line;
    if(selected==="any other musical instrument")selected=choose("other","Musical instrument",instruments.filter(s=>s!=="Lute"));
    addItems(splitItems(selected.replace(/ and /gi,", ")));
  }
  return {choices,items};
}

// Positions in the legacy kits correspond to the numbered background picks.
const positions:Record<string,number[]>={
  Acolyte:[1],Athlete:[0,1],Charlatan:[2],Entertainer:[1],Fisher:[2],"Gate Warden":[2],"Giant Foundling":[2],
  "Golgari Agent":[2],"Prismari Student":[2],Smuggler:[0],Soldier:[1,2],"Uthgardt Tribe Member":[1],
  Gladiator:[0,1],"Guild Merchant":[0],"Waterdhavian Noble":[1,3],"Witchlight Hand":[2],"Earthspur Miner":[0],
  Harborfolk:[1],"Gate Urchin":[2],Vizier:[0]
};
export function backgroundEquipment(row:Row,text:string,picks:Picks,add?:(label:string,options:string[])=>void){
  return resolveWeapons(backgroundItems(row,text,picks),(label,options)=>{
    add?.(label,options);
    const selected=picks[label+"0"];
    return options.includes(selected)?selected:"";
  },row.edition);
}
function backgroundItems(row:Row,text:string,picks:Picks){
  const tool=picks["Tool proficiency0"]||picks["Gaming set0"];
  if(row.edition===2024){
    const option=picks["Starting equipment0"]?.split(" · ")[0];
    const line=text.split("\n").find(l=>l.startsWith(option+" · "));
    if(!line)return [];
    return splitItems(line.slice(4)).map(item=>{
      if(item.includes("(same as above)"))return tool||item;
      return item.replace("Crystal or Wand",picks["Arcane focus0"]||"Crystal or Wand");
    });
  }
  const items=splitItems(text.replace(/\. Also gain a set of common clothes and 1sp\.?$/i,", Common Clothes, 1 SP")
    .replace(/clothes appropriate to your duties and a pouch/i,"clothes appropriate to your duties, a pouch")
    .replace(/a bottle of sweet, red juice/i,"a bottle of sweet red juice").replace("a dice set, playing card set, or Three Dragon Ante set","Gaming set")
    .replace("a cast-off military jacket, cap, or scarf","Military clothing")
    .replace("a signet, banner, or seal","a signet / banner / seal"));
  positions[row.name]?.forEach((at,i)=>{
    const pick=picks["Equipment choice "+(i+1)+"0"];
    if(pick&&items[at])items[at]=pick;
  });
  return items.map(item=>{
    if(tool&&/^the tool you choose/i.test(item))return tool;
    if(tool&&/^a gaming set(?: \(matching your chosen proficiency\))?$/i.test(item))return tool;
    if(tool&&/^(?:a |any one |one )?(?:set of )?(?:artisan.s tools|musical instrument) or (?:gaming set|musical instrument)/i.test(item))return tool;
    if(tool&&/^a disguise kit or a musical instrument/i.test(item))return tool;
    if(tool&&/^a gaming set of your choice/i.test(item))return tool;
    if(/^(?:a |any one )?musical instrument\b/i.test(item)){
      const instrument=picks["Musical instrument0"]||tool;
      if(instruments.includes(instrument))return instrument;
    }
    if(artisan.includes(tool)&&/^(?:(?:a |one )?set of )?artisan.s tools\b/i.test(item))return tool;
    return item;
  });
}
