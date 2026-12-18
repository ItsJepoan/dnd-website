import {useContext} from "react";
import {Known,skillCode} from "./proficiencies";
import {useState} from "react";
import {Check} from "lucide-react";
import type {Field,Option} from "./classRules";

type Props={fields:Field[];picks:Record<string,string>;save:(key:string,id:string)=>void};
function ChoiceGroup({fields,picks,save,label}:{label:string}&Props){
  const known=useContext(Known);
  const [query,filter]=useState("");
  const [book,setBook]=useState("");
  const options=new Map<string,Option>();
  for(const field of fields)for(const o of [...field.options,...(field.blocked??[]).filter(o=>skillCode(o.name)||/language/i.test(label))])options.set(o.id,o);
  const books=[...new Set([...options.values()].map(o=>o.title).filter(Boolean))].sort();
  const source=books.includes(book)?book:"";
  const searchable=options.size>10||!!books.length;
  const groups=new Map<string,Option[]>();
  for(const o of options.values()){
    const title=o.title||"";
    if(source&&title!==source)continue;
    if(searchable&&!(o.name+" "+title).toLowerCase().includes(query.trim().toLowerCase()))continue;
    if(!groups.has(title))groups.set(title,[]);
    groups.get(title)!.push(o);
  }
  const picked=fields.filter(f=>picks[f.key]);
  const slot=fields.length===1?fields[0]:fields.find(f=>!picks[f.key]);
  return <div className="choice-set" role="group" aria-label={label}>
    <div className="choice-title">{label} · {picked.length} / {fields.length}{fields[0].later?" · Optional for now":""}</div>
    {!!picked.length&&<div className="choice-picked">{picked.map(f=>{
      const o=options.get(picks[f.key]);
      return <button key={f.key} onClick={()=>save(f.key,"")} aria-label={"Remove "+o?.name}>{o?.name}{o&&skillCode(o.name)&&<small className="skill-code">{skillCode(o.name)}</small>}{o?.title&&" · "+o.title} ×</button>
    })}</div>}
    {!slot&&<p>Deselect an option to replace it.</p>}
    {books.length>1&&<select className="choice-source" aria-label={label+" source"} value={source} onChange={e=>setBook(e.target.value)}>
      <option value="">All sources</option>{books.map(b=><option key={b}>{b}</option>)}
    </select>}
    {searchable&&<input className="origin-filter" type="search" aria-label={"Search "+label} placeholder={"Search "+options.size+" options…"} value={query} onChange={e=>filter(e.target.value)}/>}
    {!groups.size&&<p role="status">{options.size?"No matches. Try another search or source.":"No eligible options yet."}</p>}
    <div className="choice-books">{[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([title,items])=><div key={title}>
      {title&&<h4>{title}</h4>}
      <div className="origin-cards">{items.map(o=>{
        const active=picked.find(f=>picks[f.key]===o.id);
        const target=active||slot;
        const reason=!active&&(!/expertise/i.test(label)&&known.get(o.name)||slot?.blocked?.some(b=>b.id===o.id)&&"another choice");
        return <button key={o.id} aria-label={skillCode(o.name)?o.name:undefined} aria-pressed={!!active} disabled={!target||!!reason}
          onClick={()=>{if(target)save(target.key,active?"":o.id);filter("")}}>
          <span className="option-copy"><strong>{o.name}{skillCode(o.name)&&<small className="skill-code">{skillCode(o.name)}</small>}</strong>{reason&&<span className="known-option">{skillCode(o.name)?"Already proficient":"Already known"} · {reason}</span>}{o.detail&&<span>{o.detail}</span>}</span>
          <span className="choice-mark">{active&&<Check size={13}/>}</span>
        </button>
      })}</div>
    </div>)}</div>
  </div>
}

export function TrainingChoices(props:Props){
  const groups=new Map<string,Field[]>();
  for(const f of props.fields){
    const label=f.label.replace(/ \d+$/,"");
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label)!.push(f);
  }
  return <>{[...groups].map(([label,fields])=><ChoiceGroup key={label} {...props} fields={fields} label={label}/>)}</>
}
