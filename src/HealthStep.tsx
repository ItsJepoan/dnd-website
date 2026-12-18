import {Dices} from "lucide-react";
import {healthPlan,signed,type Health} from "./characterStats";
import type {SpellContext} from "./spellRules";
import "./review.css";

export function HealthBreakdown({plan,roll,manual}:{manual?:(level:number,value:number)=>void;plan:ReturnType<typeof healthPlan>;roll?:(level:number)=>void}){
  const {levels,con,bonus,extra,once,total,state}=plan;
  return <>
    <div className="trait-grid">
      <div><small>Maximum HP</small><strong>{total??"Pending"}</strong></div>
      <div><small>Hit dice</small><strong>{plan.dice}</strong></div>
      <div><small>CON per level</small><strong>{con===undefined?"—":signed(con)}</strong></div>
      {Object.entries(bonus).map(([name,n])=><div key={name}><small>{name}</small><strong>+{n} per level</strong></div>)}
      {!!once&&<div><small>Boon of Fortitude</small><strong>+{once}</strong></div>}
    </div>
    {con===undefined&&<p className="origin-note">Set Constitution in Step 7 to calculate your maximum HP. You can still roll now.</p>}
    <div className="hp-lines">{levels.map(({level,value,gain,name,size})=><div key={level}>
      <strong>Level {level} · {name} d{size}</strong>
      <span>{level===1?"Max":state.method} {value??"—"} · CON {con===undefined?"—":signed(con)}{extra?" · Bonus +"+extra:""}</span>
      <b>{gain?"+"+gain+" HP":"—"}</b>
      {level>1&&manual&&state.method==="Manual"&&<label>Die result <input type="number" aria-label={"Level "+level+" hit die"} min={1} max={size} placeholder={"1–"+size} value={value??""} onChange={e=>manual(level,e.target.valueAsNumber)}/></label>}
      {level>1&&roll&&state.method==="Rolled"&&<button aria-label={(value?"Reroll":"Roll")+" level "+level} onClick={()=>roll(level)}><Dices size={16}/>{value?"Reroll":"Roll"}</button>}
    </div>)}</div>
  </>
}

export default function HealthStep({ctx,con,health,save,go}:{ctx:SpellContext;con?:number;health?:Health;save:(h:Health)=>void;go:(target:"abilities"|"spells")=>void}){
  const plan=healthPlan(ctx,con,health);
  const {die,state,missing,levels}=plan;
  function roll(level?:number){
    const rolls={...state.rolls};
    for(const l of levels)if(l.level>1&&(level===l.level||(!level&&!l.value)))rolls[l.level]=1+rollDie(l.size);
    save({...state,rolls});
  }
  return <div className="class-step magic">
    <div className="class-bar"><div><small>Step 7b · Level {levels.length}</small><h1>Hit Points</h1></div>
      <button onClick={()=>go("abilities")}>← Abilities & Skills</button></div>
    <p>Level 1 starts with the maximum on your d{die}. Add your Constitution modifier at every level, with a minimum gain of 1 HP.</p>
    {levels.length>1&&<div className="magic-switch">
      {(["Rolled","Fixed","Manual"] as const).map(method=><button key={method} aria-pressed={method===state.method} onClick={()=>save({...state,method})}>{ctx.extra?.length||method==="Manual"?method:method==="Fixed"?"Fixed · "+plan.fixed:"Rolled · d"+die}</button>)}
      {!!missing&&state.method==="Rolled"&&<button onClick={()=>roll()}><Dices size={18}/>Roll remaining ({missing})</button>}
    </div>}
    {state.method==="Manual"&&<p>Enter each hit die result before bonuses, from 1 to the die size shown.</p>}
    <HealthBreakdown plan={plan} roll={roll} manual={(level,n)=>{
      const manual={...state.manual};
      if(Number.isNaN(n))delete manual[level];
      else if(Number.isInteger(n)&&n>=1&&n<=levels[level-1].size)manual[level]=n;
      save({...state,manual});
    }}/>
    <button className="action mt-5" onClick={()=>go("spells")}>Continue to Spells →</button>
  </div>
}


function rollDie(die:number){return Math.floor(Math.random()*die)}
