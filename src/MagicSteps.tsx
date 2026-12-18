import {totalLevel,classes,prerequisite,type Extra,type Track} from "./multiclass";
import {lazy,Suspense} from "react";
const LevelUp=lazy(()=>import("./LevelUp").then(m=>({default:m.LevelUp})));
import {healthPlan} from "./characterStats";
import type {Draft} from "./Creator";
import type {Session} from "./PlaySheet";

import {checks} from "./characterStats";
import HealthStep from "./HealthStep";
import type {Health} from "./characterStats";
import ReviewStep from "./ReviewStep";
import type {Profile} from "./AppearanceStep";
import type {Inventory} from "./equipment";
import {AbilityStep} from "./AbilityStep";
import {useState} from "react";
import {BookOpen,Check,Plus,X} from "lucide-react";
import type {Article,Row} from "./Compendium";
import {allowed,type Rules,type ClassDraft} from "./classRules";
import type {Origin} from "./originRules";
import {useResource} from "./useResource";
import {Overlay} from "./CreatorDialog";
import {totals,type Scores} from "./abilityRules";
import {hasSpells,rank,spellPlan,type SpellContext,type SpellDraft,type SpellPicks,type SpellPool} from "./spellRules";
import "./magic.css";

type Props={extra?:Extra[];savedPlay?:Session["state"];session?:Session;action:React.ReactNode;identity:React.ReactNode;health?:Health;profile?:Profile;inventory?:Inventory;edit?:(n:number)=>void;screen:"health"|"abilities"|"spells"|"review";base:Row;rows:Row[];origin?:Origin;background?:Origin;training:ClassDraft;rules:Rules;
  magic?:SpellDraft;scores?:Scores;update:(d:Partial<Draft>)=>void;go:(step:"health"|"appearance"|"equipment"|"abilities"|"spells")=>void};
