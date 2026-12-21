import type {Article} from "./Compendium";
import {OriginTable} from "./OriginDisplay";

export function FeatDetails({data}:{data:Article}){
  const facts=Object.entries(data.facts).filter(([key])=>key!=="Prerequisite tags"||!data.facts.Prerequisite);
  return <div className="feat-details">
    <dl>{facts.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {!data.blocks.some(([,body])=>body.includes(data.summary))&&<p>{data.summary}</p>}
    {data.blocks.map(([heading,body],index)=>{
      const table=data.tables?.[index];
      if(table)return <OriginTable key={index} title={heading} grid={table}/>;
      return <section key={index}><h3>{heading}</h3>
        {body.split("\n").map((line,i)=>{
          const label=line.match(/^([A-Z][^.]{1,45})\. /)?.[0];
          return <p key={i}>{label&&<strong>{label}</strong>}{line.slice(label?.length??0)}</p>
        })}
      </section>
    })}
  </div>
}
