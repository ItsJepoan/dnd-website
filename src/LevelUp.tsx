import {useState} from "react";
import type {SheetProps} from "./PlaySheet";
import {useResource} from "./useResource";
import type {Article} from "./Compendium";
import {checks,healthPlan} from "./characterStats";
import {totals} from "./abilityRules";
import {fresh,note,roll} from "./playRules";
import {TrainingChoices} from "./TrainingChoices";
import {Spellbook} from "./MagicSteps";
import {spellPlan} from "./spellRules";

export function LevelUp({ctx,rows,rules,session,hp,scores,result,book,close}:SheetProps&{close:()=>void}){
 const level=ctx.training.level+1;
 const [training,setTraining]=useState({...ctx.training,level});
 const [nextBook,setBook]=useState(book);
 const [die,setDie]=useState(0);
 const [fixed,setFixed]=useState(hp.state.method==="Fixed");
 const id=Object.entries(training.picks).find(([key])=>key.endsWith(":Subclass"))?.[1];
 const row=rows.find(r=>r.id===id);
 const {data,failed}=useResource<Article>(row&&row.id!==ctx.sub?.row.id?"/api/reference/"+encodeURIComponent(row.id):"");
 const sub=row&&data?{row,data}:ctx.sub;
 const next={...ctx,training,sub};
 const stats=totals(next,scores);
 const mods=Object.fromEntries(stats.map(s=>[s.code,s.modifier]));
 const {plan,spec}=checks(next,stats,rows,rules);
 const progression=ctx.base.data.progression;
 const changes=progression?.titles.flatMap((title,i)=>{
   const value=progression.values[level-1]?.[i];
   return i&&value&&value!==progression.values[level-2]?.[i]?[title+" · "+value]:[];
 });
 const rolls=Object.fromEntries(hp.levels.flatMap(l=>l.level>1&&l.value?[[l.level,l.value]]:[]));
 const health={...hp.state,method:"Rolled" as const,rolls:{...rolls,[level]:fixed?hp.fixed:die}};
 const total=healthPlan(next,mods.CON,health).total;
 const magic=spellPlan(next,nextBook,mods);
 const edition=ctx.catalog[0]?.edition===2014?2014:2024;
 const fields=(special:boolean)=>{
   const previous=special?result.spec:result.plan;
   const source=special?spec:plan;
   if(!source)return;
   return source.features.map((feature,i)=>{
     const old=previous?.features.find(f=>f.level===feature.level&&f.name===feature.name);
     const additions=feature.fields.filter(f=>!old?.fields.some(o=>o.key===f.key));
     if(old&&!additions.length)return null;
     return <div key={i}>
       <h3>{feature.name}</h3>
       {feature.body&&<p>{feature.body}</p>}
       <TrainingChoices fields={additions} picks={source.picks} save={(key,value)=>{
         const picks={...source.picks,[key]:value};
         setTraining(special&&id?{...training,specialization:{id,picks}}:{...training,picks});
       }}/>
     </div>
   })
 };
 return <div className="class-step play-controls">
   <h2>{ctx.base.row.name} · Level {level}</h2>
   <div className="level-stats">{changes?.map(c=><span key={c}>{c}</span>)}</div>
   <h3>Hit points · {hp.total??"—"} → {total??"—"}</h3>
   <div className="play-buttons">
     <button aria-pressed={fixed} onClick={()=>setFixed(true)}>Fixed +{hp.fixed}</button>
     <button aria-pressed={!fixed&&!!die} onClick={()=>{setFixed(false);setDie(roll(hp.die))}}>Roll d{hp.die}{die?" · "+die:""}</button>
   </div>
   {fields(false)}
   {failed&&<p role="alert">Could not load subclass.</p>}
   {sub&&<><h2>{sub.row.name}</h2>{fields(true)}</>}
   {magic.groups.some(g=>g.pools.length||g.settings.length||g.grants.length)&&<details><summary>Spells · review choices</summary>
     <Spellbook ctx={next} modifiers={mods} book={nextBook} save={setBook}/>
   </details>}
   <p>You can finish outstanding choices in Edit Character. Current damage and expended uses carry over.</p>
   <button disabled={(!fixed&&!die)||!!row&&row.id!==sub?.row.id||level>20} onClick={async()=>{
     const play=note(session.state??fresh,"Reached level "+level);
     if(await session.save({training:{...training,picks:plan.picks,specialization:sub&&spec?{id:sub.row.id,picks:spec.picks}:undefined},health,play,
       ...(edition&&nextBook!==book?{magic:{edition,books:{...session.books,[edition]:nextBook}}}:{})}))close();
   }}>Confirm level {level}</button>
 </div>
}
