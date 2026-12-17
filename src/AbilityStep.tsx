import SkillStats from "./SkillStats";
import type {checks} from "./characterStats";
import {Dices,Minus,Plus} from "lucide-react";
import {array,pointCost,methods,rollSet,rollTotal,switchMethod,type Scores} from "./abilityRules";

export function AbilityStep({result,scores,save}:{result:ReturnType<typeof checks>;scores:Scores;save:(s:Scores)=>void}){
  const stats=result.groups;
  const {method,base,rolls=[],assigned={}}=scores;
  const flexible=method==="Flexible point buy";
  const points=method==="Point buy"||flexible;
  const rolled=method.startsWith("Rolled");
  const remaining=points?27-stats.reduce((n,s)=>n+pointCost(s.base),0):0;
  const choices=rolled?rolls.map(rollTotal):array;
  const used=rolled?Object.values(assigned):Object.values(base).map(String);
  function set(code:string,n:number){save({...scores,base:{...base,[code]:n}})}
  return <div className="ability-panel">
    <div className="magic-switch">{methods.map(m=><button key={m} aria-pressed={method===m}
      onClick={()=>save(switchMethod(scores,m))}>{m}</button>)}</div>
    {rolled?<div className="roll-panel">
      <div className="roll-controls"><p>{method==="Rolled (4d6)"?"Roll four dice per score. The lowest die is dropped.":"Roll one d20 per score."} Assign the six results below.</p>
        <button className="action" onClick={()=>save({...scores,rolls:rollSet(method),base:{},assigned:{}})}><Dices size={18}/>{rolls.length?"Reroll all":"Roll scores"}</button></div>
      {!!rolls.length&&<div className="ability-grid dice-grid" aria-live="polite">{rolls.map((dice,i)=>{
        const drop=dice.length===4?dice.indexOf(Math.min(...dice)):-1;
        const code=Object.keys(assigned).find(k=>assigned[k]===String(i));
        return <div key={i} className={code?"assigned":""}>
          <div>{dice.map((d,j)=>j===drop?<del key={j} aria-label={"Dropped "+d}>{d}</del>:<span key={j}>{d}</span>)}</div>
          <strong>{rollTotal(dice)}</strong><small>{code||"Available"}</small>
        </div>
      })}</div>}
    </div>:points?<p role="status"><b>{remaining} / 27</b> points remaining</p>:<p>{method==="Manual"?"Enter a base score for each ability.":"Use each score once. Select the blank option to free a score."}</p>}
    {flexible&&<p className="magic-muted">Base scores range from 1 to 20. Each step below 8 refunds 1 point. Raising a score costs 1 point per step through 13 and 2 per step after that.</p>}
    <SkillStats result={result} controls={s=>{
      const current=rolled?assigned[s.code]??"":String(s.base||"");
      const label=s.name+" base";
      return <>
        {points?<div className="point-adjust">
          <button aria-label={"Decrease "+s.name} disabled={s.base<=(flexible?1:8)} onClick={()=>set(s.code,s.base-1)}><Minus size={16}/></button>
          <strong>{s.base}</strong>
          <button aria-label={"Increase "+s.name} disabled={s.base>=(flexible?20:15)||pointCost(s.base+1)-pointCost(s.base)>remaining} onClick={()=>set(s.code,s.base+1)}><Plus size={16}/></button>
        </div>:method==="Manual"?<input aria-label={label} type="number" min={1} max={20} inputMode="numeric" placeholder="Base" value={s.base||""}
          onChange={e=>set(s.code,Math.max(0,Math.min(20,Math.trunc(Number(e.target.value)))))}/>:
          <select aria-label={label} disabled={!choices.length} value={current} onChange={e=>{
            const v=e.target.value;
            if(rolled)save({...scores,assigned:{...assigned,[s.code]:v},base:{...base,[s.code]:v===""?0:choices[Number(v)]}});
            else set(s.code,Number(v));
          }}>
            <option value="">—</option>
            {choices.map((n,i)=>{
              const id=String(rolled?i:n);
              return id!==current&&used.includes(id)?null:<option key={id} value={id}>{n}{rolled&&choices.indexOf(n)!==choices.lastIndexOf(n)?" · #"+(i+1):""}</option>
            })}
          </select>}
        {points&&<small>Cost · {pointCost(s.base)}</small>}
        <div className="ability-bonuses">{s.bonuses.length?s.bonuses.map((b,i)=><div key={i}>+{b.amount} {b.label}</div>):"No bonus"}{s.capped&&<div>Capped at 20</div>}</div>
        </>
    }}/>
  </div>
}
