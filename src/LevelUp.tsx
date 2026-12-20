import {aidBonus} from "./spellEffects";
import {Known,knownOptions} from "./proficiencies";
import {useState} from "react";
import type {SheetProps} from "./PlaySheet";
import {useResource} from "./useResource";
import type {Article} from "./Compendium";
import {checks,healthPlan} from "./characterStats";
import {totals} from "./abilityRules";
import {fresh,note,roll} from "./playRules";
import {FeatureText} from "./ClassInfo";
import {TrainingChoices} from "./TrainingChoices";
import {Spellbook} from "./MagicSteps";
import {hasSpells,spellPlan,type SpellSource} from "./spellRules";
import {allowed} from "./classRules";
import {totalLevel,classes,prerequisite,keyName,type Extra} from "./multiclass";
import "./play.css";
import "./multiclass.css";

type Props=Pick<SheetProps,"ctx"|"rows"|"rules"|"session"|"hp"|"scores"|"book">&{close:()=>void;builder?:boolean};
export function LevelUp(props:Props){
 const {ctx,rows,rules,scores,builder,hp,session}=props;
 const [target,select]=useState(builder?"":ctx.base.row.id);
 const [count,setCount]=useState(1);
 const current=classes(ctx);
 const stats=totals(ctx,scores);
 const room=20-totalLevel(ctx);
 const candidates=rows.filter(r=>r.section==="Classes"&&r.edition===ctx.base.row.edition&&allowed(r,rules)&&
   !current.some(c=>keyName(c.base.row.name)===keyName(r.name)));
 const known=current.find(c=>c.base.row.id===target);
 const row=candidates.find(r=>r.id===target);
 const {data,failed}=useResource<Article>(row?"/api/reference/"+encodeURIComponent(row.id):"");
 const base=known?.base??(row&&data?{row,data}:undefined);
 const ready=!!ctx.race&&!!ctx.bg&&!!hp.total&&stats.every(s=>s.modifier!==undefined);
 const canAdd=ready&&current.every(c=>prerequisite(c.base.row.name,stats).ok)&&room>0;
 const choose=(id:string)=>{select(id);setCount(1)};
 return <div className="class-step play-controls advancement">
   <h2>Level {totalLevel(ctx)} · {ctx.base.row.edition} rules</h2>
   <div className="level-stats">{stats.map(s=><span key={s.code}>{s.code} {s.modifier===undefined?"—":s.total}</span>)}</div>
   <div className="play-buttons">
     {current.map(c=><button key={c.base.row.id} aria-pressed={target===c.base.row.id} onClick={()=>choose(c.base.row.id)}>
       {c.base.row.name} {c.training.level} {builder&&c!==ctx?"· Edit":""}
     </button>)}
     <button aria-pressed={!known} onClick={()=>choose("")}>Multiclass</button>
   </div>
   {builder&&known===ctx&&<p>Change your starting class in Step 1. Remove additional classes first to change its level.</p>}
   {!known&&<>
     <p>Your first class sets the rules for all classes. You keep its saving throws and starting gear.</p>
     {!ready&&<p role="alert">Finish species, background, ability scores and hit points before multiclassing.</p>}
     {!room&&<p role="alert">Character level 20 is the maximum.</p>}
     {current.map(c=>{
       const req=prerequisite(c.base.row.name,stats);
       return <p key={c.base.row.id}>{req.ok?"✓":"Requires"} {c.base.row.name} · {req.label}</p>
     })}
     <div className="class-picker">{candidates.map(r=>{
       const req=prerequisite(r.name,stats);
       return <button key={r.id} disabled={!canAdd||!req.ok} aria-pressed={r.id===target} onClick={()=>choose(r.id)}>
         <strong>{r.name}</strong><small>{req.ok?"✓ ":""}{req.label} · {r.source}</small>
       </button>
     })}</div>
     {row&&builder&&<label>Levels to add <select value={count} onChange={e=>setCount(+e.target.value)}>
       {Array.from({length:room},(_,i)=><option key={i}>{i+1}</option>)}
     </select></label>}
     {row&&!data&&<p>{failed?"Couldn’t load class. Try again.":"Loading class…"}</p>}
   </>}
   {base&&!(builder&&known===ctx)&&(known||canAdd&&row&&prerequisite(row.name,stats).ok)&&
     <Advance key={target+":"+count} {...props} base={base} count={builder&&known?0:count}/>}
   {session.message&&<p role="alert">{session.message}</p>}
 </div>
}

