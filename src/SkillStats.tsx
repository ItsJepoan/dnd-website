import {skillCode} from "./proficiencies";
import {signed,type checks} from "./characterStats";
import "./review.css";

function Line({name,value,trained,expert,extras={}}:{
  name:string;value:number|undefined;trained:boolean;expert?:boolean;extras?:Record<string,number>
}){
  const rank=expert?"Expertise":trained?"Proficient":"";
  const details=Object.entries(extras).map(([label,n])=>label+" "+signed(n));
  return <div className={"skill-line "+(expert?"expert":trained?"trained":"Jack of All Trades" in extras?"jack":"")} title={details.join(" · ")||rank}>
    <span className="skill-dot" role={rank||details.length?"img":undefined} aria-label={rank||details.join(", ")||undefined}/>
    <b>{value===undefined?"—":signed(value)}</b>
    <span>{name}{skillCode(name)&&<small className="skill-code">{skillCode(name)}</small>}</span>
    {Object.entries(extras).filter(([label])=>label!==rank&&label!=="Jack of All Trades").map(([label,n])=>
      <small key={label} title={label}>{label} {signed(n)}</small>)}
  </div>
}

type Result=ReturnType<typeof checks>;
export default function SkillStats({result,controls}:{result:Result;controls:(s:Result["groups"][number])=>React.ReactNode}){
  const {groups,pb}=result;
  return <>
    <div className="skill-key"><span className="trained"><i className="skill-dot"/> Proficient +{pb}</span>
      <span className="expert"><i className="skill-dot"/> Expertise +{pb*2}</span></div>
    {groups.some(g=>g.skills.some(s=>"Jack of All Trades" in s.extras))&&<small className="jack-key jack"><i className="skill-dot"/> Jack of All Trades +{Math.floor(pb/2)}</small>}
    <div className="ability-grid">{groups.map(s=><section className="ability-card" key={s.code}>
      <h3>{s.name} <span>({s.code})</span></h3>
      <div className="sheet-controls">{controls(s)}</div>
      <div className="sheet-values">
        <div><b>{s.modifier===undefined?"—":signed(s.modifier)}</b><small>Mod</small></div>
        <div><b>{s.base?s.total:"—"}</b><small>Total</small></div>
      </div>
      <div className="sheet-skills">
        <Line name="Saving throw" value={s.save} trained={s.proficient}/>
        {s.skills.map(skill=><Line key={skill.name} {...skill} trained={skill.trainedHere}/>)}
      </div>
    </section>)}</div>
  </>
}