function useArticle(row?:Row){
  return useResource<Article>(row?"/api/reference/"+encodeURIComponent(row.id):"");
}
export default function MagicSteps(props:Props){
  return <Sources {...props} loaded={[]}/>;
}
function Sources(props:Props&{loaded:Track[]}):React.ReactElement{
  const c=props.extra?.[props.loaded.length];
  const row=props.rows.find(r=>r.id===c?.id);
  const subId=Object.entries(c?.training.picks??{}).find(([key])=>key.endsWith(":Subclass"))?.[1];
  const sub=props.rows.find(r=>r.id===subId&&allowed(r,props.rules));
  const a=useArticle(row),b=useArticle(sub);
  if(!c)return <Ready {...props}/>;
  if(!row||a.failed||b.failed)return <p role="alert">Couldn’t load the additional class. Refresh to retry.</p>;
  if(!a.data||sub&&!b.data)return <p>Loading {row.name}…</p>;
  return <Sources {...props} loaded={[...props.loaded,{...c,base:{row,data:a.data},sub:sub&&{row:sub,data:b.data!}}]}/>;
}
function Ready({loaded,savedPlay,session,action,identity,health,profile,inventory,edit,screen,base,rows,origin,background,training,rules,magic={},scores={method:"Standard array",base:{}},update,go}:Props&{loaded:Track[]}){
  const [adding,setAdding]=useState(false);
  const edition=rules.edition==="mixed"?magic.edition??(base.edition===2014?2014:2024):rules.edition;
  const race=rows.find(r=>r.id===origin?.id);
  const bg=rows.find(r=>r.id===background?.id);
  const parents=rows.filter(r=>r.section==="Species"&&r.edition===race?.edition&&r.name===race?.parent);
  const parent=parents.find(r=>r.source===race?.source)??parents.find(r=>["PHB","XPHB"].includes(r.source));
  const subId=Object.entries(training.picks).find(([key])=>key.endsWith(":Subclass"))?.[1];
  const sub=rows.find(r=>r.id===subId&&allowed(r,rules));
  const a=useArticle(base),b=useArticle(race),c=useArticle(bg),d=useArticle(sub),e=useArticle(parent);
  if([a,b,c,d,e].some(x=>x.failed))return <p role="alert">Couldn’t load character sources. Refresh to try again.</p>;
  if(!a.data||(race&&!b.data)||(bg&&!c.data)||(sub&&!d.data)||(parent&&!e.data))return <p role="status">Reading character sources…</p>;
  const ctx:SpellContext={extra:loaded,base:{row:base,data:a.data},race:race&&{row:race,data:b.data!},bg:bg&&{row:bg,data:c.data!},
    sub:sub&&{row:sub,data:d.data!},parent:parent&&{row:parent,data:e.data!},origin,background,training,
    catalog:rows.filter(r=>r.section==="Spells"&&r.edition===edition&&allowed(r,rules)),feats:rows.filter(r=>r.section==="Feats"&&allowed(r,rules))};
  const stats=totals(ctx,scores);
  const modifiers=Object.fromEntries(stats.map(s=>[s.code,s.modifier]));
  if(screen==="abilities")return <div className="class-step magic">
    <div className="class-bar"><div><small>Step 7 · Level {totalLevel(ctx)}</small><h1>Abilities & Skills</h1></div>
      <button onClick={()=>go("equipment")}>← Equipment</button></div>
    <AbilityStep result={checks(ctx,stats,rows,rules)} scores={scores} save={scores=>update({scores})}/>

    <button className="action" onClick={()=>go("health")}>Continue to Health →</button>
  </div>;
  if(screen==="health")return <HealthStep ctx={ctx} con={modifiers.CON} health={health} save={health=>update({health})} go={go}/>;
  const book=magic.books?.[edition]??{settings:{},spells:{}};
  if(screen==="review"){
    // Recheck at each entry level. A later ASI cannot qualify an earlier multiclass.
    const problems=new Set<string>();
    for(const entry of loaded){
      const before=entry.at[0];
      const extra=loaded.map(c=>({...c,training:{...c.training,level:c.at.filter(n=>n<before).length}})).filter(c=>c.training.level);
      const prior={...ctx,extra,training:{...training,level:before-1-extra.reduce((n,c)=>n+c.training.level,0)}};
      const then=totals(prior,scores);
      if(!race||!bg||then.some(s=>s.modifier===undefined)||!healthPlan(ctx,modifiers.CON,health).total)
        problems.add("Complete species, background, abilities and health.");
      for(const c of [...classes(prior),entry]){
        const req=prerequisite(c.base.row.name,then);
        if(!req.ok)problems.add(c.base.row.name+" requires "+req.label+" before character level "+before+".");
      }
    }
    const controls=session?action:<div className="multi-tools"><button className="action" onClick={()=>setAdding(true)}>Multiclass</button><fieldset disabled={!!problems.size}>{action}</fieldset>{[...problems].map(t=><p key={t} role="alert">{t}</p>)}</div>;
    return <>{adding&&<Overlay title="Multiclass" close={()=>setAdding(false)}>
      <Suspense fallback={<p>Loading classes…</p>}><LevelUp builder ctx={ctx} scores={scores} rows={rows} rules={rules} book={book} hp={healthPlan(ctx,modifiers.CON,health)}
        session={{state:savedPlay,books:magic.books,saving:false,message:"",save:async change=>{update(change);return true}}} close={()=>setAdding(false)}/></Suspense>
    </Overlay>}<ReviewStep savedPlay={savedPlay} session={session} action={controls} identity={identity} health={health} rows={rows} rules={rules} ctx={ctx} profile={profile} inventory={inventory} scores={scores} book={book} edit={edit}/></>;
  }
  return <div className="class-step magic">
    <div className="class-bar"><div><small>Step 8 · Level {totalLevel(ctx)}</small><h1>Spells</h1></div>
      <button onClick={()=>go("health")}>← Health</button></div>
    {rules.edition==="mixed"?<><div className="magic-switch">{([2024,2014] as const).map(y=><button key={y} aria-pressed={y===edition}
      onClick={()=>update({magic:{...magic,edition:y}})}>{y} spells</button>)}</div>
      <p className="magic-muted">Only the active edition counts. Each spell list keeps its own selections.</p></>:<p>{edition} spells</p>}
    <Spellbook key={edition+base.id} ctx={ctx} modifiers={modifiers} book={book} save={value=>update({magic:{edition,books:{...magic.books,[edition]:value}}})}/>
    <button className="action mt-5" onClick={()=>go("appearance")}>Continue to Appearance →</button>
  </div>
}