function Advance({base,count,ctx,rows,rules,session,hp,scores,book,close,builder}:Props&{base:SpellSource;count:number}){
 const primary=base===ctx.base,id=base.row.id;
 const existing=classes(ctx).find(c=>c.base.row.id===id);
 const old=existing?.training.level??0;
 const level=old+count;
 const start=totalLevel(ctx);
 const added=Array.from({length:count},(_,i)=>start+i+1);
 const [training,setTraining]=useState({picks:{},...existing?.training,level});
 const [nextBook,setBook]=useState(book);
 const [rolls,setRolls]=useState<Record<number,number>>({});
 const [method,setMethod]=useState(hp.state.method);
 const fixed=method==="Fixed";
 const [manual,setManual]=useState<Record<number,number>>({});
 const results=method==="Manual"?manual:rolls;
 const subId=Object.entries(training.picks).find(([key])=>key.endsWith(":Subclass"))?.[1];
 const row=rows.find(r=>r.id===subId&&allowed(r,rules));
 const {data,failed}=useResource<Article>(row&&row.id!==existing?.sub?.row.id?"/api/reference/"+encodeURIComponent(row.id):"");
 const sub=row&&data?{row,data}:row&&existing?.sub?.row.id===row.id?existing.sub:undefined;
 const previous=ctx.extra??[];
 const at=[...previous.find(c=>c.id===id)?.at??[],...added];
 const track={base,training,sub,at,id};
 const extra=primary?previous:existing?previous.map(c=>c.id===id?track:c):[...previous,track];
 const next=primary?{...ctx,training,sub}:{...ctx,extra};
 const stats=totals(next,scores);
 const mods=Object.fromEntries(stats.map(s=>[s.code,s.modifier]));
 const result=checks(next,stats,rows,rules);
 const {plan,spec}=primary?result:result.others.find(o=>o.c.id===id)!;
 const die=Number(base.data.facts["Hit die"].match(/d(\d+)/i)?.[1]);
 const average=die/2+1;
 const values=Object.fromEntries(hp.levels.flatMap(l=>l.level>1&&l.value?[[l.level,l.value]]:[]));
 for(const n of added)if(fixed||results[n])values[n]=fixed?average:results[n];
 const health=!count?hp.state:method==="Manual"?{...hp.state,method,manual:values}:
   {...hp.state,method:hp.state.method==="Fixed"&&fixed?"Fixed" as const:"Rolled" as const,rolls:values};
 const baseTotal=healthPlan(next,mods.CON,health).total;
 const total=baseTotal===undefined?undefined:baseTotal+(builder?0:aidBonus(session.state?.effects??[]));
 const magic=spellPlan(next,nextBook,mods);
 const edition=ctx.catalog[0]?.edition===2014?2014:2024;
 const progression=base.data.progression;
 const changes=progression?.titles.flatMap((title,i)=>{
   const value=progression.values[level-1]?.[i];
   return i&&value&&!/proficiency/i.test(title)&&value!==progression.values[old-1]?.[i]?[title+" · "+value]:[];
 });
 const normalized={...training,picks:plan.picks,specialization:sub&&spec?{id:sub.row.id,picks:spec.picks}:undefined};
 const serialize=():Extra[]=>extra.map(c=>({id:c.id,training:c.id===id?normalized:c.training,at:c.at}));
 async function confirm(){
   const play=builder?{}:{play:note(session.state??fresh,"Reached level "+(start+count)+" · "+base.row.name+" "+level)};
   if(await session.save({...(primary?{training:normalized}:{extra:serialize()}),health,...play,
     ...(nextBook!==book?{magic:{edition,books:{...session.books,[edition]:nextBook}}}:{})}))close();
 }
 async function remove(){
   if(!window.confirm("Remove "+base.row.name+" and all its levels?"))return;
   const shift=(n:number)=>n-at.filter(v=>v<n).length;
   const remaining=serialize().filter(c=>c.id!==id).map(c=>({...c,at:c.at.map(shift)}));
   const rolls=Object.fromEntries(hp.levels.flatMap(l=>l.level>1&&l.value&&!at.includes(l.level)?[[shift(l.level),l.value]]:[]));
   if(await session.save({extra:remaining,health:{...health,rolls,manual:health.method==="Manual"?rolls:undefined}}))close();
 }
 function fields(special:boolean){
   const source=special?spec:plan;
   if(!source)return;
   return source.features.map((feature,i)=>{
     if(count&&feature.level<=old&&!feature.fields.some(f=>!source.picks[f.key]))return null;
     return <div key={i}>
       <h3>Level {feature.level} · {feature.name}</h3>
       {feature.body&&!feature.name.endsWith(" Subclass")&&<FeatureText text={feature.body}/>}
       <TrainingChoices fields={feature.fields} picks={source.picks} save={(key,value)=>{
         const picks={...source.picks,[key]:value};
         setTraining(special&&subId?{...training,specialization:{id:subId,picks}}:{...training,picks});
       }}/>
     </div>
   })
 }
 return <>
   <h2>{base.row.name} · Level {level}</h2>
   <div className="level-stats"><span>Character level {start+count}</span><span>Proficiency +{result.pb}</span>{changes?.map(c=><span key={c}>{c}</span>)}</div>
   {!!count&&<>
     <h3>Hit points · {hp.total??"—"} → {total??"—"}</h3>
     <div className="play-buttons">
       <button aria-pressed={fixed} onClick={()=>setMethod("Fixed")}>Fixed +{average}{count>1?" per level":""}</button>
       <button aria-pressed={method==="Rolled"} onClick={()=>{setMethod("Rolled");setRolls(Object.fromEntries(added.map(n=>[n,roll(die)])))}}>Roll {count}d{die}</button>
       <button aria-pressed={method==="Manual"} onClick={()=>setMethod("Manual")}>Manual</button>
     </div>
     {method==="Manual"&&added.map(n=><label key={n}>Level {n} · d{die} <input type="number" min={1} max={die} value={manual[n]??""} onChange={e=>{
       const next={...manual},v=e.target.valueAsNumber;
       if(Number.isNaN(v))delete next[n];
       else if(Number.isInteger(v)&&v>=1&&v<=die)next[n]=v;
       setManual(next);
     }}/></label>)}
     {method==="Rolled"&&<p>{added.map(n=>"Level "+n+" · "+(rolls[n]??"—")).join(" / ")}</p>}
   </>}
   {extra.length>0&&<>
     <p>Extra Attack sources don’t stack. {ctx.base.row.edition===2014?"Keep your first Unarmored Defense.":"Use one AC formula at a time."}</p>
     {classes(next).filter(c=>["Paladin","Cleric"].includes(c.base.row.name)).length===2&&<p>{ctx.base.row.edition===2014?"Channel Divinity options share one pool of uses.":"Cleric and Paladin track Channel Divinity separately."}</p>}
     {!magic.groups.some(hasSpells)&&<p>No spellcasting at these class levels.</p>}
   </>}
   <Known.Provider value={knownOptions({classId:ctx.base.row.id,training:next.training,extra:next.extra,origin:ctx.origin,background:ctx.background},rows)}>
   {fields(false)}
   {failed&&<p role="alert">Could not load subclass.</p>}
   {sub&&<><h2>{sub.row.name}</h2>{fields(true)}</>}
   </Known.Provider>
   {magic.groups.some(hasSpells)&&<details open={!!extra.length}><summary>Spells · review choices</summary>
     <Spellbook ctx={next} modifiers={mods} book={nextBook} save={setBook}/>
   </details>}
   <p>{builder?"You can edit additional classes from Multiclass before confirming.":"Current damage and expended uses carry over."}</p>
   <button disabled={session.saving||(!fixed&&added.some(n=>!results[n]))||!!row&&row.id!==sub?.row.id||start+count>20} onClick={confirm}>
     {builder?count?"Add "+base.row.name+" "+level:"Save class":"Confirm level "+(start+count)}</button>
   {!count&&<button onClick={remove}>Remove {base.row.name}</button>}
 </>
}
