import {abilityNames,boosts} from "./proficiencies";
import {useState} from "react";
import {Check,ChevronDown,ChevronRight,Search} from "lucide-react";
import type {Row} from "./Compendium";

const core:Record<string,string>={XPHB:"5.5e Core Rules",PHB:"5e Core Rules"};
const rank=(r:Row)=>r.source==="XPHB"?0:r.source==="PHB"?1:2;
const source=(r:Row)=>r.edition+":"+r.source;
const display=(r:Row)=>r.name.replace(/^Variant; /,"");
export function SourceList({items,selected,lineage,choose,subject}:{
  items:Row[];selected?:string;lineage?:string;subject:string;choose:(row:Row,lineage?:string)=>void
}){
  const [ability,setAbility]=useState("");
  const [query,search]=useState("");
  const [filter,setFilter]=useState("");
  const [closed,collapse]=useState<string[]>([]);
  const groups=new Map<string,Row[]>();
  for(const row of items){
    const id=source(row);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id)!.push(row);
  }
  const ordered=[...groups].sort(([, [a]],[, [b]])=>rank(a)-rank(b)||a.title.localeCompare(b.title)||b.edition-a.edition);
  const term=query.trim().toLowerCase();
  const matches=(...parts:string[])=>parts.join(" ").toLowerCase().includes(term);
  const sections=ordered.map(([id,rows])=>{
    if(filter&&filter!==id)return null;
    const r=rows[0],open=!closed.includes(id);
    const families=new Map<string,{row:Row;variant?:string}[]>();
    for(const row of rows){
      const variants:string[]=row.lineages?JSON.parse(row.lineages):[];
      if(row.source==="XPHB"&&row.name==="Gnome")variants.push("Forest Gnome","Rock Gnome");
      const parent=row.parent&&rows.some(x=>x.name===row.parent)?row.parent:row.name;
      if(!families.has(parent))families.set(parent,[]);
      if(variants.length)for(const variant of variants)families.get(parent)!.push({row,variant});
      else families.get(parent)!.push({row});
    }
    const entries=[...families].sort(([a],[b])=>a.localeCompare(b)).map(([family,all])=>{
      const nested=all.length>1;
      const options=all.filter(({row,variant})=>{
        if(nested&&row.name===family&&!variant&&row.section==="Species"&&row.edition===2014&&!(family==="Human"&&row.source==="PHB"))return false;
        if(ability&&!boosts(row,items,ability))return false;
        return matches(family,row.name,row.parent||"",variant||"",r.title,r.source,String(r.edition),core[r.source]||"");
      });
      if(!options.length)return null;
      const buttons=options.map(({row,variant})=>{
        const active=selected===row.id&&variant===lineage;
        return <button className="class-choice" key={row.id+variant} aria-pressed={active} onClick={()=>choose(row,variant)}>
          {variant||display(row)}{active?<Check size={18}/>:<ChevronRight size={18}/>}
        </button>
      });
      return nested?<details className="origin-family" key={family+term+ability} open={!!ability||!!term||options.some(o=>o.row.id===selected)}>
        <summary>{family}</summary>{buttons}
      </details>:buttons;
    }).filter(Boolean);
    if(!entries.length)return null;
    return <section key={id}>
      <h2><button aria-expanded={open} onClick={()=>collapse(open?[...closed,id]:closed.filter(k=>k!==id))}>
        <span>{core[r.source]||r.title}<small>{core[r.source]?"Character options from "+r.title.replace(/ \(\d{4}\)$/,"")+" · ":""}{r.edition} rules</small></span>
        <ChevronDown className={open?"rotate-180":""}/>
      </button></h2>
      {open&&entries}
    </section>
  }).filter(Boolean);
  return <>
    <h1>Choose a {subject}</h1>
    <div className="source-search">
      <label className="field"><Search size={19}/><input type="search" aria-label={"Search "+subject} placeholder="Search by name or source…" value={query} onChange={e=>{search(e.target.value);collapse([])}}/></label>
      <select aria-label="Source" value={filter} onChange={e=>{setFilter(e.target.value);collapse([])}}>
        <option value="">All sources</option>
        {ordered.map(([id,[r]])=><option key={id} value={id}>{r.title}{!r.title.includes(String(r.edition))&&" · "+r.edition}</option>)}
      </select>
    </div>
    {subject!=="Class"&&<div className="boost-filter" role="group" aria-label="Ability score increases">
      <span>Ability score increases</span>
      {["",...abilityNames].map(a=><button key={a} aria-pressed={a===ability} title={a||"All abilities"} onClick={()=>{setAbility(a===ability?"":a);collapse([])}}>{a.slice(0,3).toUpperCase()||"All"}</button>)}
    </div>}
    {!sections.length?<p role="status">No results. <button onClick={()=>{search("");setFilter("");setAbility("")}}>Clear filters</button></p>:
      <div className="flex justify-end gap-4 text-sm text-amber-200"><button onClick={()=>collapse([...groups.keys()])}>Collapse all</button><button onClick={()=>collapse([])}>Expand all</button></div>}
    {sections}
  </>
}
