import type {CustomItem} from "./equipment";
import type {Relic} from "./magicRules";
export type CatalogueItem={aliases?:string[];name:string;id:string;category:string;group:string;source:string;guide?:boolean;stats:Record<string,string>;notes:string[];table?:string[][]};
export const coins=["CP","SP","EP","GP","PP"] as const;
type Coin=typeof coins[number];
const metals:Record<string,Coin>={platinum:"PP",gold:"GP",electrum:"EP",silver:"SP",copper:"CP"};
export function money(name:string,startingGold?:number){
 const wallet={PP:0,GP:0,EP:0,SP:0,CP:0};
 if(/^5d4x10 starting gold$/i.test(name)){
   wallet.GP=startingGold??0;
   return {wallet,item:""};
 }
 const metal=name.match(/^(?:(\d+)\s+)?(platinum|gold|electrum|silver|copper)(?: pieces?(?: \(\w+\))?)?$/i);
 if(metal){wallet[metals[metal[2].toLowerCase()]]=Number(metal[1]||1);return {wallet,item:""}}
 const item=name.replace(/pouch containing the remainder of your last wages \((\d+gp)\)/i,"pouch containing $1")
 .replace(/(?:^|(?:pouch|purse) (?:containing|with) | and )\s*(\d+(?:\.\d+)?)\s*([pgsec]p|pg)\b(?: \(as [^)]+\))?/gi,(s,num,code)=>{
   const key:Coin=code.toLowerCase()==="pg"?"GP":code.toUpperCase();
   if(key==="GP"&&+num%1)wallet.CP+=Math.round(+num*100);
   else wallet[key]+=+num;
   return s.match(/^pouch|^purse|^a pouch/i)?.[0]??"";
 }).trim();
 return {wallet,item};
}
const clean=(s:string)=>s.toLowerCase().replaceAll("’","'").replace(/[.;]$/,"").trim();
const aliases:Record<string,string>={
 "rusty manacles":"manacles","set of rusty manacles":"manacles","sprig":"sprig of mistletoe","tome of history":"book",
 "tent":"tent, two-person","borrowed book on the subject of your current study":"book",
 "horn with which to summon help":"horn","glass bottle of unidentified slime":"glass bottle",
 "commoner's clothes":"common clothes","prayer book":"book","the scholar's robes of your cloister":"robes",
 "scroll case stuffed full of notes from your studies or prayers":"case, map/scroll",
 "feet of hempen rope":"rope, hemp","feet of silk rope":"rope, silk","sheets of paper":"paper",
 "ounce of ink":"ink","vial of acid":"acid","flask of oil":"oil","blank book":"book","winter blanket":"blanket",
 "bag of 20 caltrops":"caltrops","dark common clothes":"common clothes","deck of cards":"playing card set",
 "well-loved carpenter's tools":"carpenter's tools","signet ring of your house":"signet ring",
 "belaying pin (club)":"club","cracked hourglass":"hourglass","bottle of black ink":"ink",
 "bottle of blue ink":"ink","bottle of colored ink":"ink","bottle of squid ink":"ink",
 "iron spikes":"spikes, iron","bullseye lantern":"lantern, bullseye","hooded lantern":"lantern, hooded",
 "map or scroll case":"case, map or scroll","glass bottle":"bottle, glass","glass bottles":"bottle, glass",
 "three-dragon ante set":"three dragon ante set","iron pot":"pot, iron","portable ram":"ram, portable",
 "bottle of ink":"ink","two-person tent":"tent, two-person","leather pouch":"pouch",
 "wooden shield":"shield","belt pouch":"pouch","purse":"pouch","pouches":"pouch",
 "bolts":"crossbow bolts","quiver of 20 arrows":"quiver","quiver containing 20 arrows":"quiver",
 "fine clothes":"clothes, fine","traveler's clothes":"clothes, traveler's","clothes, common":"common clothes",
 "half plate":"halfplate","hempen rope":"rope, hemp","silk rope":"rope, silk",
 "dice set":"dice","playing card set":"playing cards",
 "sprig of mistletoe":"mistletoe","waterskins":"waterskin","robes":"robe"
};
export function catalogueIndex(items:CatalogueItem[]){
 const index=new Map<string,CatalogueItem>();
 for(const i of items){
   if(i.guide)continue;
   const name=clean(i.name);
   index.set(name,i);
   for(const alias of i.aliases??[])if(!index.has(clean(alias)))index.set(clean(alias),i);
   for(const alias of [name.replace(" - ",", "),name.replace("map/scroll","map or scroll"),name.replace(/ \([^)]*\)$/,""),name.replace(/^crossbow, (\w+)$/,"$1 crossbow"),name.replace(/ armor$/,"")]){
     if(!index.has(alias))index.set(alias,i);
   }
 }
 return index;
}
export function lookup(index:Map<string,CatalogueItem>,name:string){
 const direct=clean(name).replace(/^included · /,"").replace(/^an? /,"");
 const registered=index.get(direct);
 if(registered)return registered;
 const raw=clean(name).replace(/^included · /,"").replace(/^the signet/,"signet")
   .replace(/^(?:a set of )?(?:dark(?:-colored)? )?common clothes.*$/,"common clothes")
   .replace(/ and a pouch$/,"").replace(/^a pouch\. if .*$/,"pouch")
   .replace(/^book (?:of |about ).*$/,"book").replace(/^a book (?:of |about ).*$/,"book")
   .replace(/ that belonged to .*| made of wrought iron$| carved with symbols of your tribe$/,"");
 const key=raw.replace(/^(?:(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+)?(?:set of )?/,"")
   .replace(/ \(if proficient\)$/,"").replace(/^pouch (?:\(|worth |of various coins|and a gem|\. if ).*$/,"pouch")
   .replace(/^(?:arcane|druidic) focus \((.+)\)$/,"$1");
 const base=key.replace(/\s*\([^)]*\)$/,"").replace(/ armor$/,"");
 for(const k of [raw,key,raw.replace(/ \([^)]*\)$/,""),base,base.replace(/s$/,""),base.replace(/es$/,"")]){
   const match=index.get(k)??index.get(aliases[k]);
   if(match)return match;
 }
}
export function equipmentName(text:string){
 return text.trim().replace(/^an?\s+/i,"").replace(/\b[a-z][a-z]+|\b[a-z]\b/gi,(word,at,s)=>
   (at>0&&/^(?:a|an|and|or|the|of|to|for|in|with|on|from|ft|lb|oz|gp|sp|cp|pp|ep|s)$/i.test(word)||s[at-1]==="'"||s[at-1]==="’")?word:word[0].toUpperCase()+word.slice(1));
}
export function equipmentLabel(text:string,index?:Map<string,CatalogueItem>){
 const {item,wallet}=money(text);
 if(!item)return text;
 const {quantity,label}=stack(item);
 const entry=index&&lookup(index,item);
 const name=equipmentName(entry?stack(entry.name).label:label);
 const cash=coins.filter(c=>wallet[c]).map(c=>wallet[c]+" "+c);
 return [(quantity>1?quantity+" × ":"")+name,...cash].join(" · ");
}
export function bagCategory(name:string,type:string,entry?:CatalogueItem,magic?:string){
 if(entry?.group==="Ammunition")return "Ammunition";
 if(magic==="Weapon"||magic==="Staff")return "Weapons";
 if(magic==="Armor")return "Armor";
 if(magic==="Potion")return "Potions";
 if(magic==="Scroll")return "Scrolls";
 if(magic==="Ring")return "Jewelry";
 if(magic==="Wand"||magic==="Rod")return "Rods & Wands";
 if(magic)return "Adventuring Gear";
 if(/^(?:bullets?|arrows?|bolts?)\b/i.test(name))return "Ammunition";
 if((!entry||/pouch/i.test(name))&&/\b(?:gems?|gemstones?|jewels?|diamonds?|rub(?:y|ies)|pearls?|emeralds?|sapphires?|valuables?)\b/i.test(type+" "+name))return "Valuables";
 if(entry)return entry.category==="Currency"?"Valuables":entry.category;
 const key=(type+" "+name).toLowerCase();
 if(/\b(?:arrows?|bolts?|ammunition|bullets?)\b/.test(key))return "Ammunition";
 if(/potion|elixir/.test(key))return "Potions";
 if(/weapon|swords?|bows?|daggers?|axes?|hammer|club|mace|flail|javelin|staff|spear|glaive|rapier|whip|trident|scimitar|halberd|maul|pike|sling/.test(key))return "Weapons";
 if(/pouch|clothes|pack$|focus|holy symbol|bottle|tent|robe|book/.test(key))return "Adventuring Gear";
 if(/armor|shield|chain mail/.test(key))return "Armor";
 if(/tools|instrument|gaming set/.test(key))return "Tools";
 if(/scroll/.test(key))return "Scrolls";
 if(/trinket/.test(key))return "Trinkets";
 return "Other";
}
export function magicBases(d:Relic["data"],catalogue:CatalogueItem[]){
 if(d.type!=="Weapon"&&d.type!=="Armor")return [];
 const rule=(d.subtitle.match(/\(([^)]+)\)/)?.[1]??"any").toLowerCase().replaceAll("half-plate","half plate");
 const listed=rule.split(/, (?:or )?| or /).map(s=>s.replace(/ armor$/,""));
 return catalogue.filter(e=>{
   if(e.guide)return false;
   const name=e.name.toLowerCase().replace(/ armor$/,"").replace("half-plate","half plate");
   if(d.type==="Armor"){
     if(e.category!=="Armor")return false;
     if(/shield/i.test(d.name+" "+d.subtitle))return name==="shield";
     if(name==="shield"||name==="hide"&&/except hide|not hide/.test(rule))return false;
     return rule==="any"||listed.includes(name)||rule.includes(e.group.toLowerCase().split(" ")[0]);
   }
   if(e.category==="Firearms")return /firearm|musket|pistol/.test(rule)&&!!e.stats.Damage&&(rule==="firearm"||listed.includes(name));
   if(e.category!=="Weapons")return false;
   if(e.group==="Ammunition")return /ammunition(?! property)/.test(rule)||rule.includes(name.split(" ")[0].replace(/s$/,""));
   if(!e.stats.Damage)return false;
   if(listed.includes(name)||rule==="any"||rule==="any weapon")return true;
   if(d.name==="Poison Soaked Kukri")return name==="dagger";
   if(/simple|martial/.test(rule)&&!/simple|martial/i.test(e.group))return false;
   if(rule.includes("melee")&&!/melee/i.test(e.group))return false;
   const property=rule.match(/(thrown|finesse|ammunition) property/)?.[1];
   if(property)return e.stats.Properties?.toLowerCase().includes(property);
   if(/simple|martial|any melee|or melee/.test(rule))return true;
   if(rule.includes("one-handed melee"))return /melee/i.test(e.group)&&!/two.handed/i.test(e.stats.Properties);
   if(rule.includes("bludgeoning"))return /bludgeoning/i.test(e.stats.Damage);
   return rule.includes("any")&&(rule.includes("axe")&&/axe$/.test(name)||
     rule.includes("sword")&&/sword|rapier|scimitar/.test(name)||
     rule.includes("crossbow")&&name.includes("crossbow")||rule.includes("any bow")&&/^(long|short)bow$/.test(name));
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
const numerals=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve"];
export function stack(text:string,entry?:CatalogueItem){
 const prefix=text.match(/^(\d[\d,]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty)(?:\s*[x×]\s*|\s+)(?!feet\b|ft\b|foot\b|pounds?\b|oz\b|lb\b|gp\b|sp\b|cp\b|ep\b|pp\b)(.+)$/i);
 const suffix=text.match(/^(.+?)\s*(?:\((\d+)\)|[×x]\s*(\d+))$/i);
 const n=prefix?.[1].toLowerCase();
 const amount=n?Number(n.replaceAll(",",""))||(n==="twenty"?20:numerals.indexOf(n)):
   Number(suffix?.[2]??suffix?.[3]??(entry?.group==="Ammunition"?entry.stats?.Amount:1));
 const quantity=Number.isSafeInteger(amount)&&amount>0?amount:1;
 return {quantity,label:prefix?.[2]??suffix?.[1]??text};
}

export function inventoryStats(entry:CatalogueItem,quantity:number){
 const stats={...entry.stats};
 delete stats.Amount;
 if(entry.group==="Ammunition"){
   const bundle=Number(entry.stats.Amount??entry.name.match(/\((\d+)\)$/)?.[1]??1);
   for(const key of ["Weight","Cost"]){
     const m=stats[key]?.replace(" 1/2",".5").replace("½",".5").match(/^(\d+(?:\.\d+)?)\s*(.+)$/);
     if(m&&bundle>0)stats[key]=Number((Number(m[1])*quantity/bundle).toFixed(5))+" "+m[2];
   }
 }
 return stats;
}

export function packContents(entry?:CatalogueItem){
 if(!entry||!/\sPack$/i.test(entry.name))return [];
 const text=entry.stats.Contents??entry.notes.join(" ").split(/following items:\s*/i)[1]??"";
 return text.replace(/\. The pack also has (.+?) strapped to the side of it\./i,", $1")
   .replace(/a tinderbox and a waterskin/i,"a tinderbox, a waterskin").replace(/\.$/,"")
   .split(/,\s+/).filter(Boolean).map(part=>{
     const {quantity,label}=stack(part.replace(/^(?:and )?(?:an? )?/i,""));
     const name=label.replace(/^(?:days (?:of )?|sheets of |flasks of )/i,"")
       .replace(/^cases for maps and scrolls$/i,"Case, Map/Scroll")
       .replace(/^vial of perfume$/i,"Perfume").replace(/^bag of 1,000 ball bearings$/i,"Ball Bearings");
     return {name,quantity};
   });
}

type Item={id:string;name:string;source:string;edition?:number;custom?:CustomItem};
export function pack(items:Item[],linked:Relic[],legacy:CatalogueItem[],modern:CatalogueItem[],startingGold?:number,state:{discarded?:Record<string,number>;unpacked?:Record<string,number>}={}){
 const indexes=[catalogueIndex(legacy),catalogueIndex(modern)];
 return items.flatMap(i=>{
   if(!i.custom&&/^mule and cart$/i.test(i.name))return [{...i,name:"Mule"},{...i,id:i.id+":cart",name:"Cart"}];
   const quiver=i.name.match(/^(?:a )?(quiver|case) (?:containing|of|with) (\d+ (?:arrows|(?:crossbow )?bolts))$/i);
   return quiver?[{...i,name:quiver[1]},{...i,id:i.id+":ammo",name:quiver[2]}]:[i];
 }).map(i=>{
   const relic=linked.find(r=>r.item.id===i.id);
   const {wallet,item}=money(i.name,startingGold);
   if(i.custom?.quantity&&!item)for(const coin of coins)wallet[coin]*=i.custom.quantity;
   const edition=relic?.data.edition??i.edition??2014;
   const index=indexes[Number(edition===2024)];
   const bases=relic?magicBases(relic.data,edition===2024?modern:legacy):[];
   const selected=relic?.item.type.toLowerCase();
   const base=bases.find(b=>b.name.toLowerCase().replace(/ armor$/,"")===selected?.replace(/ armor$/,""))??
     bases.find(b=>b.name.toLowerCase()===item.replace(/^\+\d |,? \+\d$/g,"").toLowerCase())??(bases.length===1?bases[0]:undefined);
   const entry=relic?base:i.edition?lookup(index,item)??lookup(index,stack(item).label):undefined;
   const {quantity,label}=stack(item,entry);
   const discarded=state.discarded?.[i.id]??0;
   const left=Math.max(0,(i.custom?.quantity??quantity)-discarded);
   const contents=packContents(entry).map((part,k)=>{
     const key=JSON.stringify([i.id,discarded,k]);
     const match=lookup(index,part.name);
     return {...part,name:equipmentName(match?.name??part.name),key,quantity:part.quantity-(state.unpacked?.[key]??0)};
   }).filter(part=>part.quantity>0);
   const category=bagCategory(label,i.custom?.type??"",entry,relic?.data.type);
   const display=relic?relic.data.name:entry?equipmentName(stack(entry.name).label):i.custom?label:equipmentName(label);
   return {...i,bases,entry,category,relic,wallet,item:display,stacked:(i.custom?.quantity??quantity)>1,quantity:left,contents,rollGold:!item&&!wallet.GP&&/^5d4x10 starting gold$/i.test(i.name)};
 }).filter(i=>i.quantity>0);
}
export type Packed=ReturnType<typeof pack>[number];

export function validQuantity(value:string){
  const n=Number(value);
  return Number.isInteger(n)&&n>=1&&n<=1000000;
}
