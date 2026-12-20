import {byAbility,skillCode} from "./proficiencies";
const pattern=new RegExp("\\b("+Object.values(byAbility).flat().join("|")+")\\b","g");
export function SkillText({text}:{text:string}){
  return <>{text.split(pattern).map((part,i)=>i%2?
    <span className="skill-label" key={i}>{part}<small className="skill-code">{skillCode(part)}</small></span>:part)}</>;
}
