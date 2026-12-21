import {Navigate} from "react-router";
import {FeatDetails} from "./FeatDetails";
import {SpellCard} from "./SpellCard";
import {inCatalogue} from "./raceRules";
import {useRaceArticle} from "./useRaceArticle";
import {OriginTable} from "./OriginDisplay";
import { ClassOptions, type OptionGuide } from "./ClassOptions";
import { Infusions, type InfusionGuide } from "./Infusions";
import { useResource } from "./useResource";
import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { BookOpen, ChevronRight, Crown, Feather, Flame, LibraryBig, Search, Shield, Sparkles, Users } from "lucide-react";
import "./compendium.css";

const subjects = {
  Classes: [Shield, "Find a class by its strengths, saving throws and level progression."],
  Subclasses: [Crown, "Explore specializations and the features they unlock for each class."],
  Species: [Users, "Compare ancestry, movement, senses, lineages and inherited traits."],
  Backgrounds: [Feather, "See what a life before adventuring contributes to a character."],
  Spells: [Flame, "Look up a spell by level, class or school of magic."],
  Feats: [Sparkles, "Browse character options, prerequisites and special benefits."],
} as const;
type Section = keyof typeof subjects;
const sections = Object.keys(subjects) as Section[];
const characterSections=sections.filter(s=>s!=="Spells");
export type Row = {
  increases?:string;fixedSkills?:string;fixedLanguages?:string;grants?:string;
  duration?:string;concentration?:number;actionCast?:number;spellAttack?:number;ritual?:number;featFacts?:string|null;
  lineages?:string|null;
  id:string; edition:number; section:Section; name:string; source:string; title:string;
  parent:string|null; topic:string; page:number|null; school:string|null; classes:string|null;
};
export type Article = {featCard?:boolean;additionalSubclasses?:string[];choices?:OptionGuide;infusions?:InfusionGuide;upgrades?:{name:string;levels:number[];index:number}[];document?:string;tables?:Record<number,string[][]>;progression?:{titles:string[];values:string[][]};summary:string;facts:Record<string,string>;blocks:[string,string][];srd:boolean};
const core = (r:Row)=>r.source==="PHB"||r.source==="XPHB";
const clean = (s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f’']/g,"");
const title = (k:Section,y:number)=>k==="Species"&&y===2014?"Races":k;
const sort = (data:string[])=>[...new Set(data.filter(Boolean))].sort((a,b)=>a.localeCompare(b, "en",{numeric:true}));
const href = (edition:number,section?:Section,id?:string,topic?:string)=>{
 const params=new URLSearchParams({view:"compendium",edition:String(edition)});
 if(section)params.set("section",section);
 if(id)params.set("entry",id);
 if(topic)params.set("topic",topic);
 return "?"+params.toString();
};
function Pending({failed}:{failed?:boolean}){
 return failed?<p role="alert">Couldn’t load the Compendium. <button onClick={()=>location.reload()}>Retry</button></p>:<p role="status">Opening the Compendium…</p>
}
// Some books publish a lineage as an independent species without a Parent field.
const independentLineages: Record<string,string> = {
  "Astral Elf":"Elf", "Sea Elf":"Elf", Eladrin:"Elf", "Shadar-Kai":"Elf",
  "Deep Gnome":"Gnome", Duergar:"Dwarf", Githyanki:"Gith", Githzerai:"Gith",
  "Yuan-ti Pureblood":"Yuan-Ti",
};
function SpeciesLink({row}:{row:Row}){
 return <Link to={href(row.edition,row.section,row.id)}>
  <span>{row.name.replace(/^Variant; /,"")}</span>
  <span title={row.title}>{row.source}</span>
 </Link>
}
function family(r:Row){
  if(r.section!=="Species")return r.name;
  if(r.edition===2024)return r.parent || r.name;
  return r.parent || independentLineages[r.name] || r.name.replace(/ \([^)]+\)$/,"");
}

