import type {Article,Row} from "./Compendium";
import {artisan,skills,type Feature,type Option,type Rules} from "./classRules.ts";

const languages="Abyssal|Celestial|Deep Speech|Draconic|Dwarvish|Elvish|Giant|Gnomish|Goblin|Halfling|Infernal|Orc|Primordial|Sylvan|Undercommon".split("|");
const named=(names:string[])=>names.map(name=>({name,id:name}));

export function subclassPlan(row:Row,data:Article,level:number,rules:Rules,known:string[],skillText:string,values:Record<string,string>){
  const arrows=data.blocks.find(([h])=>/^Arcane Shot(s| Options)$/.test(h))?.[1].split("\n").flatMap(line=>{
    const m=line.match(/^([\w ]+ Arrow)\. (.+)$/);
    return m?[{name:m[1],level:3,text:[m[2]],ua:false}]:[];
  });
  const guide:Article["choices"]=data.choices??(arrows?.length?{title:"Arcane Shot Options",items:arrows}:undefined);
  const features:(Feature&{table?:string[][]})[]=[];
  const picks:Record<string,string>={};
  const trained=[...known],learned:string[]=[];
  const used=new Set<string>();
  let current=Number.parseInt(data.facts["First level"])||3;
  data.blocks.forEach(([heading,body],index)=>{
    if(heading==="Overview")return;
    const match=heading.match(/^Levels? ([\d, ]+) · (.+)$/);
    if(match)current=Number(match[1].split(",")[0]);
    const name=match?.[2]??heading;
    if(arrows?.length&&/^Arcane Shot(s| Options)$/.test(name))return;
    const grid=data.tables?.[index];
    const table=grid&&/^(Artificer|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard) Levels?$/i.test(grid[0][0])
      ?grid.filter((cells,i)=>!i||!(parseInt(cells[0])>level)):grid;
    if(table?.length===1)return;
    if(current>level)return;
    const feature={name,level:current,body:table?"":body,table,fields:[] as Feature["fields"]};
    features.push(feature);
    function choose(label:string,options:Option[],count=1){
      for(let i=1;i<=count;i++){
        const key=index+":"+label+i;
        const pool=options.filter(o=>!used.has(o.id)&&!trained.includes(o.id));
        const picked=pool.find(o=>o.id===values[key]);
        if(picked){
          picks[key]=picked.id;
          used.add(picked.id);
          if(skills.includes(picked.id)){trained.push(picked.id);learned.push(picked.id)}
        }
        feature.fields.push({label:label+" "+i,key,options:pool,blocked:options.filter(o=>!pool.includes(o))});
      }
    }
    const listed=skills.filter(s=>body.includes(s));
    const classSkills=skills.filter(s=>/any/i.test(skillText)||skillText.includes(s));
    if(name==="Bonus Proficiencies"&&/three skills/i.test(body))choose("Bonus skills",named(skills),3);
    else if(/skills available to/i.test(body))choose("Bonus skill",named(classSkills));
    else if(/^(Bonus Proficienc(y|ies)|Blessings of Knowledge|Implement of Peace|Otherworldly Glamour\.?|Acolyte of Nature|Acolyte of Strength|Genie's Splendor|Enchanting Conversationalist|Arcane Archer Lore|Archer's Lore|Eloquent Apprentice)$/.test(name)&&listed.length>1){
      const pool=/alternatively.*language/is.test(body)?[...listed,...languages]:listed;
      choose(pool===listed?"Bonus skills":"Skill or language",named(pool),name==="Blessings of Knowledge"?2:1);
    }
    if(/two languages of your choice/i.test(body))choose("Languages",named(languages),2);
    if(/gaming set of your choice/i.test(body))choose("Gaming set",named(["Dice Set","Dragonchess Set","Playing Card Set","Three-Dragon Ante Set"]));
    if(/^(Student of War|Blessings of Knowledge)$/.test(name)&&/artisan/i.test(body))choose("Artisan’s tools",named(artisan));
    if(table&&/Draconic Ancestry/i.test(name))choose("Dragon ancestry",table.slice(1).map(([id,...rest])=>({id,name:id,detail:rest.join(" · ")})));
    if(/^(Totem Spirit|Aspect of the Beast|Totemic Attunement|Hunter's Prey|Defensive Tactics|Multiattack|Superior Hunter's Defense|Aspect of the Wilds|Fighting Style|Land's Stride)$/.test(name)){
      const options=body.split("\n").slice(1).flatMap(line=>{
        const parts=line.match(/^([A-Z][\w '’()-]{1,39})\. (.+)$/);
        return parts?[{id:index+":"+parts[1],name:parts[1],detail:parts[2]}]:[];
      });
      if(options.length>1){
        choose(name,options);
        feature.body=body.split("\n").filter(line=>!options.some(o=>line.startsWith(o.name+". "))).join("\n");
      }
    }
    if(/^(Additional Magical Secrets|Magical Discoveries|Spellcasting|Pact Magic)$/.test(name))
      feature.body+="\nChoose spells and cantrips in Step 8.";
  });
  if(guide&&level>=3){
    const battle=row.name==="Battle Master", arcane=row.name==="Arcane Archer";
    const count=battle?3+2*[7,10,15].filter(l=>level>=l).length:arcane?2+[7,10,15,18].filter(l=>level>=l).length:1+[6,11,17].filter(l=>level>=l).length;
    const options=guide.items.filter(i=>i.level<=level&&(!rules.noUA||!i.ua)&&i.name!=="Elemental Attunement")
      .map(i=>({id:i.name,name:i.name,detail:[i.prerequisite,i.ki!==undefined?i.ki+" ki":null,...i.text].filter(Boolean).join("\n")}));
    const fields:Feature["fields"]=[];
    for(let i=1;i<=count;i++){
      const key="guide:"+i;
      const pool=options.filter(o=>!used.has(o.id));
      if(pool.some(o=>o.id===values[key])){picks[key]=values[key];used.add(values[key])}
      fields.push({key,label:guide.title+" "+i,options:pool});
    }
    features.unshift({level:3,name:guide.title,body:guide.intro||"",fields});
  }
  return {features,picks,learned};
}
