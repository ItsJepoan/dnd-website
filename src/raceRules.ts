import type {Article,Row} from "./Compendium";

// Keep retired races readable on existing sheets, outside the selectable catalogue.
export function inCatalogue(row:Row){
  return row.section!=="Species"||row.source!=="UA";
}

export function raceParent(row:Row|undefined,rows:Row[]){
  if(row?.section!=="Species"||!row.parent)return;
  const matches=rows.filter(r=>r.section==="Species"&&r.edition===row.edition&&r.name===row.parent&&r.id!==row.id);
  return matches.find(r=>r.source===row.source)??matches.find(r=>r.source===(row.edition===2014?"PHB":"XPHB"));
}

const names=["Strength","Dexterity","Constitution","Intelligence","Wisdom","Charisma"];
const code=(name:string)=>name.slice(0,3).toUpperCase();
export function increaseText(data:Article){
  return data.facts.Abilities||data.blocks.find(([h])=>h==="Ability Score Increase")?.[1]||"";
}

function fixed(text:string){
  const values:Record<string,number>={};
  for(const name of names){
    const n=text.match(new RegExp("\\b"+code(name)+" \\+(\\d)|"+name+"(?: score)?(?: further)? (increases|decreases) by (\\d)","i"));
    if(n)values[code(name)]=Number(n[1]??n[3])*(n[2]==="decreases"?-1:1);
    if(/ability scores each increase by 1/i.test(text)||text.includes(name)&&/and \w+ scores each increase by 1/i.test(text))values[code(name)]=1;
  }
  return values;
}

// Some printings repeat the whole increase on the child, others give only the delta.
export function raceBonuses(row:Row,own=row.increases??"",inherited=""){
  const base=fixed(inherited),child=fixed(own);
  const family=row.parent;
  const flexible=/three different (?:ability )?scores|increase one (?:ability )?score by 2|one score to increase by 2/i;
  const replacement=family==="Human"||family==="Half-Orc"&&!!own||family==="Half-Elf"&&!!own||
    flexible.test(own)||Object.values(child).reduce((a,b)=>a+b,0)>=3;
  if(replacement)for(const key of Object.keys(base))delete base[key];
  if(family==="Tiefling"&&own)delete base.INT;
  if(/^Either /i.test(own))delete child.CHA;
  for(const key of Object.keys(child)){
    if(child[key]===base[key]&&!/further/i.test(own))delete child[key];
    else if(child[key]>0&&!/further/i.test(own))delete base[key];
  }
  const scores=Object.keys({...base,...child}).map(k=>{
    const amount=(base[k]??0)+(child[k]??0);
    return k+" "+(amount>=0?"+":"")+amount;
  });
  const halfElf=row.name==="Half-Elf"||family==="Half-Elf"&&!own;
  const choiceTwo=halfElf||row.name==="Variant Human"||/two different ability scores of your choice/i.test(own);
  const flexibleChoice=flexible.test(own)||!replacement&&flexible.test(inherited);
  const choice=choiceTwo?"Two different +1s":flexibleChoice?( /three different/i.test(own+" "+inherited)?"+2 / +1 or +1 / +1 / +1":"+2 / +1"):
    /other than Constitution/i.test(own)?"+2 except CON":/Either Intelligence or Charisma/i.test(own)?"+1 INT or CHA":
    /\+2, Choice/i.test(own)?"+1 of your choice":/choice|either/i.test(own)?own:"";
  return {base,child,halfElf,choiceTwo,flexibleChoice,label:[...scores,choice].filter(Boolean).join(", ")};
}

export function raceFacts(row:Row,data:Article,parent?:Article){
  const facts={...parent?.facts,...data.facts};
  if(row.section==="Species"&&row.edition===2014){
    const bonus=raceBonuses(row,increaseText(data),parent?increaseText(parent):"");
    if(bonus.label)facts.Abilities=bonus.label;
  }
  return facts;
}