function Directory({rows,year}:{rows:Row[];year:number}){
 return <div className="book-directory">{characterSections.map(section=>{
  const [Icon,copy]=subjects[section];
  const items=rows.filter(r=>r.section===section);
  const links=section==="Classes"?items:section==="Species"?items.filter(r=>core(r)&&family(r)===r.name):[];
  return <section key={section}>
   <small><Icon size={20}/>{items.length} entries</small>
   <h2><Link to={href(year,section)}>{title(section,year)} <ChevronRight size={20}/></Link></h2>
   <p>{copy}</p>
   <div className="book-links">{links.length?links.map(r=><Link key={r.id} to={href(year,section,r.id)}>{r.name}</Link>):
   sort(items.map(r=>r.topic)).map(t=><Link key={t} to={href(year,section,undefined,t)}>{t}</Link>)}</div>
  </section>
 })}</div>
}

function Listing({section,rows,year,q}:{section?:Section;rows:Row[];year:number;q:string}){
 const [params,change]=useSearchParams();
 const base=rows.filter(r=>!section||r.section===section);
 const spell=section==="Spells";
 const filters=[{key:"topic",name:spell?"Spell level":section==="Subclasses"?"Parent class":"Category",values:sort(base.map(r=>r.topic))},
  {key:"book",name:"Source book",values:sort(base.map(r=>r.title))},
  ...(spell?[{key:"school",name:"School",values:sort(base.map(r=>r.school||""))},
   {key:"class",name:"Class",values:sort(base.flatMap(r=>r.classes?.split(", ")||[]))}]:[])];
 const matches=base.filter(r=>{
  if(q&&!clean([r.name,family(r),r.topic,r.title,r.source,r.school,r.classes].join(" ")).includes(clean(q)))return false;
  return filters.every(f=>{
   const value=params.get(f.key);
   if(!value)return true;
   if(f.key==="class")return r.classes?.split(", ").includes(value);
   return (f.key==="book"?r.title:f.key==="school"?r.school:r.topic)===value;
  });
 });
 const variants=new Map<string,Row[]>();
 for(const r of matches){
   if(r.section!=="Species")continue;
   const copies=variants.get(family(r))??[];
   copies.push(r);
   variants.set(family(r),copies);
 }
 const bySource=section==="Classes"||section==="Feats"||section==="Backgrounds";
 const groups=new Map<string,Row[]>();
 for(const r of matches){
   if(variants.has(family(r))&&r.section==="Species"&&variants.get(family(r))![0]!==r)continue;
   const key=!section?title(r.section,year):
     bySource?r.title:
     section==="Species"?title(section,year)+" by name":
     section==="Subclasses"||spell?r.topic:
     core(r)?"Player’s Handbook":"Other sourcebooks";
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key)!.push(r);
 }
 for(const list of variants.values()){
   list.sort((a,b)=>Number(b.name===family(b))-Number(a.name===family(a))||a.name.localeCompare(b.name));
 }
 for(const list of groups.values())list.sort((a,b)=>family(a).localeCompare(family(b)));
 const keys=sort([...groups.keys()]);
 const handbook=bySource?matches.find(core)?.title:"Player’s Handbook";
 if(handbook)keys.sort((a,b)=>Number(b===handbook)-Number(a===handbook));
 return <>
  {section&&<p>{subjects[section][1]}</p>}
  <div className="book-filters">
   {filters.filter(f=>f.values.length>1).map(f=><label key={f.key}>{f.name}
     <select value={params.get(f.key)||""} onChange={e=>{
       const next=new URLSearchParams(params);
       if(section==="Spells")next.set("section","Spells");
     if(e.target.value)next.set(f.key,e.target.value);else next.delete(f.key);
       change(next);
     }}><option value="">All</option>{f.values.map(v=><option key={v}>{v}</option>)}</select>
   </label>)}
  </div>
  <div className="book-count"><span role="status">{matches.length} {matches.length===1?"entry":"entries"}</span>
   {matches.length!==base.length&&<Link to={href(year,section)}>Clear filters</Link>}</div>
  {!matches.length&&<p>No results in this edition. Try another name or clear the filters.</p>}
  {keys.map(k=><section key={k} className="book-group">
   <h2>{k}</h2>
   <div className="book-list">{groups.get(k)!.map(r=>{
    const versions=r.section==="Species"?variants.get(family(r)):undefined;
    if(versions&&(versions.length>1||family(r)!==r.name))return <details className="book-variants" key={r.id}>
      <summary>{family(r)}</summary>
      {versions.map(v=><SpeciesLink key={v.id} row={v}/>)}
    </details>;
    if(versions)return <SpeciesLink key={r.id} row={r}/>;
    return <Link key={r.id} to={href(year,r.section,r.id)}>
    <span>{r.name}</span><span>{r.school||(!section?r.topic:"")} {r.source}{r.page?" · "+r.page:""}</span>
   </Link>})}</div>
  </section>)}
 </>
}
function Page({row,rows}:{row:Row;rows:Row[]}){
 const {data,failed,base:baseSpecies}=useRaceArticle(row,rows);
 if(!data)return <Pending failed={failed}/>;
 if(row.section==="Spells")return <SpellCard row={row} data={data}/>;
 if(row.section==="Feats")return <article className="book-page">
   <div className="book-source"><BookOpen size={16}/> {row.title} · {row.edition}{row.page?" · p. "+row.page:""}</div>
   <FeatDetails data={data}/>
 </article>;
 const y=row.edition;
 const parent=rows.find(r=>r.section==="Classes"&&r.name===row.topic);
 const children=rows.filter(r=>r.section==="Subclasses"&&r.topic===row.name);
 const related=rows.filter(r=>r.id!==row.id&&r.section===row.section&&family(r)===family(row));
 const spellClass=row.name==="Ranger, Revised"?"Ranger":row.name;
 const spells=rows.filter(r=>r.section==="Spells"&&r.classes?.split(", ").includes(spellClass));

 const fact=(key:string,value:string)=>{
  if(key==="Variant of"&&row.section==="Backgrounds"){
   const base=rows.find(r=>r.section===row.section&&r.source===row.source&&r.name===value);
   if(base)return <Link to={href(y,row.section,base.id)}>{value}</Link>;
  }
  if(key==="Parent"&&baseSpecies)return <Link to={href(y,"Species",baseSpecies.id)}>{value} · {baseSpecies.title} · base {y===2014?"race":"species"} →</Link>;
  if(key==="Class"&&parent)return <Link to={href(y,"Classes",parent.id)}>{value}</Link>;
  if(key==="Feat"&&row.section==="Backgrounds"&&y===2024){
   const name=value.split(/ \(| or /)[0];
   const feat=rows.find(r=>r.section==="Feats"&&clean(r.name)===clean(name));
   return feat?<><Link to={href(y,"Feats",feat.id)}>{name}</Link>{value.slice(name.length)}</>:value;
  }
  if(key!=="Classes"&&key!=="Class"&&key!=="Feat")return value;
  return value.split(", ").map((label,i)=>{
   const target=rows.find(r=>r.section===(key==="Feat"?"Feats":"Classes")&&r.name===label.split(" · ")[0]);
   return <span key={i}>{i?", ":""}{target?<Link to={href(y,target.section,target.id)}>{label}</Link>:label}</span>
  });
 };
 return <article className="book-page">
   <p className="book-lead">{data.summary}</p>
   <div className="book-source"><BookOpen size={16}/> <span>{row.title}</span>
    {row.page&&<span>p. {row.page}</span>}<span>· {data.document?(row.source==="UA"?"Playtest":row.section==="Classes"?"Class entry":row.section==="Subclasses"?"Subclass entry":row.section==="Backgrounds"?"Background entry":y===2014?"Race entry":"Species entry"):data.srd?"Includes SRD "+(y===2014?"5.1":"5.2.1")+" text":"Reference summary"}</span>
   </div>
   <dl>{Object.entries(data.facts).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{fact(k,v)}</dd></div>)}</dl>
   {row.section==="Classes"&&(children.length>0||spells.length>0)&&<section><h2>{children.length?"Subclasses":"Class resources"}</h2>
    <div className="book-links">{children.map(r=><Link to={href(y,r.section,r.id)} key={r.id}>{r.name}{r.source==="UA"?" (UA)":""}</Link>)}</div>
    {!!data.additionalSubclasses?.length&&<p>Also listed without descriptions · {data.additionalSubclasses.join(", ")}</p>}
    {!!spells.length&&<Link className="book-cross" to={href(y,"Spells")+"&class="+encodeURIComponent(spellClass)}>Browse {spellClass} spells →</Link>}
   </section>}
   {parent&&<Link className="book-cross" to={href(y,parent.section,parent.id)}>View {parent.name} class →</Link>}
   {data.choices&&<a className="book-cross" href="#class-options">Browse {data.choices.title} ↓</a>}
   {data.infusions&&<a className="book-cross" href="#infusions">Browse Artificer Infusions ↓</a>}
   {data.progression&&<section><h2>{row.name} progression</h2>
    <div className="book-table" tabIndex={0}><table>
     <thead><tr>{data.progression.titles.map((v,i)=><th key={i}>{v}</th>)}</tr></thead>
     <tbody>{data.progression.values.map(values=><tr key={values[0]}>{values.map((v,i)=><td className={data.progression?.titles[i]==="Features"?"features":undefined} key={i}>{v}</td>)}</tr>)}</tbody>
    </table></div><p>PB = proficiency bonus.{data.progression.titles.some(t=>t.startsWith("Slot "))&&" Slot columns show spell slots by spell level."}</p>
   </section>}
   {!!data.upgrades?.length&&<section><h2>Recurring features</h2>
    <div className="book-links">{data.upgrades.map(u=><a key={u.index} href={"#feature-"+u.index}
     onClick={event=>{event.preventDefault();document.getElementById("feature-"+u.index)?.focus()}}>
     {u.name} · {u.levels.join(", ")}
    </a>)}</div>
   </section>}
   {data.blocks.map(([heading,body],i)=>data.tables?.[i]?
    <section key={i}><h2>{heading}</h2>
     {row.section==="Species"||row.section==="Backgrounds"?<OriginTable grid={data.tables[i]} title={heading}/>:<div className="book-table" tabIndex={0}><table aria-label={heading}>
      <tbody>{data.tables[i].map((cells,j)=><tr key={j}>{cells.map((cell,k)=>j===0?
        <th key={k} scope="col" colSpan={cells.length===1?Math.max(...data.tables![i].map(r=>r.length)):1}>{cell}</th>:<td key={k} colSpan={cells.length===1?Math.max(...data.tables![i].map(r=>r.length)):1} style={{whiteSpace:"pre-line"}}>{cell}</td>)}</tr>)}</tbody>
     </table></div>}
    </section>:body.trim()===data.summary.trim()?null:
    <section key={i} id={"feature-"+i} tabIndex={-1}><h2>{heading}</h2>{body.split(/\n+/).map((line,j)=><p key={j}>{line}</p>)}{heading==="Infusing an Item"&&data.infusions&&<Infusions guide={data.infusions}/>}</section>)}
   {data.choices&&<ClassOptions key={row.id} guide={data.choices} spellLink={name=>{
     const target=rows.find(r=>r.section==="Spells"&&r.name===name);
     return target&&href(y,"Spells",target.id);
   }}/>}
   {!!related.length&&<section><h2>{row.section==="Species"?family(row)+" options":"Other printings"}</h2>{related.map(r=><Link key={r.id} className="book-cross" to={href(y,r.section,r.id)}>{r.name!==row.name?r.name+" · ":""}{r.title}{row.section==="Subclasses"?" · "+r.topic:""} →</Link>)}</section>}
 </article>
}

