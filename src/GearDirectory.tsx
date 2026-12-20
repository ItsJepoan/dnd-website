import {Quantity} from "./Quantity";
import {validQuantity} from "./bagRules";
import {stack,inventoryStats,equipmentName} from "./bagRules";
import {CategoryIcon} from "./CategoryIcon";
import {useState} from "react";
import {Link,useSearchParams} from "react-router";
import {ChevronDown,Plus,Search} from "lucide-react";
import {useResource} from "./useResource";
import {Overlay} from "./CreatorDialog";
import type {CustomItem} from "./equipment";
import "./gear.css";

type Gear={aliases?:string[];id:string;name:string;category:string;group:string;source:string;guide?:boolean;
  stats:Record<string,string>;notes:string[];table?:string[][]};
type PickItem=(item:CustomItem)=>void;

function toInventory(item:Gear,quantity:number):CustomItem{
  const {group,category,notes,table}=item;
  const name=stack(item.name).label;
  const stats=inventoryStats(item,quantity);
  const type=category==="Armor"?name==="Halfplate"?"Half Plate":name:group;
  return {id:"",image:"",name,type,quantity,description:[
    ...Object.entries(stats).map(([label,value])=>label+": "+value),
    ...notes,...(table??[]).map(row=>row.join(" · ")),item.source
  ].join("\n")};
}

function GearRow({item,pick}:{item:Gear;pick?:PickItem}){
  const [open,setOpen]=useState(false);
  const [amount,change]=useState("1");
  const {notes,table}=item;
  const stats=pick?inventoryStats(item,validQuantity(amount)?Number(amount):1):item.stats;
  const price=stats.Cost||stats.Value||stats["Price per Dose"];
  return <details className="gear-entry" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>
      <span>{item.category==="Trinkets"&&!item.aliases?item.name:equipmentName(pick?stack(item.name).label:item.name)}</span>
      <small>{[stats.Roll,stats.Damage,stats["Armor Class (AC)"],price,stats.Weight].filter(v=>v&&v!=="-").join("  ·  ")}</small>
      <ChevronDown size={16}/>
    </summary>
    {open&&<div className="gear-detail">
      {Object.keys(stats).length>0&&<dl>{Object.entries(stats).map(([label,value])=>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      {notes.map((note,i)=><p key={i}>{note}</p>)}
      {table&&<table><thead><tr>{table[0].map(cell=><th key={cell}>{cell}</th>)}</tr></thead>
        <tbody>{table.slice(1).map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody>
      </table>}
      <small>{item.source}</small>
      {pick&&!item.guide&&<div className="gear-years"><Quantity value={amount} change={change}/>
        <button className="action" disabled={!validQuantity(amount)} onClick={()=>pick(toInventory(item,Number(amount)))}><Plus size={16}/>Add to inventory</button></div>}
    </div>}
  </details>;
}

function Directory({year,pick}:{year:number;pick?:PickItem}){
  const {data,failed}=useResource<Gear[]>("/api/equipment?edition="+year);
  const [q,search]=useState("");
  const [category,choose]=useState("");
  const [group,filter]=useState("");
  if(!data)return <p role="status">{failed?"Couldn’t load equipment. Please refresh.":"Loading equipment…"}</p>;
  const items=data;
  const categories=[...new Set(items.map(i=>i.category))];
  const query=q.toLowerCase().trim().replaceAll("’","'");
  const base=items.filter(i=>!category||category===i.category);
  const groups=[...new Set(base.map(i=>i.group))];
  const matches=base.filter(i=>(!group||i.group===group)&&(!query||
    [i.name,...i.aliases??[],i.category,i.group,i.source,...Object.values(i.stats),...i.notes,...i.table?.flat()??[]].join(" ").toLowerCase().replaceAll("’","'").includes(query)));
  const sections=new Map<string,Map<string,Gear[]>>();
  for(const item of matches){
    if(!sections.has(item.category))sections.set(item.category,new Map());
    const groups=sections.get(item.category)!;
    if(!groups.has(item.group))groups.set(item.group,[]);
    groups.get(item.group)!.push(item);
  }
  const compact=!query&&!category;
  return <div className="gear-directory">
    <div className="gear-filter">
      <label><Search size={17}/><input aria-label="Search equipment" type="search" placeholder="Search equipment and items" value={q} onChange={e=>search(e.target.value)}/></label>
      <select aria-label="Category" value={category} onChange={e=>{choose(e.target.value);filter("")}}>
        <option value="">All categories</option>
        {categories.map(c=><option key={c}>{c}</option>)}
      </select>
      <select aria-label="Subcategory" value={group} onChange={e=>filter(e.target.value)}>
        <option value="">All subcategories</option>
        {groups.map(g=><option key={g}>{g}</option>)}
      </select>
    </div>
    <div className="gear-count"><span>{matches.filter(i=>!i.guide).length.toLocaleString("en-US")} items</span>
      {(category||q||group)&&<button onClick={()=>{choose("");filter("");search("")}}>Clear filters</button>}</div>
    {!matches.length&&<p>No matching entries.</p>}
    <div key={JSON.stringify([category,group,!!query])}>
      {[...sections].map(([heading,groups])=><section key={heading} className="gear-category">
        <h2 className="gear-title"><CategoryIcon category={heading}/>{heading}</h2>
        {[...groups].map(([title,rows])=><GearGroup key={title} title={title} rows={rows} pick={pick} expanded={!compact||!!group}/>)}
      </section>)}
    </div>
  </div>;
}

function GearGroup({title,rows,pick,expanded}:{title:string;rows:Gear[];pick?:PickItem;expanded:boolean}){
  const [open,toggle]=useState(expanded);
  return <section className="gear-group">
    <h2><button aria-expanded={open} onClick={()=>toggle(!open)}>
      <span>{title}</span><small>{rows.length}</small><ChevronDown size={18}/>
    </button></h2>
    {open&&rows.map(item=><GearRow key={item.id} item={item} pick={pick}/>)}
  </section>;
}

export function EquipmentPage(){
  const [params]=useSearchParams();
  const year=params.get("edition")==="2024"?2024:2014;
  return <main className="landing">
    <small className="eyebrow">Fifth edition</small>
    <h1>Equipment</h1>
    <nav className="catalog-tabs" aria-label="Equipment edition">
      {[2014,2024].map(y=><Link aria-current={year===y?"page":undefined} key={y} to={"?edition="+y}>{y}</Link>)}
    </nav>
    <Directory key={year} year={year}/>
  </main>;
}

export function GearPicker({pick,close,edition}:{pick:PickItem;close:()=>void;edition:number}){
  const [year,set]=useState(edition===2024?2024:2014);
  return <Overlay title="Equipment" close={close}>
    <div className="gear-years">{[2014,2024].map(y=><button key={y} aria-pressed={year===y} onClick={()=>set(y)}>{y}</button>)}</div>
    <Directory key={year} year={year} pick={i=>pick({...i,edition:year})}/>
  </Overlay>;
}
