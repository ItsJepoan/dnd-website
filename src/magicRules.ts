import type {CustomItem,Inventory} from "./equipment";
import type {totals} from "./abilityRules";
import type {checks,defense} from "./characterStats";

type Grant={name:string;cost:number;level?:number};
export type MagicItem={
 edition?:number;price?:string;variants?:Record<string,Grant[]>;
 id:string;name:string;type:string;rarity:string;attune:boolean;source:string;subtitle:string;
 body:(string|string[][])[];link?:string;charges:number;spells:Grant[]
};
export type Relic={item:CustomItem;data:MagicItem;active:boolean};
const normalize=(name:string)=>name.toLowerCase().replace(/’/g,"'").replace(/,/g,"").replace(/^\+(\d) (.+)$/,"$2 +$1").trim();
export function resolveMagic(items:MagicItem[],item:CustomItem,year:number){
 const edition=item.edition??year;
 if(item.magicId)return items.find(x=>x.id===item.magicId&&(!item.edition||x.id.startsWith(item.edition+":")));
 items=items.filter(x=>x.id.startsWith(edition+":"));
 const aliases:Record<string,string>={luckstone:"stone of good luck (luckstone)"};
 let name=normalize(item.name);
 if(name==="belt of hill giant strength")return items.find(x=>x.id===edition+":rare:belt-of-giant-strength");
 name=Object.hasOwn(aliases,name)?aliases[name]:name;
 name=name.replace(/^(?:plate|chain mail|leather|studded leather|half plate|breastplate|scale mail|splint|ring mail|padded|hide|chain shirt)(?: armor)? (\+[123])$/,"armor $1")
  .replace(/^(?:longsword|shortsword|rapier|dagger|greatsword|longbow|shortbow|axe|greataxe|mace|spear|warhammer|quarterstaff|scimitar|handaxe|battleaxe|crossbow) (\+[123])$/,"weapon $1");
 const rarity=(item.type+" "+item.description).match(/\b(very rare|uncommon|common|rare|legendary|artifact|unique)\b/i)?.[1].toLowerCase();
 const matches=items.filter(x=>normalize(x.name)===name);
 if(!matches.length&&rarity){
  matches.push(...items.filter(x=>normalize(x.name).replace(/ \+[123]$/,"")===name));
 }
 return rarity?matches.find(x=>x.rarity.toLowerCase()===rarity):matches.length===1?matches[0]:undefined;
}

