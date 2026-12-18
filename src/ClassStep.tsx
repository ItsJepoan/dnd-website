import {raceParent} from "./raceRules";
import type { Row, Article } from "./Compendium";
import { useResource } from "./useResource";
import {originSkills, classPlan, type Rules, type ClassDraft } from "./classRules";
import { Check, ChevronDown } from "lucide-react";

import {ClassInfo,FeatureText} from "./ClassInfo";
import {TrainingChoices} from "./TrainingChoices";
import {subclassPlan} from "./subclassRules";
import {OriginTable} from "./OriginDisplay";

function Summary({id}:{id:string}){
  const {data}=useResource<Article>("/api/reference/"+encodeURIComponent(id));
  return data?<p>{data.summary}</p>:null;
}

export default function ClassStep({substep,openStep,origin,background,traits,switchStep,originLabel,row,rows,rules,draft,save,remove}:{
  substep:boolean;openStep:(target:"traits"|"subclass"|"equipment")=>void;origin?:import("./originRules").Origin;background?:import("./originRules").Origin;originLabel:string;traits:boolean;switchStep:()=>void;row:Row;rows:Row[];rules:Rules;draft:ClassDraft;save:(next:ClassDraft)=>void;remove:()=>void
}){
  const {data,failed}=useResource<Article>("/api/reference/"+encodeURIComponent(row.id));
  const race=useResource<Article>(origin?"/api/reference/"+encodeURIComponent(origin.id):"");
  const baseRace=raceParent(rows.find(r=>r.id===origin?.id),rows);
  const parent=useResource<Article>(baseRace?"/api/reference/"+encodeURIComponent(baseRace.id):"");
  const bg=useResource<Article>(background?"/api/reference/"+encodeURIComponent(background.id):"");
  const selectedId=Object.entries(draft.picks).find(([key])=>key.endsWith(":Subclass"))?.[1];
  const sub=useResource<Article>(selectedId&&draft.level>=3?"/api/reference/"+encodeURIComponent(selectedId):"");
  if(!data||(baseRace&&!parent.data)||(origin&&!race.data)||(background&&!bg.data))return <p role="status">{failed||parent.failed||race.failed||bg.failed?"Unable to load class features. Refresh to try again.":"Loading class features…"}</p>;
  const inherited=originSkills(race.data,bg.data,origin,background);
  if(parent.data)inherited.push(...originSkills(parent.data));
  const core=classPlan(row,data,rows,draft,rules,inherited);
  const selector=core.features.flatMap(f=>f.fields).find(f=>f.label==="Subclass");
  const subclass=selector&&rows.find(r=>r.id===core.picks[selector.key]);
  const saved=subclass&&draft.specialization?.id===subclass.id?draft.specialization.picks:{};
  const plan=subclass&&sub.data?subclassPlan(subclass,sub.data,draft.level,rules,core.trained,data.facts["Skill choices"],saved):undefined;
  const classData=plan?.learned.length?classPlan(row,data,rows,draft,rules,inherited,plan.learned):core;
  const features=substep?plan?.features??[]:classData.features;
  const picks=substep?plan?.picks??{}:classData.picks;
  function change(next:ClassDraft){
    const checked=classPlan(row,data!,rows,next,rules,inherited,plan?.learned);
    const keep=subclass&&next.level>=3&&selector&&checked.picks[selector.key]===subclass.id;
    const updated=keep&&sub.data?subclassPlan(subclass,sub.data,next.level,rules,checked.trained,data!.facts["Skill choices"],saved):undefined;
    save({level:next.level,picks:checked.picks,specialization:keep&&updated?{id:subclass.id,picks:updated.picks}:keep?draft.specialization:undefined});
  }
  function choose(key:string,id:string){
    if(substep&&subclass&&sub.data){
      const updated=subclassPlan(subclass,sub.data,draft.level,rules,core.trained,data!.facts["Skill choices"],{...picks,[key]:id});
      const checked=classPlan(row,data!,rows,draft,rules,inherited,updated.learned);
      save({...draft,picks:checked.picks,specialization:{id:subclass.id,picks:updated.picks}});
    }else change({...draft,picks:{...classData.picks,[key]:id}});
  }
  const levels=Array.from({length:20},(_,i)=>i+1);
  const fields=features.flatMap(f=>f.fields);
  const remaining=fields.filter(f=>!f.later&&!picks[f.key]).length;
  const die=data.facts["Hit die"]?.match(/d\d+/i)?.[0].toLowerCase();
  return <div className="class-step">
    <div className="class-bar">
      <div><small>Step {substep?"5 · Subclass":traits?"4 · Class Traits":"1 · Class & Level"} · {row.edition} rules</small><h1>{substep&&subclass?subclass.name:row.name}</h1>
        {subclass&&<span>{substep?row.name+" · "+subclass.title:subclass.name}</span>}
      </div>
      {traits?<span>Level {draft.level}</span>:<label>Level<select value={draft.level} onChange={e=>change({level:Number(e.target.value),picks})}>
        {levels.map(l=><option key={l}>{l}</option>)}
      </select></label>}
      <button onClick={substep?()=>openStep("traits"):traits?switchStep:remove}>{substep?"Back to Class Traits":traits?"Edit class & level":"Change class"}</button>
    </div>
    <div className="class-stats">
      <span>{die&&"Hit dice "+draft.level+die} · Proficiency +{2+Math.floor((draft.level-1)/4)}</span>
      {traits&&(!substep||plan)&&<span role="status">{remaining?remaining+" required choices left":"Required choices complete"}</span>}
    </div>
    {substep&&selector&&<details key={subclass?.id??"choose"} open={!subclass}>
      <summary>{subclass?"Change subclass":"Choose a subclass"}<ChevronDown size={18}/></summary>
      <div className="class-body"><TrainingChoices fields={[selector]} picks={classData.picks} save={(key,id)=>change({...draft,picks:{...classData.picks,[key]:id}})}/></div>
    </details>}
    {substep&&subclass&&(sub.data?<p className="my-4 text-stone-300">{sub.data.summary}</p>:<p role="status">{sub.failed?"Could not load subclass. Try again.":"Loading subclass…"}</p>)}
    {!traits?<div className="mt-6">
      <ClassInfo level={draft.level} data={data}/>
      <button className="action" onClick={switchStep}>Continue to {originLabel} →</button>
    </div>:levels.filter(l=>l<=draft.level).map(level=>{
      const list=features.filter(f=>f.level===level);
      const table=substep?undefined:data.progression;
      const progression=table?.values[level-1]?.[table.titles.indexOf("Features")];
      if(!list.length&&(!progression||progression==="—"))return null;
      return <section key={level}>
        <h2>Level {level}</h2>
        {!list.length&&<p>{progression}</p>}
        {list.map((feature,i)=>{
          const {fields,name,body}=feature;
          const count=fields.filter(f=>picks[f.key]).length;
          return <details key={name+i} open={substep?!!fields.length:level===1&&i===0}>
            <summary><span>{name}</span>
              {!!fields.length&&<small>{count===fields.length?<Check size={18}/>:count+" / "+fields.length}</small>}
              <ChevronDown size={18}/>
            </summary>
            <div className="class-body">
              {/^(Spellcasting|Pact Magic|Magical Secrets|Mystic Arcanum)$/.test(name)&&<p className="text-amber-200">Choose spells later, once all your spell sources are known.</p>}
              {body&&<FeatureText text={body}/>}
              {"table" in feature&&Array.isArray(feature.table)&&<OriginTable title={name} grid={feature.table}/>}
              {fields.some(f=>f.later&&/expertise/i.test(f.label))&&<p>Choose from your proficient skills now, or wait for more proficiencies from later steps.</p>}
              {fields.some(f=>f.label==="Improvement or feat")&&<p>Feats that require unconfirmed scores or origins are hidden until those choices are known.</p>}
              {!!fields.length&&<TrainingChoices fields={fields} picks={picks} save={choose}/>}
              {fields.map(f=>picks[f.key]&&f.options.some(o=>o.id===picks[f.key]&&o.title)?
                <Summary key={picks[f.key]} id={picks[f.key]}/>:null)}
            </div>
          </details>
        })}
      </section>
    })}
    {traits&&(substep||draft.level<3)&&<button className="action mt-5" onClick={()=>openStep("equipment")}>Continue to Equipment →</button>}
    {traits&&!substep&&draft.level>=3&&<button className="action mt-5" onClick={()=>openStep("subclass")}>Continue to Subclass →</button>}
  </div>
}
