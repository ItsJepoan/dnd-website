import {useState} from "react";
import {Overlay} from "./CreatorDialog";
import {roll} from "./playRules";
import type {Healing} from "./healing";

export type HealingRequest=Healing&{name:string;confirm:(amount:number,target:string,dice:number,line:string)=>void};
export function HealingDialog({request:r,close,busy,damage,message}:{request:HealingRequest;close:()=>void;busy:boolean;damage:number;message:string}){
 const [other,target]=useState(false);
 const [manual,mode]=useState(false);
 const [count,choose]=useState(r.dice);
 const [amount,enter]=useState("");
 const [rolled,setRoll]=useState<number[]>([]);
 const formula=count+"d"+r.size+(r.bonus?" "+(r.bonus>0?"+ ":"")+r.bonus:"");
 const fixed=!r.dice&&!r.points;
 const total=fixed?r.bonus:manual||r.points?Number(amount):rolled.length?Math.max(0,rolled.reduce((a,b)=>a+b,r.bonus)):0;
 const limit=r.points??(count*r.size+r.bonus);
 return <Overlay title={r.name+" · Healing"} close={close} busy={busy}>
  <form onSubmit={e=>{
    e.preventDefault();
    if(!busy&&total>0&&total<=limit)r.confirm(total,other?String(new FormData(e.currentTarget).get("recipient")).trim()||"Another creature":"",count,
      rolled.length&&!manual?formula+" ("+rolled.join(", ")+")":"");
  }}><fieldset className="play-modal play-controls" disabled={busy}>
    {r.other&&<div className="play-buttons"><button type="button" aria-pressed={!other} onClick={()=>target(false)}>Myself</button>
     <button type="button" aria-pressed={other} onClick={()=>target(true)}>Someone else</button></div>}
    {other?<><label>Recipient<input name="recipient" maxLength={70} placeholder="Name (optional)"/></label><p>Records healing in your log. The recipient updates their own HP.</p></>:<p>{damage} HP missing</p>}
    {!!r.maxDice&&<label>Dice<select value={count} onChange={e=>{choose(Number(e.target.value));setRoll([]);enter("")}}>{Array.from({length:r.maxDice},(_,i)=><option key={i}>{i+1}</option>)}</select></label>}
    {!!r.dice&&<div className="play-buttons"><button type="button" aria-pressed={!manual} onClick={()=>{mode(false);if(!rolled.length)setRoll(Array.from({length:count},()=>roll(r.size)))}}>Roll {formula}</button>
      <button type="button" aria-pressed={manual} onClick={()=>mode(true)}>Manual</button></div>}
    {manual||r.points?<label>Healing amount (up to {limit} HP)<input required type="number" min={1} max={limit} value={amount} onChange={e=>enter(e.target.value)}/></label>:
      <p>{rolled.length?rolled.join(" + ")+(r.bonus?" ("+formula+")":"")+" → ":""}{total} HP</p>}
    {r.alternative&&<button type="button" onClick={()=>r.confirm(0,"",0,r.alternative!)}>{r.alternative}</button>}
    {message&&<p role="alert">{message}</p>}
    <button disabled={!total||total>limit||(!other&&!damage)}>{other?"Record healing":"Heal"} · {other?total:Math.min(damage,total)} HP</button>
  </fieldset></form>
 </Overlay>
}