const signed=(n:number)=>n>=0?"+"+n:String(n);
const tier=(n:number)=>n?"Level "+n:"Cantrip";
export function SpellDetails({row,close}:{row:Row;close:()=>void}){
  const {data,failed}=useArticle(row);
  return <Overlay title={row.name} close={close}><small>{row.title} · {row.edition}</small>
    {data?<><dl>{Object.entries(data.facts).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p>{data.summary}</p>{data.blocks.map(([h,text],i)=>text!==data.summary&&<div className="mt-3 whitespace-pre-line" key={i}><strong>{h}</strong><p>{text}</p></div>)}</>:<p>{failed?"Spell details unavailable.":"Loading spell…"}</p>}
  </Overlay>
}
type Inspect=(row:Row)=>void;
export function SpellPicker({pool,inspect,change}:{pool:SpellPool;inspect:Inspect;change:(ids:string[])=>void}){
  const [query,filter]=useState("");
  const [level,setLevel]=useState("");
  const levels=[...new Set(pool.options.map(rank))];
  const shown=pool.options.filter(r=>(!levels.map(String).includes(level)||String(rank(r))===level)&&
    (r.name+" "+r.school+" "+r.title).toLowerCase().includes(query.trim().toLowerCase()));
  const selected=pool.chosen.map(r=>r.id);
  const full=selected.length>=pool.count;
  const toggle=(id:string)=>change(selected.includes(id)?selected.filter(v=>v!==id):[...selected,id]);
  return <details className="spell-picker" open={pool.label==="Cantrips"||pool.label==="Prepared spells"||pool.label==="Known spells"}>
    <summary><span>{pool.label}</span><small>{selected.length} / {pool.count} {full?"✓":""}</small></summary>
    <div className="class-body">
      {!!selected.length&&<div className="spell-chips">{pool.chosen.map(r=><button key={r.id} aria-label={"Remove "+r.name} onClick={()=>toggle(r.id)}>{r.name}<X size={14}/></button>)}</div>}
      <div className="spell-search"><input type="search" aria-label={"Search "+pool.label} value={query} placeholder="Search spells, schools or sources…" onChange={e=>filter(e.target.value)}/>
      {levels.length>1&&<select aria-label={pool.label+" level"} value={levels.map(String).includes(level)?level:""} onChange={e=>setLevel(e.target.value)}>
        <option value="">All levels</option>{levels.map(l=><option key={l} value={l}>{tier(l)}</option>)}</select>}</div>
      {full&&<p>Remove a selection to replace it.</p>}
      <div className="spell-results">{shown.map(r=>{
        const active=selected.includes(r.id);
        return <div key={r.id} className={active?"learned":""}>
          <button onClick={()=>inspect(r)}><strong>{r.name}</strong><small>{tier(rank(r))} · {r.school} · {r.source}{r.ritual?" · Ritual":""}</small></button>
          <button aria-pressed={active} disabled={full&&!active} aria-label={"Choose "+r.name} onClick={()=>toggle(r.id)}>{active?<Check size={18}/>:<Plus size={18}/>}</button>
        </div>
      })}</div>
      {!shown.length&&<p>{pool.prepare&&!pool.options.length?"Add spells to your spellbook first.":"No eligible spells match this selection."}</p>}
    </div>
  </details>
}
export function Spellbook({ctx,modifiers,book,save}:{ctx:SpellContext;modifiers:Record<string,number|undefined>;book:SpellPicks;save:(value:SpellPicks)=>void}){
  const [preview,inspect]=useState<Row>();
  const {groups:sources,slots,pact,effective,parts,all}=spellPlan(ctx,book,modifiers);
  const groups=sources.filter(hasSpells);

  const bonus=2+Math.floor((totalLevel(ctx)-1)/4);
  const pools=groups.flatMap(g=>g.pools);
  const byLevel=Array.from({length:10},(_,i)=>all.filter(s=>s.row&&rank(s.row)===i).length);
  const remaining=pools.reduce((n,p)=>n+p.count-p.chosen.length,0)+groups.flatMap(g=>g.settings).filter(s=>!s.value).length;
  function change(key:string,ids:string[]){
    const spells=Object.fromEntries(pools.map(p=>[p.key,p.chosen.map(r=>r.id)]));
    save({...book,spells:{...spells,[key]:ids}});
  }
  if(!groups.length)return <p className="magic-muted">No spells to choose at this level.</p>;
  return <div className="magic-layout">
    <div>{(!!ctx.extra?.length||!!parts[0].profane)&&<>
      <h3>{effective?"Shared spell slots · caster level "+effective:"Spell slots"}</h3>
      <p>Choose spells at each class’s own level. Higher slots allow upcasting.</p>
      <div className="level-stats">{slots.map((n,i)=>n>0&&<span key={i}>L{i+1} × {n}</span>)}
      {pact.map((n,i)=>n>0&&<span key={i}>Pact L{i+1} × {n} · short rest</span>)}</div>
      {!!pact.length&&<p>Pact Magic and regular slots can cast eligible spells from either list.</p>}
    </>}{groups.map(g=>{
      const part=parts.find(p=>p.groups[0]===g);
      const {casting,cantrips,prepared}=part??parts[0];
      const mod=modifiers[casting];
      return <section key={g.key}>
      <h2>{g.name}</h2>
      {part&&<>
        {casting&&<div className="level-stats"><span>Ability <strong>{casting} {mod!==undefined&&signed(mod)}</strong></span>
          {mod!==undefined&&<><span>Save DC <strong>{8+bonus+mod}</strong></span><span>Attack <strong>{signed(bonus+mod)}</strong></span></>}
          <span>Cantrips <strong>{cantrips}</strong></span><span>{g.pools.some(p=>p.label==="Known spells")?"Known":"Prepared"} <strong>{prepared}</strong></span></div>}
        {!ctx.extra?.length&&!parts[0].profane&&slots.some(Boolean)&&<><h3 className="choice-title">{ctx.base.row.name==="Warlock"?"Pact Magic slots":"Spell slots by level"}</h3>
          <div className="slot-strip">{slots.map((count,j)=>count>0&&<div key={j}><small>Level {j+1}</small><strong>{count}</strong></div>)}</div></>}
      </>}
      {g.notes.map((note,j)=><p className="magic-muted" key={j}>{note}</p>)}
      {!g.pools.length&&!g.grants.length&&!g.settings.length&&!g.notes.length&&<p className="magic-muted">No additional spells listed at this level.</p>}
      {g.settings.map(s=><label key={s.key} className="spell-setting">{s.label}
        <select value={s.value} onChange={e=>save({...book,settings:{...book.settings,[s.key]:e.target.value}})}>
          <option value="">Choose…</option>{s.options.map(o=><option key={o}>{o}</option>)}
        </select></label>)}
      {!!g.grants.length&&<div className="spell-chips">{g.grants.map(s=>s.row?<button key={s.name} onClick={()=>inspect(s.row!)}>{s.name} · Granted</button>:
        <span key={s.name}>{s.name} · Missing from this edition</span>)}</div>}
      {g.pools.map(p=><SpellPicker key={p.key} pool={p} inspect={inspect} change={ids=>change(p.key,ids)}/>)}
    </section>})}</div>
    <aside className="spell-ledger"><h2><BookOpen size={20}/> All spells · {all.length}</h2>
      <p role="status">{remaining?remaining+" choices remaining":"No pending choices"}</p>
      {!!all.length&&<div className="spell-counts">{byLevel.map((count,i)=>count>0&&<span key={i}>{i?"L"+i:"Cantrips"} · {count}</span>)}</div>}
      {!all.length&&<p className="magic-muted">Your selections and granted spells will appear here.</p>}
      {all.map(s=><button key={s.name} disabled={!s.row} onClick={()=>inspect(s.row)}>
        <small>{s.row?tier(rank(s.row)):"Unavailable"}</small><strong>{s.name}</strong>{s.sources.map(t=><span key={t}>{t}</span>)}
      </button>)}
    </aside>
    {preview&&<SpellDetails row={preview} close={()=>inspect(undefined)}/>}
  </div>
}
