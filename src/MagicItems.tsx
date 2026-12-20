import {Link,useSearchParams} from "react-router";
import {useState} from "react";
import {ChevronDown,Search} from "lucide-react";
import {Overlay} from "./CreatorDialog";
import {armorTypes} from "./characterStats";
import {useResource} from "./useResource";
import type {MagicItem} from "./magicRules";
import type {CustomItem} from "./equipment";
import "./gear.css";

type Pick=(i:CustomItem)=>void;
function Guides(){
 const {data,failed}=useResource<{name:string;body:MagicItem["body"]}[]>("/api/magic-guides");
 if(!data)return <p>{failed?"Could not load item rules.":"Loading item rules…"}</p>;
 return <div className="gear-group">{data.map(g=><details className="gear-entry" key={g.name}>
 <summary><span>{g.name}</span><small>Guide</small><ChevronDown size={16}/></summary>
 <div className="gear-detail magic-detail"><Blocks body={g.body}/></div></details>)}</div>
}
export function MagicDetail({data:d}:{data:MagicItem}){
 return <div className="gear-detail magic-detail">
  <small>{[d.edition??2014,d.source,d.price,d.subtitle,d.attune?"Requires attunement":"",d.charges?d.charges+" uses / charges":""].filter(Boolean).join(" · ")}</small>
  <Blocks body={d.body}/>
  {d.link&&<a href={d.link} target="_blank" rel="noreferrer">Full rules ↗</a>}
 </div>
}
function Entry({d,pick,link}:{d:MagicItem;pick?:Pick;link?:boolean}){
 const [open,set]=useState(false);
 const armor=d.type==="Armor";
 const kind=d.subtitle.toLowerCase().split(")")[0].replaceAll("half-plate","half plate");
 const listed=kind.slice(7).split(/, (?:or )?| or /).map(s=>s.replace(/ armor$/,""));
 const bases=armor?kind.includes("shield")?["shield"]:Object.keys(armorTypes).filter((a,i)=>
   (listed.includes(a)||kind.includes(i<3?"light":i<8?"medium":"heavy")||!kind.includes("(")||kind==="armor (any")&&!(/except hide|not hide/.test(kind)&&a==="hide")):[];
 const [base,choose]=useState(bases.length===1?bases[0]:"");
 return <details className="gear-entry" onToggle={e=>set(e.currentTarget.open)}>
  <summary><span>{d.name}</span><small>{d.type}{d.price&&" · "+d.price}{d.attune?" · Attunement":""}</small><ChevronDown size={16}/></summary>
  {open&&<><MagicDetail data={d}/>{pick&&<div className="gear-years">
   {bases.length>1&&<select aria-label="Base armor" value={base} onChange={e=>choose(e.target.value)}><option value="">Choose armor</option>{bases.map(a=><option key={a}>{a}</option>)}</select>}
   <button className="action" disabled={armor&&!base} onClick={()=>pick({id:"",edition:d.edition??2014,magicId:d.id,name:d.name,type:base||d.type,image:"",description:[d.rarity,d.source,d.price].filter(Boolean).join(" · ")})}>{link?"Link this item":"Add to inventory"}</button>
  </div>}</>}
 </details>
}
function Directory({pick,link,year}:{year:number;pick?:Pick;link?:boolean}){
 const {data,failed}=useResource<MagicItem[]>("/api/magic-items?edition="+year);
 const [q,search]=useState(""),[type,set]=useState(""),[rarity,filter]=useState("");
 if(!data)return <p>{failed?"Could not load magic items.":"Loading magic items…"}</p>;
 const order=["Common","Uncommon","Rare","Very Rare","Legendary","Artifact","Unique","???"];
 const rarities=[...new Set(data.map(d=>d.rarity))].sort((a,b)=>order.indexOf(a)-order.indexOf(b));
 const matches=data.filter(d=>(!type||d.type===type)&&(!rarity||d.rarity===rarity)&&[d.name,d.source,...d.spells.map(s=>s.name)].join(" ").toLowerCase().includes(q.trim().toLowerCase().replaceAll("’","'"))).sort((a,b)=>a.name.localeCompare(b.name));
 return <div className="gear-directory">
  <div className="gear-filter">
   <label><Search size={16}/><input type="search" placeholder="Search items, spells or sources" value={q} onChange={e=>search(e.target.value)}/></label>
   <select aria-label="Item type" value={type} onChange={e=>set(e.target.value)}><option value="">All types</option>{[...new Set(data.map(d=>d.type))].sort().map(t=><option key={t}>{t}</option>)}</select>
   <select aria-label="Rarity" value={rarity} onChange={e=>filter(e.target.value)}><option value="">All rarities</option>{rarities.map(r=><option key={r}>{r}</option>)}</select>
  </div>
  <div className="gear-count">{matches.length} items</div>
  {rarities.map(r=>{
   const list=matches.filter(d=>d.rarity===r);
   return list.length?<section className="gear-category" key={r}><h2>{r} · {list.length}</h2><div className="gear-group">{list.map(d=><Entry link={link} key={d.id} d={d} pick={pick}/>)}</div></section>:null
  })}
 </div>
}
function Blocks({body}:{body:MagicItem["body"]}){
 return <>{body.map((b,i)=>typeof b==="string"?<p key={i}>{b}</p>:<div key={i} style={{overflowX:"auto"}}><table><tbody>{b.map((row,j)=><tr key={j}>{row.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table></div>)}</>
}
export function MagicPage(){
 const [params]=useSearchParams();
 const year=params.get("edition")==="2024"?2024:2014;
 return <main className="landing"><small className="eyebrow">Fifth edition</small><h1>Magic Items</h1>
 <nav className="catalog-tabs" aria-label="Magic item edition">{[2014,2024].map(y=><Link key={y} aria-current={year===y?"page":undefined} to={"?edition="+y}>{y}</Link>)}</nav>
 {year===2024&&<Guides/>}
 <Directory key={year} year={year}/></main>
}
export function MagicPicker({pick,close,link,edition}:{edition:number;pick:Pick;close:()=>void;link?:boolean}){
 const [year,set]=useState(edition===2024?2024:2014);
 return <Overlay title="Magic Items" close={close}>
 <div className="gear-years">{[2014,2024].map(y=><button key={y} aria-pressed={year===y} onClick={()=>set(y)}>{y}</button>)}</div>
 <Directory key={year} year={year} pick={pick} link={link}/></Overlay>
}

