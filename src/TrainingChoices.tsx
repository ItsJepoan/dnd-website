import {FeatDetails} from "./FeatDetails";
import {createPortal} from "react-dom";
import {useResource} from "./useResource";
import type {Article} from "./Compendium";
import {MagicDetail} from "./MagicItems";
import type {MagicItem} from "./magicRules";
import {useContext} from "react";
import {Known,skillCode} from "./proficiencies";
import {useState} from "react";
import {Overlay} from "./CreatorDialog";
import {Check,ChevronRight} from "lucide-react";
import type {Field,Option} from "./classRules";

function ReferenceDetails({id}:{id:string}){
 const {data,failed}=useResource<Article>("/api/reference/"+encodeURIComponent(id));
 if(!data)return <p>{failed?"Unable to load rules.":"Loading…"}</p>;
 if(data.featCard||data.facts.Category&&id.includes("-Feats-"))return <FeatDetails data={data}/>;
 return <><p>{data.summary}</p>{data.blocks.map(([heading,body],i)=>body.trim()!==data.summary.trim()&&
   <div key={i}><strong>{heading}</strong><p style={{whiteSpace:"pre-line"}}>{body}</p></div>)}</>
}

function MasteryDetails({name}:{name:string}){
 const {data,failed}=useResource<{name:string;stats:Record<string,string>;table?:string[][]}[]>("/api/equipment?edition=2024");
 if(!data)return <p>{failed?"Unable to load weapons.":"Loading…"}</p>;
 const stats=data.find(w=>w.name===name)?.stats;
 const rule=data.flatMap(w=>w.table??[]).find(([key])=>key===stats?.Mastery);
 return stats?<><strong>{stats.Mastery}</strong><p>{rule?.[1]}</p><p>{stats.Damage} · {stats.Properties}</p></>:<p>Mastery details unavailable.</p>
}

function PlanDetails({name}:{name:string}){
 const {data,failed}=useResource<MagicItem[]>("/api/magic-items?edition=2024");
 if(!data)return <p>{failed?"Unable to load plans.":"Loading…"}</p>;
 const matches=data.filter(i=>i.name===name);
 return matches.length?matches.map(i=><MagicDetail key={i.id} data={i}/>):<p>Replicate {name} using the Artificer’s Replicate Magic Item feature. No separate catalogue entry is available.</p>
}

type Props={fields:Field[];picks:Record<string,string>;save:(key:string,id:string)=>void};
function ChoiceGroup({fields,picks,save,label}:{label:string}&Props){
  const known=useContext(Known);
  const [preview,show]=useState("");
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
        const toggle=()=>{
          if(target&&!reason)save(target.key,active?"":o.id);
          filter("");
          show("");
        };
        if(o.detail||o.title||label==="Mastery"||label==="Plan")return <div key={o.id} className="feature-option">
          <button type="button" aria-haspopup="dialog" onClick={()=>show(o.id)}>
            <strong className="option-copy">{o.name}</strong><ChevronRight size={16}/>
          </button>
          <button type="button" aria-label={(active?"Deselect ":"Select ")+o.name} aria-pressed={!!active} disabled={!target||!!reason} onClick={toggle}>
            <span className="choice-mark">{active&&<Check size={13}/>}</span>
          </button>
          {preview===o.id&&createPortal(<Overlay title={o.name} close={()=>show("")} cancelLabel="Back"
            action={<button className="action" disabled={!target||!!reason} onClick={toggle}>{active?"Deselect":"Select"}</button>}>
            <div className="feature-explanation">{o.detail?o.detail.split("\n").map((line,i)=><p key={i}>{line}</p>):o.title?<ReferenceDetails id={o.id}/>:label==="Mastery"?<MasteryDetails name={o.name}/>:<PlanDetails name={o.name}/>}
              {reason&&<p>Already known · {reason}</p>}
              {!target&&<p>Deselect another option to choose this one.</p>}
            </div>
          </Overlay>,document.body)}
        </div>;
        return <button key={o.id} aria-label={skillCode(o.name)?o.name:undefined} aria-pressed={!!active} disabled={!target||!!reason}
          onClick={toggle}>
          <span className="option-copy"><strong>{o.name}{skillCode(o.name)&&<small className="skill-code">{skillCode(o.name)}</small>}</strong>{reason&&<span className="known-option">{skillCode(o.name)?"Already proficient":"Already known"} · {reason}</span>}</span>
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
