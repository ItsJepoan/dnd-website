import {raceParent,raceFacts,inCatalogue} from "./raceRules";
import {SkillText} from "./SkillText";
import {OriginChoices, OriginTable, RaceArt} from "./OriginDisplay";
import {backgroundFields} from "./backgroundRules";
import {useState} from "react";
import type {Article,Row} from "./Compendium";
import {useResource} from "./useResource";
import {SourceList} from "./SourceList";
import {bonusWarning,originFields,type Origin} from "./originRules";
import {ChevronDown} from "lucide-react";

type Props={level?:number;rows:Row[];value?:Origin;save:(origin:Origin)=>void;next:()=>void;other?:number;isBackground?:boolean;mix:boolean;label:string};
type Selection={row:Row;lineage?:string};

function Traits({level,row,lineage,rows,value,save,next,other,isBackground,mix,change}:Props&Selection&{change:()=>void}){
  const base=raceParent(row,rows);
  const self=useResource<Article>("/api/reference/"+encodeURIComponent(row.id));
  const parent=useResource<Article>(base?"/api/reference/"+encodeURIComponent(base.id):"");
  if(self.failed||parent.failed)return <p role="alert">Couldn’t load traits. <button onClick={change}>Change selection</button></p>;
  if(!self.data||(base&&!parent.data))return <p role="status">Loading traits…</p>;
  const articles=parent.data?[parent.data,self.data]:[self.data];

  const picks=value?.picks??{};
  const fields=isBackground?backgroundFields(row,self.data,rows,picks):originFields(row,articles,rows,picks,level);
  const warning=isBackground?(other?bonusWarning(other,row.edition):""):bonusWarning(row.edition,other);
  const descriptions=Object.fromEntries(articles.flatMap(a=>a.blocks.flatMap(([h,b])=>{
    if(h==="Animal Enhancements")return b.split("\n").slice(1).map(l=>l.split(/(?<=level\))\. /));
    return [[h,b]];
  })));
  const kit=self.data.blocks.find(([h])=>h==="Starting equipment")?.[1];
  function select(key:string,v:string){
    let next={...picks,[key]:v};
    if(self.data){
      const active=isBackground?backgroundFields(row,self.data,rows,next):originFields(row,articles,rows,next,level);
      next=Object.fromEntries(active.flatMap(f=>Array.from({length:f.count},(_,i)=>f.label+i).filter(k=>f.pool.includes(next[k])).map(k=>[k,next[k]])));
    }
    save({id:row.id,lineage,picks:next});
  }
  const type=isBackground?"Background":row.edition===2014?"Race":"Species";
  const remaining=fields.reduce((n,f)=>n+f.count-Array.from({length:f.count},(_,i)=>picks[f.label+i]).filter(v=>f.pool.includes(v)).length,0);
  return <div className="class-step">
    <div className="origin-heading"><div><div className="class-bar"><div><small>Step {isBackground?3:2} · {type} · {row.title}</small><h1>{lineage?row.name+" · "+lineage:row.name}</h1></div>
      <button onClick={change}>Change {type}</button></div>
    <p className="my-4 text-stone-300">{self.data.summary}</p></div>{!isBackground&&<RaceArt name={row.name}/>}</div>
    {base&&<div className="origin-note"><strong>Includes {base.name} traits · {base.title}</strong>
      {raceFacts(row,self.data,parent.data).Abilities&&<p>Combined increases · {raceFacts(row,self.data,parent.data).Abilities}</p>}</div>}
    {row.parent&&!base&&<p className="origin-note">No matching {row.parent} base race is available. Only the listed traits apply.</p>}
    {mix&&warning&&<p className="origin-note" role="status">{warning}</p>}
    {isBackground&&<>
      {Object.entries(self.data.facts).map(([k,v])=><p key={k} className="mb-2"><strong>{k}</strong> · {k==="Skills"?<SkillText text={v}/>:v}</p>)}
      {kit&&row.edition===2014&&<p className="whitespace-pre-line my-4">{kit}</p>}

    </>}
    {articles.some(a=>/Magic Initiate|Strixhaven Initiate|cantrip|spellcasting ability/i.test(JSON.stringify(a)))&&
      <p className="text-amber-200">Choose spells, cantrips and spellcasting abilities in Step 8.</p>}
    <div className="class-stats"><span>{isBackground?"Background choices":"Trait choices"}</span><span>{remaining?remaining+" remaining":"Complete"}</span></div>
    {fields.map(({label,pool,count})=>{
      const chosen=Array.from({length:count},(_,i)=>picks[label+i]||"");
      return <details key={label} open>
        <summary><span>{label}</span><small>{chosen.filter(v=>pool.includes(v)).length} / {count}</small><ChevronDown size={18}/></summary>
        <div className="class-body">
          {isBackground&&label.startsWith("Unusual weapon")&&<p>Choose an inexpensive weapon that fits your act. The list includes all registered weapons.</p>}
          {!isBackground&&label==="Languages"&&row.edition===2024&&<p>Common and two additional languages.</p>}
          <OriginChoices descriptions={descriptions} label={label} pool={pool} chosen={chosen} select={select} kit={kit} scores={self.data?.facts.Abilities}/>
        </div>
      </details>
    })}
    {articles.map((a,index)=><section key={index}>
      <h2>{a===self.data?row.name:base?.name} traits</h2>
      {!isBackground&&Object.entries(a.facts).map(([k,v])=><p key={k} className="mb-2"><strong>{k}</strong> · {k==="Skills"?<SkillText text={v}/>:v}</p>)}
      {a.blocks.map(([h,b],i)=>{
        const table=a.tables?.[i];
        const selected=lineage&&table?.find(c=>c[0]===lineage);
        if((!table&&(!b||a.summary===b))||(isBackground&&h==="Starting equipment"))return null;
        return <details key={i} open={!!selected}><summary><span>{selected?lineage:h}</span><ChevronDown size={18}/></summary><div className="class-body">{table?<OriginTable grid={table} title={h} selected={lineage||picks["Draconic Ancestry0"]?.split(" · ")[0]}/>:<p>{b}</p>}</div></details>
      })}
    </section>)}
    <button className="action mt-5" onClick={next}>{isBackground?"Go to Class Traits":"Continue to Background"} →</button>
  </div>
}

export default function OriginStep(props:Props&{preview:(s:Selection)=>void}){
  const [changing,set]=useState(false);
  const items=props.rows.filter(r=>r.section===(props.isBackground?"Backgrounds":"Species"));
  const row=items.find(r=>r.id===props.value?.id);
  if(row&&!changing)return <Traits {...props} row={row} lineage={props.value?.lineage} change={()=>set(true)}/>;
  return <>
    {row&&<button className="mb-4 text-amber-200" onClick={()=>set(false)}>← Keep {props.value?.lineage||row.name}</button>}
    <SourceList items={items.filter(inCatalogue)} subject={props.label} selected={row?.id} lineage={props.value?.lineage}
      choose={(row,lineage)=>{if(row.id===props.value?.id&&lineage===props.value.lineage)set(false);else props.preview({row,lineage})}}/>
  </>;
}