export default function Compendium(){
 const [params]=useSearchParams();
 const year=params.get("edition")==="2014"?2014:2024;
 if(params.get("section")==="Equipment")return <Navigate replace to={"/equipment?"+params.toString()}/>;
 const spells=params.get("section")==="Spells";
 return <main className="book">
   <small className="eyebrow">Fifth edition</small>
   <h1>Compendium</h1>
   <nav className="catalog-tabs" aria-label="Collections">
     <Link aria-current={!spells?"page":undefined} to={href(year)}>Character options</Link>
     <Link aria-current={spells?"page":undefined} to={href(year,"Spells")}>Spells</Link>
   </nav>
   <RulesDirectory/>
 </main>;
}

function RulesDirectory(){
 const [params,change]=useSearchParams();
 const {data,failed}=useResource<Row[]>("/api/reference");
 const all=data?.filter(inCatalogue);
 const year=params.get("edition")==="2014"?2014:2024;
 const q=params.get("q")||"";
 const rows=all?.filter(r=>r.edition===year)||[];
 const current=rows.find(r=>r.id===params.get("entry"));
 const section=current?.section??sections.find(k=>k===params.get("section"));
 const route=[year,section,current?.id].join("/");
 useEffect(()=>{window.scrollTo(0,0)},[route]);
 function editionLink(y:number){
  const pair=current&&all?.filter(r=>r.edition===y&&r.section===section&&r.name===current.name&&
   (r.section!=="Subclasses"||r.topic===current.topic)).sort((a,b)=>Number(core(b))-Number(core(a)))[0];
  return y===year?"?"+params.toString():href(y,section,pair?.id);
 }
 const index=!section&&!q;
 return <>
   <div className="book-tools">
    <h2>{current?.section==="Spells"?"Spells":current?.name||(section?title(section,year):q?"Search results":"Character options")}</h2>
    <nav aria-label="Rules edition">{[2014,2024].map(y=><Link key={y} aria-current={year===y?"page":undefined} to={editionLink(y)}>{y}</Link>)}</nav>
   </div>
   <div className="book-body mt-6">
    <aside><label className="book-search"><Search size={16}/><input aria-label="Search reference" value={q} type="search" placeholder={section==="Spells"?"Search spells":"Search character options"} onChange={e=>{
     const next=new URLSearchParams({view:"compendium",edition:String(year)});
     if(e.target.value)next.set("q",e.target.value);
     change(next,{replace:true});
    }}/></label>
    {section!=="Spells"&&<><nav aria-label="Compendium sections">
      <Link aria-current={index?"page":undefined} to={href(year)}><LibraryBig size={16}/>Index</Link>
      {characterSections.map(k=>{const Icon=subjects[k][0];return <Link key={k} aria-current={k===section?"page":undefined} to={href(year,k)}><Icon size={16}/>{title(k,year)}</Link>})}
    </nav>
    {year===2024&&<Link className="book-cross" to="/dashboard?view=builder-rules">Champion builder rules →</Link>}</>}
    </aside>
    <div className="book-content">
      {!all?<Pending failed={failed}/>:<>
       {!index&&<div className="book-crumb"><Link to={href(year)}>Index</Link> / {section&&<Link to={href(year,section)}>{title(section,year)}</Link>} {current&&" / "+current.topic}</div>}
       {params.has("entry")&&!current?<p>Entry unavailable in this edition.</p>:current?<Page key={current.id} row={current} rows={rows}/>:index?<Directory rows={rows} year={year}/>:<Listing section={section} rows={section?rows:rows.filter(r=>r.section!=="Spells")} year={year} q={q}/>}
      </>}
    </div>
   </div>
   <footer>Adapted from the <a href="https://www.dndbeyond.com/srd">System Reference Documents 5.1 and 5.2.1</a> by Wizards of the Coast LLC, licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Open rules are reformatted. Other entries provide summaries and source references.</footer>
 </>
}
