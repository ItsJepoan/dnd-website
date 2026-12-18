import {useContext} from "react";
import {Known,skillCode} from "./proficiencies";
import {useState} from "react";
import {Dices, MountainSnow, Check} from "lucide-react";
import "./origin-display.css";

export function RaceArt({src,name}:{src?:string;name:string}){
  return <div className="race-art" aria-hidden="true">
    {src?<img src={src} alt={name}/>:<MountainSnow size={42} strokeWidth={1}/>}
  </div>
}

function TextCell({text,ideal}:{text:string;ideal:boolean}){
  const parts=ideal&&text.match(/^([^.]{1,45})\. (.*?)(?:\s*\(([^()]+)\))?$/s);
  return parts?<><strong>{parts[1]}</strong>{parts[3]&&<em>{parts[3]}</em>}<div>{parts[2]}</div></>:<>{text}</>;
}

export function OriginTable({grid,title,selected}:{grid:string[][];title:string;selected?:string}){
  const [roll,setRoll]=useState(0);
  const [headers,...rows]=grid;
  const die=/^d\d+$/i.test(headers[0])&&Number(headers[0].slice(1))===rows.length&&rows.every((r,i)=>Number(r[0])===i+1);
  const compact=headers.length<=2;
  return <div className="origin-grid">
    {die&&<div className="origin-roll">
      <span aria-live="polite">{roll?"Result "+roll+" · "+rows[roll-1].slice(1).join(" · ").split(". ")[0]:"Pick a number or roll for inspiration."}</span>
      <button onClick={()=>setRoll(1+Math.floor(Math.random()*rows.length))}><Dices size={16}/>Roll {headers[0]}</button>
    </div>}
    <table aria-label={title} className={compact?"":"wide"}>
      <thead><tr>{headers.map((h,i)=><th key={i} scope="col">{h||title}</th>)}</tr></thead>
      <tbody>{rows.map((r,i)=><tr key={i} className={selected===r[0]||roll===i+1?"marked":""}>
        <th scope="row">{die?<button className="die-face" aria-label={"Highlight row "+r[0]} aria-pressed={roll===i+1} onClick={()=>setRoll(roll===i+1?0:i+1)}>{r[0]}</button>:r[0]}</th>
        {r.slice(1).map((text,j)=><td key={j} data-label={headers[j+1]}>
          <TextCell text={text} ideal={/ideal/i.test(title+" "+headers[1])}/>
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>
}

const scales:Record<string,string>={
  Black:"#272731",Blue:"#4c92ec",Brass:"#c79640",Bronze:"#aa693f",Copper:"#da8454",
  Gold:"#ffc94a",Green:"#51ad72",Red:"#d04d43",Silver:"#bac4d2",White:"#fffef6",
  Amethyst:"#ae82ee",Crystal:"#d4ffff",Emerald:"#26ac7e",Sapphire:"#3f62e9",Topaz:"#ff9748"
};

export function OriginChoices({label,pool,chosen,select,kit,scores,descriptions}:{
  label:string;pool:string[];chosen:string[];select:(key:string,v:string)=>void;kit?:string;scores?:string;descriptions:Record<string,string>
}){
  const known=useContext(Known);
  const dragon=label==="Draconic Ancestry";
  const single=chosen.length===1;
  const [query,filter]=useState("");
  const searchable=pool.length>10;
  const empty=chosen.findIndex(v=>!pool.includes(v));
  const visible=pool.filter(v=>chosen.includes(v)||!searchable||v.toLowerCase().includes(query.trim().toLowerCase()));
  const help:Record<string,string>={
    "Draconic Ancestry":"Choose one dragon. Its damage type determines both your breath weapon and your damage resistance.",
    "Ability increases":scores?.includes("three different")?"Choose a pattern, then assign each increase to a different ability.":"Choose how to divide your bonus among "+scores+".",
    "Languages":single?"Choose an additional language.":"Choose different languages for each slot.",
    "House":"Your house determines your tool proficiencies.",
    "Giant Ancestry":"Choose the ancestral gift you inherit."
  };
  return <>
    {help[label]&&<p className="option-help">{help[label]}</p>}
    {!single&&<p className="option-help">{empty<0?"All selected. Deselect a choice to replace it.":"Choose "+chosen.length+" different options."}</p>}
    {searchable&&<input className="origin-filter" type="search" aria-label={"Filter "+label} placeholder={"Search "+pool.length+" options…"} value={query} onChange={e=>filter(e.target.value)}/>}
    {!visible.some(v=>!chosen.includes(v))&&searchable&&query&&<p role="status">No other matches.</p>}
    <div className={"origin-cards"+(searchable?" searchable":"")} role="group" aria-label={label}>{visible.map(value=>{
      const [name,damage,breath]=value.split(" · ");
      const active=chosen.includes(value);
      const reason=!active&&known.get(value);
      const equipment=label==="Starting equipment";
      const ability=label==="Ability increases";
      const detail=equipment?kit?.split("\n").find(s=>s.startsWith(name+" · "))?.slice(4):
        ability?(value==="+2 / +1"?"Two different abilities":"All three abilities"):
        descriptions[value]||value.split(" · ").slice(1).join(" · ");
      return <button key={value} type="button" aria-pressed={active} aria-label={skillCode(value)?value:undefined} disabled={!!reason||!single&&!active&&empty<0}
        onClick={()=>{select(label+(single?0:active?chosen.indexOf(value):empty),active?"":value);filter("")}}>
        {dragon&&<span className="scale" style={{backgroundColor:scales[name]||"#c7a773"}}/>}
        <span className="option-copy"><strong>{dragon?name+" Dragon":equipment?(name==="A"?"A · Equipment":"B · Gold"):name}{skillCode(value)&&<small className="skill-code">{skillCode(value)}</small>}</strong>{reason&&<span className="known-option">{skillCode(value)?"Already proficient":"Already known"} · {reason}</span>}
          {dragon?<><span>{damage} damage &amp; resistance</span>{breath&&<span>Breath · {breath}</span>}</>:detail&&<span>{detail}</span>}
        </span>
        <span className="choice-mark">{active&&<Check size={13}/>}</span>
      </button>
    })}</div>
  </>
}
