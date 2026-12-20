import {useState} from "react";
import {FlameKindling,Moon,Dices} from "lucide-react";
import type {SheetProps} from "./PlaySheet";
import {Overlay} from "./CreatorDialog";
import {fresh,note,roll,type Trait} from "./playRules";
import {restRecharge,itemSpells} from "./magicRules";
import {hitDice,preparations,recover,spendDie} from "./restRules";
import {spellPlan} from "./spellRules";
import {SpellPicker,SpellDetails} from "./MagicSteps";
import type {Row} from "./Compendium";

type Props=SheetProps&{list:Trait[];close:()=>void};
export function Rest({magic,session,hp,ctx,list,close,mods,book,spells}:Props){
  const {state:p=fresh,saving,message}=session;
  const [long,setLong]=useState(false);
  const [summary,setSummary]=useState<string[]>();
  const [priority,setPriority]=useState<number>();
  const [prepared,setPrepared]=useState(false);
  const [editing,edit]=useState(false);
  const [draft,setDraft]=useState(book);
  const [preview,inspect]=useState<Row>();
  const modern=ctx.base.row.edition===2024;
  const [manual,setManual]=useState(false);
  const [counts,setCounts]=useState<Record<string,number>>({});
  const dice=hitDice(hp,p);
  const result=recover(hp,p,list,modern,long,priority);
  for(const relic of magic){
    const {data,item}=relic;
    if(!restRecharge(data,long))continue;
    const pool="item:"+item.id;
    for(const key of new Set([pool,...itemSpells(relic).map(s=>s.key)])){
      const count=result.next.spent[key];
      if(!count)continue;
      delete result.next.spent[key];
      result.lines.push(data.name+(key===pool?"":" · "+key.slice(pool.length+1))+" · +"+count);
    }
  }
  const title=long?"Long rest":"Short rest";
  const original=preparations(spells,modern);
  const options=editing?preparations(spellPlan(ctx,draft,mods),modern):original;
  const changes=options.map(({pool,single},i)=>{
    const prior=original[i].pool.chosen;
    const added=pool.chosen.filter(r=>!prior.includes(r));
    const removed=prior.filter(r=>!pool.chosen.includes(r));
    return {added,removed,invalid:removed.length>added.length||single&&(added.length>1||removed.length>1)};
  });
  async function finish(){
    const log=[title,...result.lines].join(" · ");
    if(await session.save({play:note(result.next,log)}))setSummary(result.lines);
  }
  async function spendDice(size:number,count:number,form:FormData){
    let next=p;
    const entries:string[]=[];
    for(let i=0;i<count&&next.damage;i++){
      const n=manual?Number(form.get("die"+i)):roll(size);
      const value=spendDie(hp,next,modern,size,n);
      if(!value)return;
      next=value.next;
      entries.push(value.line);
    }
    if(entries.length&&await session.save({play:note(next,entries.join(" · "))})){
      setSummary(lines=>[...lines??[],...entries]);
      setCounts({});
    }
  }
  async function prepare(){
    const edition=ctx.catalog[0]?.edition===2014?2014:2024;
    const lines=changes.flatMap(({added,removed})=>[
      ...removed.map(r=>"Unprepared · "+r.name),...added.map(r=>"Prepared · "+r.name)]);
    if(await session.save({magic:{edition,books:{...session.books,[edition]:draft}},play:note(p,lines.join(" · "))})){
      setPrepared(true);
      edit(false);
      setSummary(prev=>[...prev??[],...lines]);
    }
  }
  return <Overlay title={summary?title+" complete":"Rest"} close={close} cancelLabel={editing?"Close without saving spells":summary?"Done":"Cancel"}>
    <fieldset disabled={saving} className="play-modal play-controls camp">
      {message&&<p role="alert">{message}</p>}
      {!summary&&<div className="play-buttons">
        <button aria-pressed={!long} onClick={()=>setLong(false)}><FlameKindling size={18}/> Short rest</button>
        <button aria-pressed={long} onClick={()=>setLong(true)}><Moon size={18}/> Long rest</button>
      </div>}
      <div className="camp-values"><span>HP <b>{hp.total?(hp.total-p.damage)+" / "+hp.total:"—"}</b></span>
        {dice.map(d=><span key={d.key}>d{d.size} <b>{d.left} / {d.total}</b></span>)}</div>
      {!summary&&<>
        <p>{long?"Recover hit points and "+(modern?"all spent Hit Dice.":"up to "+Math.max(1,Math.floor(hp.levels.length/2))+" spent Hit Dice."):"Finish your short rest to spend Hit Dice for healing. Stop automatically at full HP."}</p>
        {long&&!!original.length&&<p>You can change prepared spells after resting.</p>}
        {long&&!modern&&dice.filter(d=>d.used).length>1&&<label>Recover first <select value={priority??""} onChange={e=>setPriority(Number(e.target.value))}>
          {dice.filter(d=>d.used).map(d=><option key={d.key} value={d.size}>d{d.size}</option>)}
        </select></label>}
      </>}
      <h3>{summary?"Rest summary":"What will change"}</h3>
      <div role="status">{(summary??result.lines).length?<ul>{(summary??result.lines).map((line,i)=><li key={i}>{line}</li>)}</ul>:<p>No resources needed restoring.</p>}</div>
      {!summary?<button className="camp-finish" onClick={finish}>Finish {title.toLowerCase()}</button>:!long?<>
        <h3>Spend Hit Dice</h3>
        <p>{!hp.total?"Complete hit points in the builder first.":!p.damage?"You’re at full health.":dice.some(d=>d.left)?"Each roll adds your Constitution modifier.":"No Hit Dice left."}</p>
        <div className="play-buttons"><button aria-pressed={!manual} onClick={()=>setManual(false)}>Roll</button>
          <button aria-pressed={manual} onClick={()=>setManual(true)}>Manual</button></div>
        {dice.filter(d=>d.left).map(d=>{
          const count=Math.min(d.left,counts[d.key]??1);
          return <form className="play-buttons" key={d.key+d.left} onSubmit={e=>{e.preventDefault();void spendDice(d.size,count,new FormData(e.currentTarget))}}>
            <label>Number of d{d.size}<select value={count} onChange={e=>setCounts({...counts,[d.key]:Number(e.target.value)})}>
              {Array.from({length:d.left},(_,i)=><option key={i}>{i+1}</option>)}</select></label>
            {manual&&Array.from({length:count},(_,i)=><label key={i}>Die {i+1}<input required type="number" min={1} max={d.size} name={"die"+i}/></label>)}
            <button disabled={!p.damage||!hp.total}><Dices size={16}/> {manual?"Apply":"Roll"} {count}d{d.size}</button>
          </form>
        })}
      </>:!!original.length&&!editing&&!prepared?<button onClick={()=>{setDraft(book);edit(true)}}>Change prepared spells</button>:null}
      {editing&&<div className="magic">
        {options.map(({name,pool,single})=><section key={pool.key}>
          <h3>{name}</h3>
          <p>{single?"Replace one spell.":"Change any prepared spells."}{name==="Wizard"?" Choose from your spellbook.":""}</p>
          <SpellPicker pool={pool} inspect={inspect} change={ids=>setDraft({...draft,spells:{...draft.spells,[pool.key]:ids}})}/>
        </section>)}
        {changes.some(c=>c.invalid)&&<p role="alert">Replace each removed spell and stay within the class limit.</p>}
        <div className="play-buttons"><button onClick={()=>edit(false)}>Discard changes</button>
          <button disabled={changes.some(c=>c.invalid)||!changes.some(c=>c.added.length)} onClick={prepare}>Save prepared spells</button></div>
      </div>}
      {preview&&<SpellDetails row={preview} close={()=>inspect(undefined)}/>}
    </fieldset>
  </Overlay>
}
