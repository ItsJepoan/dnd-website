import {Clock, Crosshair, Hourglass, Sparkles} from "lucide-react";
import type {Article,Row} from "./Compendium";
import {useResource} from "./useResource";
import "./spell-card.css";

export function SpellText({row}:{row:Row}){
  const {data,failed}=useResource<Article>("/api/reference/"+encodeURIComponent(row.id));
  return data?<SpellCard row={row} data={data}/>:<p>{failed?"Spell details unavailable.":"Loading spell…"}</p>;
}

export function SpellCard({row,data}:{row:Row;data:Article}){
  const f=data.facts;
  const stats=[
    [Clock,"Casting time",f.Casting],
    [Crosshair,"Range",f.Range],
    [Hourglass,"Duration",f.Duration],
    [Sparkles,"Components",f.Components]
  ] as const;
  const material=data.blocks.find(([h])=>h==="Material")?.[1];
  const summaryOnly=!data.blocks.some(([h])=>h==="Effect");
  return <div className="spell-card" aria-label={row.name+" "+row.edition}>
    <div className="sc-top">
      <strong>{row.name}</strong><span>{row.edition}</span>
    </div>
    <div className="sc-line">{row.topic==="Cantrips"?"Cantrip":row.topic} · {f.School}
      {f.Concentration==="Yes"&&<b>Concentration</b>}{f.Ritual==="Yes"&&<b>Ritual</b>}
    </div>
    <div className="sc-stats">{stats.map(([Icon,label,value])=>
      <div key={label}><span><Icon size={15}/>{label}</span>{value||"—"}</div>)}</div>
    {material&&<div className="sc-material">Material · {material}</div>}
    <div className="sc-body">
      {summaryOnly&&<p>{data.summary}</p>}
      {data.blocks.map(([heading,body],i)=>{
        if(["Material","Timing","Casting"].includes(heading))return null;
        const table=data.tables?.[i];
        return table?<div className="sc-scroll" key={i}><table><tbody>{table.map((line,j)=>
          <tr key={j}>{line.map((cell,k)=>j?<td key={k}>{cell}</td>:<th key={k}>{cell}</th>)}</tr>)}</tbody></table></div>:
          <div key={i}>{heading&&heading!=="Effect"&&<strong>{heading}</strong>}<p>{body}</p></div>
      })}
    </div>
    <div className="sc-foot">
      {["Save","Damage","Classes"].map(key=>f[key]&&<div key={key}><b>{key}</b> {f[key]}</div>)}
      <div>{row.title}{row.page?" · p. "+row.page:""}</div>
    </div>
  </div>
}
