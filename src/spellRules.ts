import {totalLevel,combinedSlots,type Track} from "./multiclass.ts";
import type {Article,Row} from "./Compendium";
import type {ClassDraft} from "./classRules.ts";
import type {Origin} from "./originRules.ts";

export type SpellPicks={spells:Record<string,string[]>;settings:Record<string,string>};
export type SpellDraft={edition?:2014|2024;books?:Partial<Record<2014|2024,SpellPicks>>};
export type SpellSource={row:Row;data:Article};
export type SpellContext={extra?:Track[];catalog:Row[];base:SpellSource;sub?:SpellSource;race?:SpellSource;parent?:SpellSource;bg?:SpellSource;origin?:Origin;background?:Origin;training:ClassDraft;feats:Row[]};
export type SpellPool={key:string;label:string;count:number;options:Row[];chosen:Row[];prepare?:boolean};
export type SpellGroup={key:string;name:string;notes:string[];grants:{name:string;row?:Row;enhancement:boolean}[];
  settings:{key:string;label:string;options:string[];value:string}[];pools:SpellPool[]};
export const rank=(r:Row)=>Number(r.topic.split(" ")[1])||0;
const canonical=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]/g,"");
const lists=(r:Row)=>r.classes?.split(", ")??[];
const mental=["Intelligence","Wisdom","Charisma"];
const classes=["Bard","Cleric","Druid","Sorcerer","Warlock","Wizard"];
const number=(s?:string)=>parseInt(s||"")||0;
function classSpells(ctx:SpellContext,draft:SpellPicks,modifiers:Record<string,number|undefined>,character:number,secondary=false,pactLevel=0){
  const {base,sub,race,parent,bg,origin,background,training}=ctx;
  const {level,picks}=training;
  const name=base.row.name.replace(", Revised","");
  const modern=base.row.edition===2024;
  const catalog=[...new Map(ctx.catalog.map(r=>[canonical(r.name),r])).values()].sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name));
  const names=[...catalog].sort((a,b)=>b.name.length-a.name.length);
  const find=(s:string)=>catalog.find(r=>canonical(r.name)===canonical(s));
  const groups:SpellGroup[]=[];
  function group(key:string,name:string){
    const g:SpellGroup={key,name,notes:[],grants:[],settings:[],pools:[]};
    groups.push(g);
    return g;
  }
  function setting(g:SpellGroup,label:string,options:string[],fallback=""){
    const key=g.key+":"+label;
    const value=options.includes(draft.settings[key])?draft.settings[key]:fallback;
    if(!g.settings.some(s=>s.key===key))g.settings.push({key,label,options,value});
    return value;
  }
  function grant(g:SpellGroup,s:string,enhancement=false){
    const label=s.trim().replace(/\*+$/,"");
    if(!label||label==="—"||g.grants.some(a=>canonical(a.name)===canonical(label)))return;
    const row=find(label);
    g.grants.push({name:row?.name??label,row,enhancement});
  }
  function pool(g:SpellGroup,label:string,count:number,filter:(r:Row)=>boolean,prepare=false){
    if(count>0)g.pools.push({label,count,options:catalog.filter(filter),key:g.key+":"+label,chosen:[],prepare});
  }
  const main=group(base.row.id,name+" spell list");
  const extra=new Set<string>();
  const specialty=sub&&group(sub.row.id,sub.row.name);
  const third=sub&&["Arcane Trickster","Eldritch Knight"].includes(sub.row.name);
  const profane=sub?.row.name==="Order of the Profane Soul";
  const thirdTable=profane?sub.data.tables?.[0]:third&&sub?Object.values(sub.data.tables??{}).find(t=>t[0].includes("1st")):undefined;
  const progress=base.data.progression;
  const titles=thirdTable?.[0]??progress?.titles??[];
  const line=thirdTable?.find(r=>number(r[0])===level)??progress?.values[level-1]??[];
  const stat=(title:string)=>number(line[titles.indexOf(title)]);
  const slots=Array.from({length:9},(_,i)=>{
    const at=titles.findIndex(t=>new RegExp("^(Slot )?"+(i+1)+"(st|nd|rd|th)$").test(t));
    return stat("Slot Level")===i+1?stat("Spell Slots"):number(line[at]);
  });
  const max=slots.findLastIndex(n=>n>0)+1;
  const classList=profane?"Warlock":third?"Wizard":name;
  const casting=profane?(picks["1:Hemocraft ability"]?.startsWith("Wisdom")?"WIS":"INT"):third?"INT":base.data.facts.Spellcasting;
  let cantrips=third?(level>=10?3:2):stat("Cantrips")||stat("Cantrips Known");
  if(pactLevel&&(profane||name==="Warlock")){
    main.notes.push("Pact Magic uses Warlock level "+pactLevel+" for slots and total cantrips, including one third of Blood Hunter levels.");
    cantrips=profane?0:pactLevel>=10?4:pactLevel>=4?3:2;
  }
  let prepared=stat("Prepared Spells")||stat("Spells Known");
  if(max&&!prepared&&casting){
    const modifier=modifiers[casting];
    if(modifier===undefined)main.notes.push("Set "+casting+" in Step 7 to calculate your prepared spell limit.");
    else prepared=Math.max(1,modifier+(name==="Paladin"?Math.floor(level/2):name==="Artificer"?Math.floor(level/2):level));
  }
  if(Object.values(picks).some(v=>["Magician","Thaumaturge"].includes(v)))cantrips++;
  if(third&&specialty&&sub?.row.name==="Arcane Trickster")grant(specialty,"Mage Hand");
  function spellTables(source:SpellSource,g:SpellGroup){
    const grids=Object.entries(source.data.tables??{});
    const landNames=grids.filter(([,t])=>t[0][1]==="Circle Spells").map(([i])=>source.data.blocks[Number(i)][0]);
    const land=landNames.length>1?setting(g,"Land",landNames):undefined;
    for(const [index,table] of grids){
      const [head,...lines]=table;
      if(head[0]==="Giant Type"&&head[1]==="Spells at 1st Level"){
        const type=setting(g,"Giant type",lines.map(r=>r[0]));
        const current=lines.find(r=>r[0]===type);
        if(current)for(const s of current.slice(1,level>=3?3:2).join(", ").split(", "))grant(g,s);
        continue;
      }
      if(!/spells?( \(All\))?$/i.test(head[1]||"")||!head[0].includes("Level")||/Ki Points/.test(head[1]))continue;
      if(land!==undefined&&head[1]==="Circle Spells"&&source.data.blocks[Number(index)][0]!==land)continue;
      const expanded=head[0]==="Spell Level";
      const columns=[1];
      if(head[1]==="Full Moon Spells")columns.push(2,3);
      if(head[1]==="Genie Spells"||head[1]==="Spells (All)"){
        const choice=setting(g,"Spell tradition",head.slice(2));
        if(choice)columns.push(head.indexOf(choice));
      }
      for(const row of lines){
        if(number(row[0])>(expanded?max:level))continue;
        for(const col of columns)for(const spell of (row[col]||"").split(/,\s*/)){
          const label=spell.replace(/ \(warm shield only\)/i,"");
          if(expanded)extra.add(canonical(label));
          else grant(g,label);
        }
      }
      if(expanded)g.notes.push("This source expands your class list. Choose those spells above.");
    }
  }
  if(sub&&specialty){
    spellTables(sub,specialty);
    for(const [heading,body] of sub.data.blocks){
      const at=heading.match(/^Levels? (\d+)/);
      if(!at||number(at[1])>level)continue;
      for(const match of body.matchAll(/you (?:always have|know|learn) the ([\w’' /-]{1,60}?) (?:spells?|cantrips?)\b/gi)){
        for(const label of match[1].split(" and "))if(find(label))grant(specialty,label);
      }
    }
    if(sub.row.name==="College of Lore"&&level>=6){
      const revised=sub.row.edition===2024;
      pool(specialty,revised?"Magical Discoveries":"Additional Magical Secrets",2,r=>rank(r)<=max&&(!revised||lists(r).some(c=>["Cleric","Druid","Wizard"].includes(c))));
    }
    const fixed:Record<string,[number,string][]>={
      "College of Glamour":[[3,"Charm Person"],[3,"Mirror Image"]],
      "School of Illusion":[[2,"Minor Illusion"]],"Illusionist":[[3,"Minor Illusion"]],
      "Arcana Domain":[[1,"Detect Magic"],[1,"Magic Missile"]],
      "Light Domain":[[1,"Light"]],"Grave Domain":[[1,"Spare the Dying"]],
      "Circle of the Stars":[[2,"Guidance"],[2,"Guiding Bolt"]],
      "Way of Shadow":[[3,"Minor Illusion"]],"Warrior of Shadow":[[3,"Minor Illusion"],[3,"Darkness"]],
      "Soulknife":[],"The Celestial":[[1,"Light"],[1,"Sacred Flame"]]
    };
    if(sub.row.name!=="College of Glamour"||sub.row.edition===2024)
      for(const [at,s] of fixed[sub.row.name]??[])if(level>=at)grant(specialty,s);
    if(sub.row.name==="Nature Domain")pool(specialty,"Druid cantrip",1,r=>!rank(r)&&lists(r).includes("Druid"));
    if(sub.row.name==="Arcana Domain"&&sub.row.edition===2014)pool(specialty,"Wizard cantrips",2,r=>!rank(r)&&lists(r).includes("Wizard"));
  }
  if(modern){
    if(name==="Artificer")grant(main,"Mending");
    if(name==="Ranger")grant(main,"Hunter's Mark");
    if(name==="Druid")grant(main,"Speak with Animals");
    if(name==="Paladin"&&level>=2)grant(main,"Divine Smite");
    if(name==="Paladin"&&level>=5)grant(main,"Find Steed");
    if(name==="Warlock"&&level>=9)grant(main,"Contact Other Plane");
  }
  if(name==="Warlock"){
    for(const n of [6,7,8,9])if(level>=2*n-1)pool(main,"Mystic Arcanum · Level "+n,1,r=>rank(r)===n&&lists(r).includes("Warlock"));
    const invocations=Object.values(picks);
    if(invocations.includes("Pact of the Tome")||invocations.includes("Tome")){
      pool(main,"Book of Shadows cantrips",3,r=>!rank(r));
      if(modern)pool(main,"Book of Shadows rituals",2,r=>rank(r)===1&&!!r.ritual);
    }
    for(const [feature,s] of Object.entries({"Pact of the Chain":"Find Familiar","Chain":"Find Familiar","Armor of Shadows":"Mage Armor","Fiendish Vigor":"False Life","Mask of Many Faces":"Disguise Self","Misty Visions":"Silent Image","Otherworldly Leap":"Jump","Ascendant Step":"Levitate","Whispers of the Grave":"Speak with Dead","Visions of Distant Realms":"Arcane Eye","Witch Sight":""}))
      if(s&&invocations.includes(feature))grant(main,s);
  }
  const bgGroup=bg&&group(bg.row.id,"Background · "+bg.row.name);
  if(bg&&bgGroup)spellTables(bg,bgGroup);
  const raceGroup=race&&group(race.row.id+":"+origin?.lineage,"Species / Race · "+(origin?.lineage||race.row.name));
  if(race&&raceGroup){
    const g=raceGroup;
    const lineageGrant=origin?.lineage==="High Elf"&&race.row.edition===2024;
    const lineage=origin?.lineage;
    const sources=parent&&parent.row.name!=="Tiefling"?[parent,race]:[race];
    for(const source of sources){
      spellTables(source,g);
      for(const table of Object.values(source.data.tables??{})){
        if(!["Lineage","Legacy"].includes(table[0][0]))continue;
        const entry=table.find(r=>r[0]===lineage);
        if(!entry)continue;
        const cantrip=entry[1].match(/(?:know|learn) the (.+?) cantrip/i)?.[1];
        if(cantrip&&lineageGrant){
          const mode=setting(g,"High Elf cantrip",["Prestidigitation","Replace with a Wizard cantrip"],"Prestidigitation");
          if(mode==="Prestidigitation")grant(g,cantrip);
          else pool(g,"Replacement Wizard cantrip",1,r=>!rank(r)&&lists(r).includes("Wizard")&&r.name!==cantrip);
        }else if(cantrip)grant(g,cantrip);
        if(character>=3)grant(g,entry[2]);
        if(character>=5)grant(g,entry[3]);
        setting(g,"Spellcasting ability",mental);
      }
      for(const [i,[heading,text]] of source.data.blocks.entries()){
        if(source.data.tables?.[i]||heading==="Overview")continue;
        if(["Forest Gnome","Rock Gnome"].includes(heading)&&heading!==lineage)continue;
        if(heading==="Draconic Sorcery"&&origin?.picks["Kobold Legacy0"]!==heading)continue;
        if(/cantrip of your choice|one cantrip from|choose one cantrip/i.test(text)){
          const list=classes.find(c=>new RegExp(c+" spell list","i").test(text));
          if(list)pool(g,list+" cantrip",1,r=>!rank(r)&&lists(r).includes(list));
        }
        if(/intelligence, wisdom, or charisma/i.test(text)&&/spellcasting ability/i.test(text))setting(g,"Spellcasting ability",mental);
        else if(/(Charisma|Intelligence|Wisdom|Constitution) is your spellcasting ability/i.test(text)){
          const ability=text.match(/(Charisma|Intelligence|Wisdom|Constitution) is your spellcasting ability/i)![1];
          if(!g.notes.includes(ability+" spellcasting"))g.notes.push(ability+" spellcasting");
        }
        for(const sentence of text.split(/[.\n]/)){
          if(!/\b(?:know|learn|cast|always have)\b/i.test(sentence)||/once you cast|after you cast|you can't|you can’t/i.test(sentence))continue;
          const at=sentence.match(/(\d+)(?:st|nd|rd|th) level|level (\d+)/i);
          if(at&&Number(at[1]||at[2])>character)continue;
          const clean=sentence.replace(/[’]/g,"'").toLowerCase();
          for(const prefix of clean.matchAll(/\b(?:know|learn|cast|always have)(?: the| both| also)? /g)){
            let tail=clean.slice(prefix.index+prefix[0].length);
            while(tail){
              const match=names.find(r=>{
                const n=r.name.toLowerCase();
                return tail.startsWith(n)&&!/[a-z]/.test(tail[n.length]||" ");
              });
              if(!match)break;
              grant(g,match.name);
              const rest=tail.slice(match.name.length);
              if(!/^, |^ and /.test(rest))break;
              tail=rest.replace(/^,? (?:and )?(?:the )?/,"");
            }
          }
        }
      }
    }
    if(race.row.name==="Sable Elf"){
      const school=setting(g,"School",[...new Set(catalog.map(r=>r.school||"").filter(Boolean))].sort());
      if(school)pool(g,"School cantrip",1,r=>!rank(r)&&r.school===school);
    }
    if(race.row.name==="Astral Elf")pool(g,"Astral Fire",1,r=>["Dancing Lights","Light","Sacred Flame"].includes(r.name));
    if(race.row.name==="Kobold"&&origin?.picks["Kobold Legacy0"]==="Draconic Sorcery"&&!g.pools.length)
      pool(g,"Sorcerer cantrip",1,r=>!rank(r)&&lists(r).includes("Sorcerer"));
  }

  function feat(g:SpellGroup,raw:string,edition:number,bonus?:string){
    const type=canonical(raw);
    if(type.startsWith("magicinitiate")){
      const fixed=raw.match(/\((\w+)\)/)?.[1]||(bg?.row.name==="Astral Drifter"&&g===bgGroup?"Cleric":"");
      const list=fixed||setting(g,"Spell list",edition===2024?["Cleric","Druid","Wizard"]:classes);
      if(edition===2024)setting(g,"Spellcasting ability",mental);
      else if(list)g.notes.push(({Cleric:"Wisdom",Druid:"Wisdom",Wizard:"Intelligence"} as Record<string,string>)[list]??"Charisma");
      if(list){
        pool(g,list+" cantrips",2,r=>!rank(r)&&lists(r).includes(list));
        pool(g,list+" level 1 spell",1,r=>rank(r)===1&&lists(r).includes(list));
      }
    }else if(type==="telekinetic"){
      grant(g,"Mage Hand",true);
      g.notes.push("Mage Hand can also be learned separately. Telekinetic enhances the spell without adding a second entry.");
    }else if(type==="telepathic")grant(g,"Detect Thoughts");
    else if(type==="feytouched"||type==="shadowtouched"){
      const fey=type==="feytouched";
      grant(g,fey?"Misty Step":"Invisibility");
      const schools=fey?["Divination","Enchantment"]:["Illusion","Necromancy"];
      pool(g,schools.join(" or ")+" · Level 1",1,r=>rank(r)===1&&schools.includes(r.school??""));
    }else if(type==="ritualcaster"){
      const list=edition===2014?setting(g,"Ritual list",classes):"";
      if(edition===2024)setting(g,"Spellcasting ability",mental);
      if(list||edition===2024)pool(g,"Level 1 rituals",edition===2024?2+Math.floor((level-1)/4):2,r=>!!r.ritual&&rank(r)===1&&(!list||lists(r).includes(list)));
    }else if(type==="aberrantdragonmark"){
      pool(g,"Sorcerer cantrip",1,r=>!rank(r)&&lists(r).includes("Sorcerer"));
      pool(g,"Sorcerer spell",1,r=>rank(r)===1&&lists(r).includes("Sorcerer"));
      g.notes.push("Constitution spellcasting");
    }else if(type==="blessedwarrior"||type==="druidicwarrior"){
      const list=type==="blessedwarrior"?"Cleric":"Druid";
      pool(g,list+" cantrips",2,r=>!rank(r)&&lists(r).includes(list));
    }else if(type==="woodelfmagic"){
      pool(g,"Druid cantrip",1,r=>!rank(r)&&lists(r).includes("Druid"));
      grant(g,"Longstrider");grant(g,"Pass without Trace");
    }else if(type==="drowhighmagic"){
      for(const s of ["Detect Magic","Levitate","Dispel Magic"])grant(g,s);
    }else if(type==="svirfneblinmagic"){
      for(const s of ["Nondetection","Blindness/Deafness","Blur","Disguise Self"])grant(g,s);
    }else if(type==="strixhaveninitiate"){
      const colleges:Record<string,string[][]>={
        Lorehold:[["Light","Sacred Flame","Thaumaturgy"],["Cleric","Wizard"]],
        Prismari:[["Fire Bolt","Prestidigitation","Ray of Frost"],["Bard","Sorcerer"]],
        Quandrix:[["Druidcraft","Guidance","Mage Hand"],["Druid","Wizard"]],
        Silverquill:[["Sacred Flame","Thaumaturgy","Vicious Mockery"],["Bard","Cleric"]],
        Witherbloom:[["Chill Touch","Druidcraft","Spare the Dying"],["Druid","Wizard"]]
      };
      const college=Object.keys(colleges).find(c=>g===bgGroup&&bg?.row.name.startsWith(c))||setting(g,"College",Object.keys(colleges));
      setting(g,"Spellcasting ability",mental);
      if(college){
        const [names,allowed]=colleges[college];
        pool(g,college+" cantrips",2,r=>names.includes(r.name));
        pool(g,college+" level 1 spell",1,r=>rank(r)===1&&lists(r).some(c=>allowed.includes(c)));
      }
    }
    if(type==="spellsniper"&&edition===2014){
      const list=setting(g,"Spell list",classes);
      if(list)pool(g,"Attack cantrip",1,r=>lists(r).includes(list)&&!rank(r)&&!!r.spellAttack);
    }
    if(type==="initiateofhighsorcery"){
      const moon=setting(g,"Moon",["Nuitari","Lunitari","Solinari"]);
      const spells:Record<string,string[]>={Nuitari:["False Life","Hex","Ray of Sickness","Dissonant Whispers"],Lunitari:["Color Spray","Disguise Self","Feather Fall","Longstrider"],Solinari:["Comprehend Languages","Detect Evil and Good","Protection from Evil and Good","Shield"]};
      pool(g,"Wizard cantrip",1,r=>!rank(r)&&lists(r).includes("Wizard"));
      if(moon)pool(g,"Moon spells",2,r=>spells[moon].includes(r.name));
      setting(g,"Spellcasting ability",mental);
    }
    if(bonus&&(g.grants.length||g.pools.length))g.notes.push(bonus+" spellcasting");
  }
  const bgFeat=background?.picks["Granted feat0"]||bg?.data.facts.Feat;
  if(bg&&bgGroup&&bgFeat&&!/, | or a Dark Gift/.test(bgFeat)){
    bgGroup.notes.push(bgFeat);
    feat(bgGroup,bgFeat,bg.row.edition);
  }
  const chosenFeats=Object.entries(picks).filter(([k])=>number(k)<=level);
  for(const [key,id] of chosenFeats){
    const f=ctx.feats.find(r=>r.id===id);
    if(!f)continue;
    const g=group((secondary?base.row.id+":":"")+key+":"+id,(f.topic==="Epic boon"?"Epic boon":"Feat")+" · "+f.name);
    feat(g,f.name,f.edition,picks[number(key)+":Ability bonus 1"]);
    if(!g.pools.length&&!g.grants.length&&!g.settings.length&&/magic|spell|mark of|arcane/i.test(f.name))
      g.notes.push("No specific spell grants are recorded for this entry. Check its compendium description.");
  }
  const originFeat=origin?.picks["Origin feat0"]||origin?.picks.Feat0;
  if(originFeat&&race){
    const [label,source]=originFeat.split(" · ");
    const f=ctx.feats.find(r=>r.name===label&&(source?r.source===source:r.edition===race.row.edition));
    feat(group(race.row.id+":"+originFeat,"Species feat · "+label),label,f?.edition??race.row.edition);
  }
  if(name==="Bard"&&modern&&level>=10)main.notes.push("Magical Secrets also opens the Cleric, Druid and Wizard lists.");
  const secrets=name==="Bard"&&!modern?2*[10,14,18].filter(n=>level>=n).length:0;
  const onList=(r:Row)=>lists(r).includes(classList)||extra.has(canonical(r.name))||
    (modern&&name==="Bard"&&level>=10&&lists(r).some(c=>["Cleric","Druid","Wizard"].includes(c)));
  const regular=main.pools.splice(0);
  pool(main,"Cantrips",cantrips,r=>!rank(r)&&onList(r));
  const legal=(r:Row)=>rank(r)>0&&rank(r)<=max&&onList(r);
  if(name==="Wizard"){
    pool(main,"Spellbook",6+(level-1)*2,legal);
    if(level>=18)for(const n of [1,2])
      pool(main,"Spell Mastery · Level "+n,1,r=>rank(r)===n&&(!modern||!!r.actionCast),true);
    if(level>=20)pool(main,"Signature Spells",2,r=>rank(r)===3,true);
  }
  if(third&&sub?.row.edition===2014){
    const schools=sub.row.name==="Arcane Trickster"?["Enchantment","Illusion"]:["Abjuration","Evocation"];
    const free=[3,8,14,20].filter(n=>level>=n).length;
    pool(main,schools.join(" or "),prepared-free,r=>legal(r)&&schools.includes(r.school??""));
    pool(main,"Other Wizard spells",free,legal);
  }else pool(main,stat("Spells Known")?"Known spells":"Prepared spells",prepared-secrets,legal,name==="Wizard");
  if(secrets)pool(main,"Magical Secrets",secrets,r=>rank(r)<=max);
  main.pools.push(...regular);
  return {groups,slots,casting,prepared,cantrips,profane,third:!!third,name,level,max};
}
export function spellPlan(ctx:SpellContext,draft:SpellPicks,modifiers:Record<string,number|undefined>={}){
  const character=totalLevel(ctx),modern=ctx.base.row.edition===2024;
  const tracks=[ctx,...ctx.extra??[]];
  const soul=tracks.find(c=>c.sub?.row.name==="Order of the Profane Soul");
  const warlock=tracks.find(c=>c.base.row.name==="Warlock");
  const pactLevel=soul&&warlock?warlock.training.level+Math.floor(soul.training.level/3):0;
  const parts=tracks.map((c,i)=>classSpells(i?{...c,feats:ctx.feats,catalog:ctx.catalog}:ctx,draft,modifiers,character,!!i,pactLevel));
  const combined=combinedSlots(parts,modern);
  const {slots,pact,effective}=parts.length===1&&!parts[0].profane?{slots:parts[0].slots,pact:[],effective:undefined}:combined;
  const groups=parts.flatMap(p=>p.groups);
  const {casting,prepared,cantrips}=parts[0];
  const taken=new Set(groups.flatMap(g=>g.grants.filter(s=>!s.enhancement).map(s=>canonical(s.name))));
  const book=new Set<string>();
  const alwaysPrepared=new Set<string>();
  for(const g of groups)for(const p of g.pools){
    p.options=p.options.filter(r=>p.prepare?book.has(r.id)&&!alwaysPrepared.has(r.id):!taken.has(canonical(r.name)));
    for(const id of new Set(draft.spells[p.key]??[])){
      const r=p.options.find(r=>r.id===id);
      if(!r||p.chosen.length>=p.count)continue;
      p.chosen.push(r);
      if(p.label==="Spellbook")book.add(id);
      if(p.label==="Signature Spells"||modern&&p.label.startsWith("Spell Mastery"))alwaysPrepared.add(id);
      taken.add(canonical(r.name));
    }
  }
  for(const g of groups)for(const p of g.pools)if(!p.prepare)
    p.options=p.options.filter(r=>!taken.has(canonical(r.name))||p.chosen.includes(r));
  const all=new Map<string,{name:string;row?:Row;sources:string[]}>();
  function record(label:string,row:Row|undefined,source:string){
    const key=canonical(label);
    const entry=all.get(key)??{name:label,row,sources:[] as string[]};
    if(!entry.sources.includes(source))entry.sources.push(source);
    all.set(key,entry);
  }
  for(const g of groups){
    for(const grant of g.grants)record(grant.name,grant.row,g.name);
    for(const p of g.pools)for(const r of p.chosen)record(r.name,r,g.name+" · "+p.label);
  }
  return {groups,slots,pact,effective,parts,casting,prepared,cantrips,all:[...all.values()].sort((a,b)=>(a.row?rank(a.row):10)-(b.row?rank(b.row):10)||a.name.localeCompare(b.name))};
}

export function hasSpells(group:SpellGroup){
  return !!(group.grants.length||group.pools.length||group.settings.length);
}