export function relics(items:MagicItem[],inv:Inventory|undefined,year:number,removed:string[]=[]):Relic[]{
 return (inv?.items??[]).flatMap(item=>{
   const data=resolveMagic(items,item,year);
   if(!data||removed.includes(item.id))return [];
   const worn=data.type!=="Armor"||inv?.armor===item.id||inv?.shield===item.id;
   const active=worn&&(data.attune||data.type!=="Armor"?!!item.active:true);
   return [{item,data,active}];
 });
}
export function empower(stats:ReturnType<typeof totals>,names:Set<string>){
 const con=stats.find(s=>s.code==="CON");
 if(names.has("Belt of Dwarvenkind")&&con?.base&&con.total<20){
  const amount=Math.min(2,20-con.total);
  con.bonuses.push({label:"Belt of Dwarvenkind",amount,boon:false});
  con.total+=amount;con.modifier=Math.floor((con.total-10)/2);
 }
 for(const [name,code,floor] of [
  ["Belt of Giant Strength · 29","STR",29],["Belt of Giant Strength · 27","STR",27],
  ["Belt of Giant Strength · 25","STR",25],["Belt of Giant Strength · 23","STR",23],
  ["Powered Armor","STR",18],["Potion of Giant Strength · 29","STR",29],["Potion of Giant Strength · 27","STR",27],
  ["Potion of Giant Strength · 25","STR",25],["Potion of Giant Strength · 23","STR",23],["Potion of Giant Strength · 21","STR",21],
  ["Gauntlets of Ogre Power","STR",19],["Belt of Giant Strength · Rare","STR",21],
  ["Headband of Intellect","INT",19],["Amulet of Health","CON",19],
 ] as const){
  const s=stats.find(x=>x.code===code);
  if(!names.has(name)||!s?.base||s.total>=floor)continue;
  s.bonuses.push({label:name,amount:floor-s.total,boon:false});
  s.total=floor;s.modifier=Math.floor((floor-10)/2);
 }
}
export function protect(ac:ReturnType<typeof defense>,result:ReturnType<typeof checks>,names:Set<string>){
 const has=(n:string)=>Number(names.has(n));
 const protection=2*has("Staff of Power")+has("Cloak of Protection")+has("Ring of Protection");
 const luck=has("Stone of Good Luck (Luckstone)")+has("Harkon's Bite")-2*has("Stone of Ill Luck");
 const highArmor=2*has("Shield of the Cavalier")+has("Salubrious Armor")+has("Repulsion Shield")+has("Tramontane Armor")+["Demon Armor","Dragon Scale Mail","Heward's Hireling Armor","Hunter's Coat","Last Stand Armor","Living Armor","Watchful Helm","Powered Armor","Orrery Of The Wanderer","Jewel of Three Prayers"].reduce((n,k)=>n+has(k),0)
  +2*(has("Armor +2")+has("Dwarven Plate")+has("Obsidian Flint Dragon Plate")+has("Shield of the Hidden Lord"))
  +3*(has("Shield +3")+has("Armor +3")+has("Efreeti Chain")+has("Wand of Orcus"));
 const bonus=protection+highArmor+has("Shield Of The Tortoise")+Number(names.has("Scaled Ornament")&&!names.has("Scaled Ornament · Uncommon"))+has("Leather Golem Armor")+(!ac.shield?2*has("Badge of the Watch"):0)+has("Staff of Defense")+has("Shield +1")+2*has("Shield +2")+has("Armor +1")
   +has("Elven Chain")+has("Glamoured Studded Leather")+(!ac.armor&&!ac.shield?2*has("Bracers of Defense"):0);
 if(ac.value!==undefined&&bonus){ac.value+=bonus;ac.text+=" + "+bonus+" magic items"}
 if(result.initiative!==undefined)result.initiative+=luck+5*has("Scorpion Armor");
 for(const g of result.groups){
  if(g.save!==undefined)g.save+=protection+luck+has("Robe of Stars")+has("Luck Blade");
  for(const s of g.skills){
   const b=luck+(s.name==="Sleight of Hand"?5*has("Gloves of Thievery"):0);
   if(!b)continue;
   s.extras["Magic items"]=b;
   if(s.value!==undefined)s.value+=b;
   if(s.passive!==undefined)s.passive+=b;
  }
 }
}
export function itemSpells({item,data}:Relic){
 const choices=variants(data);
 const options=choices.find(([v])=>v===item.variant)?.[1]??(choices.length===1?choices[0][1]:[]);
 const spells=data.name==="Eye and Hand of Vecna"?data.spells.slice(item.variant==="Hand"?5:0,item.variant==="Hand"?9:5):data.spells;
 const gemCosts:Record<string,number>={Blight:3,"Ice Storm":3,Fireball:2,"Water Breathing":2,Fly:2};
 const costs:Record<string,number>={"Chain Lightning":3,"Gust of Wind":2,"Stone Shape":2,Stoneskin:3,"Wall of Stone":3,Fireball:2,"Wall of Fire":3,"Control Water":3,"Ice Storm":2,"Wall of Ice":3};
 const selected=data.variants?.[item.variant??""];
 return [...spells,...(Array.isArray(selected)?selected:[]),...options.map(name=>({name,cost:data.name==="Shard Solitaire"?gemCosts[name]??6:data.name==="Ring of Elemental Command"?costs[name]??1:data.name==="Docent"?0:-1}))].map((grant:Grant)=>({
   name:grant.name,level:grant.level,cost:Math.abs(grant.cost),key:"item:"+item.id+(grant.cost<0?":"+grant.name:""),limit:grant.cost<0?1:data.charges
 }));
}

