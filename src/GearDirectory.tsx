import {useSearchParams} from "react-router";
import {useResource} from "./useResource";
import {weaponNames} from "./weapons";
import {armorTypes} from "./characterStats";
import type {Catalog} from "../shared/compendium";

export function GearDirectory(){
  const {data,failed}=useResource<Catalog>("/api/compendium");
  const [params,change]=useSearchParams();
  const search=params.get("q")||"";
  const category=params.get("category")||"All";
  const items=new Map<string,{name:string;category:string;detail:string}>();
  function add(name:string,category:string,detail:string){
    items.set(name.toLowerCase(),{name,category,detail});
  }
  for(const kind of ["simple","martial"])for(const range of ["melee","ranged"]){
    for(const name of weaponNames(kind,range))add(name,"Weapons",kind==="simple"?"Simple "+range+" weapon":"Martial "+range+" weapon");
  }
  for(const [name,[ac,limit]] of Object.entries(armorTypes)){
    add(name.replace(/\b\w/g,c=>c.toUpperCase()),"Armor","AC "+ac+(limit?" + DEX"+(limit===2?" (max 2)":""):""));
  }
  add("Shield","Armor","+2 AC");
  for(const entry of Object.values(data?.entries??{})){
    if(!["Equipment","Gaming set","Magic item","Item"].includes(entry.kind))continue;
    const prev=items.get(entry.name.toLowerCase());
    add(entry.name,prev?.category??(entry.kind==="Magic item"?"Magic items":"Items"),[prev?.detail,entry.summary].filter(Boolean).join(" · "));
  }
  const matches=[...items.values()].filter(i=>(category==="All"||i.category===category)&&
    (i.name+" "+i.detail).toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
  return <section>
    <div className="gear-tools">
      <input type="search" className="book-search" aria-label="Search equipment" placeholder="Search equipment" value={search}
        onChange={e=>{params.set("q",e.target.value);change(params,{replace:true})}}/>
      <select aria-label="Item category" value={category} onChange={e=>{params.set("category",e.target.value);change(params)}}>
        {["All","Weapons","Armor","Items","Magic items"].map(c=><option key={c}>{c}</option>)}
      </select>
    </div>
    {failed&&<p role="alert">Couldn’t load additional equipment.</p>}
    {!matches.length&&<p>{!data&&!failed?"Loading items…":category==="Magic items"&&!search?"No magic items have been added to the catalog yet.":"No matching items."}</p>}
    <div className="gear-grid">{matches.map(item=><article key={item.name}><small>{item.category}</small><h2>{item.name}</h2><p>{item.detail}</p></article>)}</div>
  </section>;
}
