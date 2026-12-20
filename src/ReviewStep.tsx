import {empower,protect,relics,itemSpells,type MagicItem} from "./magicRules";
import {MagicDetail} from "./MagicItems";
import {useGearNames} from "./useGearNames";
import {useResource} from "./useResource";
import {aidBonus,spellSpeed} from "./spellEffects";
import {raceFacts} from "./raceRules";
import {SkillText} from "./SkillText";
import {classes,totalLevel} from "./multiclass";
import {lazy,Suspense} from "react";
import type {Session} from "./PlaySheet";
const PlaySheet=lazy(()=>import("./PlaySheet"));
import type {ReactNode} from "react";
import type {Row} from "./Compendium";
import type {Rules,Feature} from "./classRules";
import {hasSpells,spellPlan,type SpellContext,type SpellPicks,type SpellSource} from "./spellRules";
import {totals,type Scores} from "./abilityRules";
import {checks,defense,gearSources,healthPlan,signed,type Health} from "./characterStats";
import type {Inventory} from "./equipment";
import {ProfileSummary,type Profile} from "./AppearanceStep";
import SkillStats from "./SkillStats";

import {OriginTable} from "./OriginDisplay";
import {FeatureText} from "./ClassInfo";

function Facts({entries,descriptions}:{entries:Record<string,string>;descriptions?:Map<string,string|undefined>}){
  return <div className="trait-lines">{Object.entries(entries).filter(([,v])=>v).map(([key,v])=><div key={key}><strong>{key}</strong>{descriptions?.get(key)?<details><summary>{v}</summary><div className="class-body"><FeatureText text={descriptions.get(key)!}/></div></details>:<span>{/skill|expertise|proficiency/i.test(key)?<SkillText text={v}/>:v}</span>}</div>)}</div>
}
function Source({source}:{source:SpellSource}){
  const {row,data}=source;
  return <><h3>{row.name} · {row.title} · {row.edition}</h3>
    <Facts entries={data.facts}/>
    {data.blocks.map(([h,b],i)=><details key={i}><summary>{h}</summary><div className="class-body">
      {data.tables?.[i]?<OriginTable title={h} grid={data.tables[i]}/>:<FeatureText text={b}/>}
    </div></details>)}</>
}
function Features({features,picks}:{features:(Feature&{table?:string[][]})[];picks:Record<string,string>}){
  return <>{features.map((f,i)=><div key={i}>
    <details><summary>Level {f.level} · {f.name}</summary><div className="class-body">
      {f.table?<OriginTable title={f.name} grid={f.table}/>:<FeatureText text={f.body||"See choices below."}/>}
    </div></details>
    {!!f.fields.length&&<Facts descriptions={new Map(f.fields.map(field=>[field.label,field.options.find(o=>o.id===picks[field.key])?.detail]))} entries={Object.fromEntries(f.fields.map(field=>[field.label,field.options.find(o=>o.id===picks[field.key])?.name??(field.later?"Deferred":"Not chosen")]))}/>}
  </div>)}</>
}

