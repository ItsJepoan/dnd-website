import {useState} from "react";
import {FlameKindling,Moon,Dices} from "lucide-react";
import type {SheetProps} from "./PlaySheet";
import {Overlay} from "./CreatorDialog";
import {fresh,note,roll,type Trait} from "./playRules";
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
  const dice=hitDice(hp,p);
  const result=recover(hp,p,list,modern,long,priority);
  if(long)for(const {data,item} of magic){
    const key="item:"+item.id;
    if(data.name==="Hat of Wizardry"&&result.next.spent[key]){
      delete result.next.spent[key];
      result.lines.push("Hat of Wizardry · restored cantrip attempt");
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
  async function rollDie(size:number){
    const value=spendDie(hp,p,modern,size,roll(size));
    if(value&&await session.save({play:note(value.next,value.line)}))setSummary(lines=>[...lines??[],value.line]);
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
        <p>{long?"Recover hit points and "+(modern?"all spent Hit Dice.":"up to "+Math.max(1,Math.floor(hp.levels.length/2))+" spent Hit Dice."):"Finish your short rest to spend Hit Dice one at a time for healing."}</p>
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
        <div className="play-buttons">{dice.map(d=><button key={d.key} disabled={!d.left||!p.damage||!hp.total} onClick={()=>rollDie(d.size)}><Dices size={16}/> Roll d{d.size}</button>)}</div>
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