export function variants(d:MagicItem):[string,string[]][]{
 if(d.variants)return Object.keys(d.variants).map(v=>[v,[]]);
 if(d.name==="Docent")return [["Detect Evil and Good",["Detect Evil and Good"]],["Detect Magic",["Detect Magic"]]];
 if(d.name==="Dragon-Touched Focus"&&["Very Rare","Legendary"].includes(d.rarity))return [["Chromatic",["Hold Monster","Rime's Binding Ice"]],["Gem",["Rary's Telepathic Bond","Raulothim's Psychic Lance"]],["Metallic",["Fizban's Platinum Shield","Legend Lore"]]];
 if(d.name==="Shard Solitaire")return [["Black Sapphire",["Blight","Finger of Death"]],["Diamond",["Ice Storm","Simulacrum"]],["Jacinth",["Fireball","Fire Storm"]],["Rainbow Pearl",["Prismatic Spray","Water Breathing"]],["Ruby",["Fly","Teleport"]]];
 if(d.name==="Eye and Hand of Vecna")return [["Eye",[]],["Hand",[]]];
 if(d.name==="Ring of Elemental Command")return [["Air",["Chain Lightning","Gust of Wind","Wind Wall"]],["Earth",["Stone Shape","Stoneskin","Wall of Stone"]],["Fire",["Burning Hands","Fireball","Wall of Fire"]],["Water",["Create or Destroy Water","Control Water","Ice Storm","Wall of Ice"]]];
 if(d.name==="Potion of Mind Control"&&d.rarity==="Very Rare")return [["Monster",["Dominate Monster"]]];
 if(d.name==="Potion of Mind Control")return [["Beast",["Dominate Beast"]],["Humanoid",["Dominate Person"]]];
 const table=d.body.find(b=>Array.isArray(b)&&b.length>2);
 if(d.name==="Belt of Giant Strength"&&d.rarity==="Legendary")return [["Cloud Giant · 27",[]],["Storm Giant · 29",[]]];
 if(d.name==="Belt of Giant Strength"&&d.rarity==="Very Rare")return [["Stone or Frost Giant · 23",[]],["Fire Giant · 25",[]]];
 if(d.name==="Potion of Giant Strength"&&d.rarity==="Legendary")return [["Storm Giant · 29",[]]];
 if(d.name==="Potion of Giant Strength"&&d.rarity==="Very Rare")return [["Cloud Giant · 27",[]]];
 if(d.name==="Potion of Giant Strength")return d.rarity==="Uncommon"?[["Hill Giant · 21",[]]]:[["Frost or Stone Giant · 23",[]],["Fire Giant · 25",[]]];
 if(!Array.isArray(table))return [];
 if(["Guild Signet","Helm of the Gods"].includes(d.name))return table.slice(2).map(([v,s])=>[v,[s]]);
 if(["Instrument of the Bards","Sage's Signet"].includes(d.name))return table.filter(row=>row[1]?.toLowerCase()===d.rarity.toLowerCase()).map(([v,,s])=>[v,s.replace(/ \([^)]+\)/g,"").split(", ")]);
 return [];
}
export function restRecharge(d:MagicItem,long:boolean){
 if(["Potion","Scroll"].includes(d.type))return false;
 const text=d.body.join(" ");
 const rules=text.match(/(?:regains? (?:all |any )?(?:of )?(?:its )?(?:expended |spent )?charges|(?:can.t|cannot|must finish|once you|until you|once per|use .*?again)[^.]{0,100})[^.]{0,85}?(?:short or long|short|long) rest/gi)??[];
 return rules.some(line=>/short/i.test(line)||long);
}
export function recover(d:MagicItem,roll:(n:number)=>number){
 if(d.name==="Skull Helm")return 1;
 const rule=d.body.join(" ").match(/regains? (all|\d+d\d+(?:\s*\+\s*\d+)?|\d+) (?:of (?:its )?)?(?:expended )?charges[^.]*dawn/i);
 if(!rule)return 0;
 if(rule[1].toLowerCase()==="all")return d.charges;
 const dice=rule[1].match(/(\d+)d(\d+)(?:\s*\+\s*(\d+))?/);
 if(!dice)return Number(rule[1]);
 return Array.from({length:Number(dice[1])},()=>roll(Number(dice[2]))).reduce((sum,n)=>sum+n,Number(dice[3]??0));
}
export function attackNote(relic:Relic|undefined,name:string,names:Set<string>){
 const data=relic?.active?relic.data:undefined;
 const bonus=data?.name.match(/^Weapon \+(\d)/)?.[1]??data?.body.join(" ").match(/\+(\d) bonus to attack(?: rolls)? and damage rolls made with (?:this|it)/i)?.[1];
 const bow=names.has("Bracers of Archery")&&/longbow|shortbow/i.test(name);
 return name+(bonus?" · +"+bonus+" attack & damage":"")+(data?.name==="Nightbringer"?" · +4d4 radiant":"")+(bow?" · proficient · +2 damage":"");
}
