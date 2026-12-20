import {ClassOptions} from "./ClassOptions";
import {SkillText} from "./SkillText";
import type {Article} from "./Compendium";
import {OriginTable} from "./OriginDisplay";
import "./class-info.css";

export function FeatureText({text}:{text:string}){
  const lines=text.split("\n").filter(Boolean);
  const named=/^([A-Z][\w’' ,():+-]{1,44})\. (.+)$/;
  const compact=lines.filter(line=>named.test(line)).length>=2;
  return <div className="feature-text">{lines.map((line,i)=>{
    const option=compact&&line.match(named);
    if(option)return <details key={i}><summary>{option[1]}</summary><p className="class-body">{option[2]}</p></details>;
    const part=line.match(/^([\w’' ,()-]{2,45})(?:\. | · )(.+)$/);
    return <p key={i}>{part?<><strong>{part[1]}</strong> {part[2]}</>:line}</p>
  })}</div>
}

export function ClassInfo({data,level}:{data:Article;level?:number}){
  const progress=data.progression;
  const atLevel=level&&progress?progress.values[level-1]:undefined;
  const columns=progress?.titles.map((title,i)=>({title,i})).filter(c=>!["Level","PB","Features"].includes(c.title))??[];
  const available=data.choices?.items.filter(o=>!level||o.level<=level);
  const stats=["Primary Ability","Hit die","Saving throws","Starting HP"];
  const other=Object.entries(data.facts).filter(([k])=>!stats.includes(k));
  return <section className="class-info">
    <p>{data.summary}</p>
    <div className="trait-grid">{stats.map(k=>data.facts[k]&&<div key={k}><small>{k}</small><strong>{data.facts[k]}</strong></div>)}</div>
    {atLevel&&columns.length>0&&<div className="level-stats">{columns.map(({title,i})=>
      atLevel[i]&&!/^(—|-|0)$/.test(atLevel[i])&&<span key={i}>{title} <strong>{atLevel[i]}</strong></span>)}</div>}
    <details open><summary>Core class traits</summary>
      <div className="trait-lines">{other.map(([k,v])=><div key={k}><strong>{k}</strong><span>{/skill|expertise|proficiency/i.test(k)?<SkillText text={v}/>:v}</span></div>)}</div>
    </details>
    {progress&&<details open={!!level}><summary>{level?"Progression through level "+level:"Class progression"}</summary>
      <div className="class-body"><OriginTable title="Class progression" grid={[progress.titles,...progress.values.slice(0,level??20)].map(r=>[r[0],r[1],r[progress.titles.indexOf("Features")]??"—"])}/></div>
    </details>}
    {data.choices&&available?.length?<details><summary>{data.choices.title} · {available.length}</summary>
      <div className="class-body"><ClassOptions guide={{...data.choices,items:available}} spellLink={()=>undefined}/></div>
    </details>:null}
    {!level&&data.blocks.map(([h,b],i)=>(data.tables?.[i]||b.trim()&&b.trim()!==data.summary.trim())&&<details key={i}>
      <summary>{h}</summary><div className="class-body">{data.tables?.[i]?<OriginTable title={h} grid={data.tables[i]}/>:<FeatureText text={b}/>}</div>
    </details>)}
  </section>
}