export type ReviewProps={savedPlay?:Session["state"];session?:Session;action:ReactNode;identity:ReactNode;ctx:SpellContext;rows:Row[];rules:Rules;health?:Health;profile?:Profile;inventory?:Inventory;scores:Scores;book:SpellPicks;edit?:(n:number)=>void};
export default function ReviewStep({savedPlay,session,action,identity,ctx,rows,rules,health,profile,inventory,scores,book,edit}:ReviewProps){
  const {base,origin,background,training,race,parent,bg,sub}=ctx;
  const sourceGear=gearSources(ctx,inventory);
  const oldName=useGearNames(!session&&sourceGear.some(g=>g.edition===2014&&g.items.length)?2014:undefined);
  const newName=useGearNames(!session&&sourceGear.some(g=>g.edition===2024&&g.items.length)?2024:undefined);
  const kitItems=sourceGear.flatMap(g=>{
    const edition=g.label==="Background"?bg?.row.edition:g.label==="Class"?base.row.edition:race?.row.edition;
    return edition?g.items.map(i=>({...i,edition,type:"",image:"",description:"",...inventory?.kitMagic?.[i.id]})):[];
  });
  const items=[...inventory?.items??[],...kitItems];
  const editions=new Set(items.map(i=>i.edition??base.row.edition));
  const catalog=useResource<MagicItem[]>(items.length?"/api/magic-items"+(editions.size===1?"?edition="+[...editions][0]:""):"");
  const magic=relics(catalog.data??[],{...inventory,picks:inventory?.picks??{},items},ctx.base.row.edition,(session?.state??savedPlay)?.removed);
  const itemCasting=magic.filter(r=>itemSpells(r).length);
  const names=new Set(magic.filter(r=>r.active).map(r=>r.data.name));
  for(const r of magic)if(r.active){
    names.add(r.data.name+" · "+r.data.rarity);
    if(r.data.name==="Belt of Giant Strength"&&r.item.variant)names.add("Belt of Giant Strength · "+r.item.variant.slice(-2));
  }
  for(const e of session?.state?.effects??savedPlay?.effects??[])if(!e.other&&e.name.startsWith("Potion of Giant Strength · "))names.add(e.name);
  const stats=totals(ctx,scores);
  empower(stats,names);
  const mods=Object.fromEntries(stats.map(s=>[s.code,s.modifier]));
  const spells=spellPlan(ctx,book,mods);
  const groups=spells.groups.filter(hasSpells);
  const hp=healthPlan(ctx,mods.CON,health);
  const effects=session?.state?.effects??(!edit?savedPlay?.effects:undefined)??[];
  if(hp.total)hp.total+=aidBonus(effects)+(names.has("Berserker Axe")?totalLevel(ctx):0);
  const ac=defense(ctx,mods,inventory,(session?.state??savedPlay)?.removed,effects,names.has("Robe of the Archmagi"));
  const result=checks(ctx,stats,rows,rules,effects);
  protect(ac,result,names);
  const {plan,spec,pb,initiative}=result;
  const skills=result.groups.flatMap(s=>s.skills);
  const cast=mods[spells.casting];
  const facts=race?raceFacts(race.row,race.data,parent?.data):{};
  const baseSpeed=origin?.lineage==="Wood Elf"&&race?.row.edition===2024?"35 feet":facts.Speed;
  const movement=baseSpeed?.replace(/^\d+/,n=>String(Math.max(+n,names.has("Boots of Striding and Springing")?30:0)+(names.has("Wayfarer's Boots")?10:0)));
  const speed=spellSpeed(movement,effects)?.replace(/^\d+/,n=>String(+n*(names.has("Boots of Speed")?2:1)/(names.has("Shield Of The Tortoise")?2:1)));
  const castingBonus=(cls:string)=>{
    const focus:Record<string,string>={Warlock:"Rod of the Pact Keeper",Bard:"Rhythm Maker's Drum",Wizard:"Arcane Grimoire",Artificer:"All-Purpose Tool",Sorcerer:"Bloodwell Vial",Druid:"Moon Sickle",Ranger:"Moon Sickle"};
    const plus=(name:string)=>names.has(name+" +3")?3:names.has(name+" +2")?2:names.has(name+" +1")?1:0;
    const deck=names.has("Fate Dealer's Deck · Legendary")?3:names.has("Fate Dealer's Deck · Very Rare")?2:Number(names.has("Fate Dealer's Deck"));
    const dc=deck+2*Number(names.has("Robe of the Archmagi"))+plus("Amulet of the Devout")+plus(focus[cls])+(cls==="Bard"&&names.has("Reveler's Concertina")?2:0);
    return {dc,attack:dc+2*Number(names.has("Staff of Power"))+2*Number(names.has("Staff of the Magi"))+Number(names.has("Voyager Staff"))+Number(names.has("Radiance"))+Number(names.has("Skyblinder Staff"))+Number(names.has("Staff of the Ivory Claw"))+plus("Wand of the War Mage")+(names.has("Staff of the Woodlands")?2:0)-(cls==="Bard"&&names.has("Reveler's Concertina")?2:0)};
  };
  const bonus=castingBonus(ctx.base.row.name);
  const overview:Record<string,string>={
    "Maximum HP":String(hp.total??"Pending"),"Armor Class":String(ac.value??"—"),"Initiative":initiative===undefined?"—":signed(initiative),
    "Hit dice":hp.dice,"Proficiency":signed(pb),[speed===baseSpeed?"Base speed":"Speed"]:speed||"—",
    ...Object.fromEntries(["Perception","Insight","Investigation"].map(k=>["Passive "+k,String(skills.find(s=>s.name===k)?.passive??"—")]))
  };
  if(ctx.extra?.length){
    for(const p of spells.parts){
      const m=mods[p.casting];
      if(p.max&&m!==undefined)overview[p.name+" · "+p.casting]="DC "+(8+pb+m+castingBonus(p.name).dc)+" · Attack "+signed(pb+m+castingBonus(p.name).attack);
    }
  }else if(groups.length&&spells.casting)Object.assign(overview,{"Casting ability":spells.casting,"Spell save DC":cast===undefined?"—":8+pb+cast+bonus.dc,"Spell attack":cast===undefined?"—":signed(pb+cast+bonus.attack)});
  function section(n:number,title:string,content:ReactNode){
    return <section><div className="class-bar"><h2>{title}</h2>{edit&&<button aria-label={"Edit "+(n===9?"appearance":title)} onClick={()=>edit(n)}>Edit</button>}</div>{content}</section>
  }
  function selections(picks?:Record<string,string>){
    return <Facts entries={Object.fromEntries(Object.entries(picks??{}).map(([k,v])=>[k.replace(/(\d+)$/,(_,n)=>" "+(Number(n)+1)),v]))}/>
  }
  const equipped=(id:string)=>[ac.armor?.id,ac.shield?.id].includes(id)?" · Equipped":"";
  const progress=base.data.progression;
  const banner=(controls?:ReactNode)=><>
    <div className="sheet-folio">
      <div className="folio-hero">
        <div className="folio-character">{identity}
          <div className="folio-origin"><strong>{ctx.extra?.length?classes(ctx).map(c=>c.base.row.name+" "+c.training.level).join(" / "):base.row.name} · {base.row.edition}</strong>
          <span>{[sub?.row.name,origin?.lineage||race?.row.name,bg?.row.name].filter(Boolean).join(" · ")}</span></div>
        </div>
        {controls??<div className="folio-vitals">
          <div><small>Level</small><b>{totalLevel(ctx)}</b></div>
          <div><small>Armor Class</small><b>{overview["Armor Class"]}</b></div>
          <div><small>{edit?"Max HP":savedPlay?.fails===3?"Dead":"HP"}</small><b>{!edit&&hp.total?Math.max(0,hp.total-(savedPlay?.damage??0))+"/":""}{hp.total??"—"}</b><small>{overview["Hit dice"]}</small></div>
        </div>}
      </div>
      <div className="folio-defense">{ac.text}</div>
      <div className="review-stats">{Object.entries(overview).filter(([key])=>!["Armor Class","Maximum HP","Hit dice"].includes(key)).map(([key,value])=><div key={key}><small>{key}</small><b>{value}</b></div>)}</div>
    </div>
  </>;
  const abilities=<>
    {catalog.failed&&<p role="alert">Magic item rules unavailable. Reload before using character stats.</p>}
    {magic.some(r=>r.active)&&<section><h2>Active magic items</h2>{magic.filter(r=>r.active).map(r=><details key={r.item.id}><summary>{r.data.name}</summary><MagicDetail data={r.data}/></details>)}</section>}
    {section(7,"Abilities & Skills",<>
      <p>{scores.method}</p>
      <SkillStats result={result} controls={s=><div className="ability-bonuses">
        <div>Base {s.base||"—"}</div>{s.bonuses.map((b,i)=><div key={i}>+{b.amount} {b.label}</div>)}
        {s.capped&&<div>Capped at 20</div>}
        {scores.rolls&&scores.assigned?.[s.code]&&<div>Dice · {scores.rolls[Number(scores.assigned[s.code])]?.join(", ")}</div>}
      </div>}/>
    </>)}
  </>;
  const classInfo=<>
    {section(1,"Class & Level",<>
      <h3>{base.row.name} · Level {training.level} · {base.row.title}</h3>
      <Facts entries={base.data.facts}/>
      {progress&&<Facts entries={Object.fromEntries(progress.titles.map((title,i)=>[title,progress.values[training.level-1][i]]))}/>}
    </>)}
    {section(4,"Class Traits",<Features features={plan.features} picks={plan.picks}/>)}
    {(sub||training.level>=3)&&section(5,"Subclass",sub&&spec?<><h3>{sub.row.name} · {sub.row.title}</h3><Features features={spec.features} picks={spec.picks}/></>:"No selection")}
    {result.others.map(({c,plan,spec})=><section key={c.id}><h2>{c.base.row.name} · Level {c.training.level}</h2>
      <Features features={plan.features} picks={plan.picks}/>
      {spec&&<><h3>{c.sub?.row.name}</h3><Features features={spec.features} picks={spec.picks}/></>}
    </section>)}
  </>;
  const origins=<>
    {section(2,"Species / Race",race?<>{origin?.lineage&&<h3>{origin.lineage}</h3>}{parent&&facts.Abilities&&<p>Combined increases · {facts.Abilities}</p>}{selections(origin?.picks)}{parent&&<Source source={parent}/>}<Source source={race}/></>:"No selection")}
    {section(3,"Background",bg?<>{selections(background?.picks)}<Source source={bg}/></>:"No selection")}
    {section(9,"Appearance & Personality",<ProfileSummary profile={profile}/>)}
  </>;
  if(session)return <Suspense fallback={<p>Loading sheet…</p>}><PlaySheet {...{profile,magic,session,ctx,rows,rules,inventory,action,health,scores,book,mods,ac,hp,result,spells,banner,abilities,classInfo,origins}}/></Suspense>;
  return <div className="class-step appearance review">
    <div className="folio-title"><div>{edit&&<small>Step 10 · Review</small>}<h1>Character Sheet</h1></div>{action}</div>
    {banner()}
    {abilities}
    <div className="folio-pages">
      {classInfo}{origins}
    {section(6,"Equipment",<>
      {sourceGear.filter(g=>g.items.some(i=>!savedPlay?.removed.includes(i.id))).map(g=><div key={g.label}><h3>{g.label}</h3>{<ul className="gear-list">{g.items.filter(i=>!savedPlay?.removed.includes(i.id)).map(item=><li key={item.id}>{(g.edition===2024?newName:oldName)(item.name)}{equipped(item.id)}</li>)}</ul>}</div>)}

      {inventory?.items.filter(i=>!savedPlay?.removed.includes(i.id)).map(i=><article key={i.id} className="custom-gear">{i.image&&<img src={i.image} alt=""/>}<div><small>{i.type}</small><strong>{i.quantity&&i.quantity>1?i.quantity+" × ":""}{i.name}{equipped(i.id)}</strong><p>{i.description}</p></div></article>)}
    </>)}
    {(!!groups.length||!!itemCasting.length)&&section(8,"Spells",<>
      {itemCasting.map(r=><div key={r.item.id}><h3>{r.item.name}</h3>{itemSpells(r).map(s=><p key={s.name}>{s.name} · {s.cost?Math.max(0,s.limit-(savedPlay?.spent[s.key]??0))+" / "+s.limit+" remaining":"At will"}</p>)}</div>)}
      {!!groups.length&&<h3>{ctx.catalog[0]?.edition} spells · {spells.all.length} total</h3>}
      <div className="level-stats">{spells.pact.map((n,i)=>n>0&&<span key={"p"+i}>Pact L{i+1} × {n}</span>)}{spells.slots.map((n,i)=>n>0&&<span key={i}>Level {i+1} · {n} slots</span>)}</div>
      {groups.map(g=><div key={g.key}><h3>{g.name}</h3>
        <Facts entries={Object.fromEntries([...g.settings.map(s=>[s.label,s.value||"Not chosen"]),...g.pools.map(p=>[p.label+" "+p.chosen.length+"/"+p.count,p.chosen.map(r=>r.name).join(", ")||"Not chosen"])])}/>
        {g.grants.length>0&&<p>Granted · {g.grants.map(s=>s.name).join(", ")}</p>}
        {g.notes.map((note,i)=><p key={i}>{note}</p>)}
      </div>)}
    </>)}
    </div>
  </div>
}
