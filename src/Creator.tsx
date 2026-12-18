import type {Play} from "./playRules";
import type {Health} from "./characterStats";
import AppearanceStep,{type Profile} from "./AppearanceStep";
import MagicSteps from "./MagicSteps";
import type {Scores} from "./abilityRules";
import type {SpellDraft} from "./spellRules";
import {Overlay} from "./CreatorDialog";
import {readImage} from "./readImage";
import EquipmentStep from "./EquipmentStep";
import type {Inventory} from "./equipment";
import {ClassInfo} from "./ClassInfo";
import {OriginTable, RaceArt} from "./OriginDisplay";
import OriginStep from "./OriginStep";
import type {Origin} from "./originRules";
import {SourceList} from "./SourceList";
import { useRef, useState } from "react";
import { Link,useNavigate } from "react-router";
import { Check, ChevronRight, Plus } from "lucide-react";
import ClassStep from "./ClassStep";
import { allowed, type Rules, type ClassDraft } from "./classRules";
import type { Row, Article } from "./Compendium";
import { useResource } from "./useResource";
import "./creator.css";

const presets = ["Forest warden", "Sun knight", "Moon seer", "Ember rogue"];
function Portrait({image}: {image:string}) {
  if (image.startsWith("data:image/jpeg;base64,")) return <img alt="" src={image}/>;
  const i = presets.indexOf(image);
  if (i<0) return <svg viewBox="0 0 100 100" aria-hidden="true">
    <path fill="#19161a" d="M3 100Q6 79 32 74L38 64Q31 59 30 49Q23 45 26 36L25 25Q30 9 50 9Q73 9 75 29L74 36Q77 46 70 49Q69 59 62 64L68 74Q94 79 97 100Z"/>
  </svg>;
  const color=["#327567","#956036","#695595","#9c3942"][i];
  return <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" fill={color}/>
    <circle cx="50" cy="45" r="38" fill="#ffdb96"/>
    <path fill="#201924" d="M0 100L5 82 25 70 18 58Q19 22 50 6Q81 22 82 58L75 70 95 82 100 100Z"/>
    <path fill={color} d="M19 58Q23 21 50 6Q79 23 81 58L50 27ZM0 100L5 82 24 72 50 93 76 72 95 82 100 100Z"/>
    <path fill="#fff1ad" d="M32 46L46 50Q37 56 32 46M68 46L54 50Q63 56 68 46"/>
    {i===0&&<path stroke="#422b24" strokeWidth="4" fill="none" d="M33 35L14 17 12 3M14 17L4 13M67 35L86 17 88 3M86 17L96 13"/>}
    {i===1&&<path fill="#eaba65" d="M18 10L40 29 50 14 60 29 82 10 71 40 56 41 50 70 44 41 29 40Z"/>}
    {i===2&&<path fill="#fff2ca" d="M41 15Q50 29 59 15Q50 40 41 15M28 52Q50 86 72 52L61 81 50 88 39 81Z"/>}
    {i===3&&<path fill={color} d="M27 62L50 54 73 62 50 85Z"/>}
    <path fill="#f3c274" d="M50 84L56 90 50 98 44 90Z"/>
  </svg>
}

function Picker({choose,close}:{choose:(s:string)=>void;close:()=>void}){
  const [error,setError]=useState("");
  async function upload(file:File){
    try {
      choose(await readImage(file));
    } catch {setError("Choose a valid PNG, JPEG or WebP up to 10 MB.")}
  }
  return <Overlay title="Character Portrait" close={close}>
    <div className="portraits">{presets.map(s=><button key={s} onClick={()=>choose(s)}><Portrait image={s}/>{s}</button>)}</div>
    <label className="block my-5">Upload your own image
      <input className="block w-full mt-2 file:cursor-pointer file:bg-amber-200 file:text-black file:p-2 file:mr-3 file:rounded" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
        const file=e.target.files?.[0]; if(file)void upload(file);
      }}/>
    </label>
    {error&&<p role="alert">{error}</p>}
    <button className="text-amber-200" onClick={()=>choose("")}>Use default silhouette</button>
  </Overlay>
}

function Preview({row,lineage,close,add}:{row:Row;lineage?:string;close:()=>void;add:()=>void}){
  const {data,failed}=useResource<Article>("/api/reference/"+encodeURIComponent(row.id));
  const kind=row.section==="Classes"?"Class":row.section==="Backgrounds"?"Background":row.edition===2014?"Race":"Species";
  return <Overlay title={lineage?row.name+" · "+lineage:row.name} close={close} action={<button className="action" disabled={!data} onClick={add}>Add {kind}</button>}>
    <small>{row.title} · {row.edition} rules</small>
    {data?kind==="Class"?<ClassInfo data={data}/>:<><div className="origin-heading"><p className="my-4">{data.summary}</p>{row.section==="Species"&&<RaceArt name={row.name}/>}</div>
      <dl>{(kind==="Background"?["Abilities","Skills","Tools","Feat","Feature"]:["Size","Speed","Abilities","Creature type"]).map(k=>data.facts[k]&&<div key={k}><dt>{k}</dt><dd>{data.facts[k]}</dd></div>)}</dl>
      <details><summary>Core {kind.toLowerCase()} traits</summary>
        {Object.entries(data.facts).map(([k,v])=><p key={k}><strong>{k}</strong> · {v}</p>)}
      </details>
      {data.blocks.map(([h,b],i)=>((data.tables?.[i])||(b.trim()&&b.trim()!==data.summary.trim()))&&<details key={i}>
        <summary>{h}</summary>{data.tables?.[i]?<OriginTable title={h} grid={data.tables[i]} selected={lineage}/>:<p className="whitespace-pre-line">{b}</p>}
      </details>)}
    </>:<p role="status">{failed?"Couldn’t load details. Close and try again.":"Loading class…"}</p>}
  </Overlay>
}

export type Draft={extra?:import("./multiclass").Extra[];play?:Play;health?:Health;profile?:Profile;scores?:Scores;magic?:SpellDraft;inventory?:Inventory;origin?:Origin;background?:Origin;name:string; image:string; classId?:string; training?:ClassDraft; rules?:Rules};
const defaults:Rules={edition:"mixed",noUA:false};
const modes=[
  [2024,"2024 Only","5.5e Core Rules and 2024 character options."],
  [2014,"2014 Only","5e Core Rules and 2014 character options."],
  ["mixed","2024 / 2014 Mixable","Combine subclasses, feats and spells from either edition. Your class determines level progression."]
] as const;

function RuleSettings({draft,rows,apply,cancel}:{draft:Draft;rows:Row[];apply:(d:Partial<Draft>)=>void;cancel:()=>void}){
  const [rules,set]=useState(draft.rules??defaults);
  const excluded=new Set(rows.filter(r=>!allowed(r,rules)).map(r=>r.id));
  const reset=!!draft.classId&&excluded.has(draft.classId);
  const dropBackground=!!draft.background&&excluded.has(draft.background.id);
  const dropOrigin=!!draft.origin&&excluded.has(draft.origin.id);
  const kept=Object.entries(draft.training?.picks??{}).filter(([,id])=>!excluded.has(id));
  const changed=kept.length!==Object.keys(draft.training?.picks??{}).length;
  return <div className="creator-settings">
    <small>Step 0</small><h1>Character Settings</h1>
    <fieldset><legend>Rules edition</legend>
      {modes.map(([edition,label,copy])=><label key={edition}>
        <input type="radio" name="edition" checked={rules.edition===edition} onChange={()=>set({...rules,edition})}/>
        <span>{label}<small>{copy}</small></span>
      </label>)}
    </fieldset>
    <fieldset><legend>Sources</legend>
      <label><input type="checkbox" checked={rules.noUA} onChange={e=>set({...rules,noUA:e.target.checked})}/>
        <span>No Unearthed Arcana<small>Exclude playtest options from this character.</small></span>
      </label>
    </fieldset>
    {dropBackground&&<p role="alert">Continuing will remove the excluded background and its choices.</p>}
    {dropOrigin&&<p role="alert">Continuing will remove the excluded race or species and its choices.</p>}
    {(reset||changed)&&<p role="alert">{reset?"Continuing will remove the selected class and its choices. Your name and portrait will stay.":"Continuing will clear choices from excluded sources."}</p>}
    <div className="flex items-center justify-end gap-5">
      {draft.rules&&<button onClick={cancel}>Cancel</button>}
      <button className="action" onClick={()=>apply({rules,background:dropBackground?undefined:draft.background,origin:dropOrigin?undefined:draft.origin,classId:reset?undefined:draft.classId,
        training:reset||!draft.training?undefined:{...draft.training,picks:Object.fromEntries(kept)}})}>
        Continue to Class <ChevronRight size={17}/>
      </button>
    </div>
  </div>
}
function originLabel(draft:Draft){
  if(draft.origin)return draft.origin.id.startsWith("2014-")?"Race":"Species";
  return draft.rules?.edition===2014?"Race":draft.rules?.edition===2024?"Species":"Species / Race";
}
function CreatorProgress({draft,current,go}:{draft:Draft;current:number;go:(step:number)=>void}){
  const origin=originLabel(draft);
  const unlocked=(draft.training?.level??1)>=3;
  const steps=["Settings","Class & Level",origin,"Background","Class Traits","Subclass","Equipment","Abilities & Skills","Health","Spells","Appearance","Review"];
  return <nav className="creator-progress" aria-label="Character creation progress">
    <ol>{steps.map((label,index)=>{
      const i=index===8?7.5:index>8?index-1:index;
      if(i===5&&!unlocked)return null;
      const available=i===0||(i===1&&!!draft.rules)||((i>=2&&i<=10)&&!!draft.classId);
      const passed=available&&i<current&&(i!==2||!!draft.origin)&&(i!==3||!!draft.background);
      return <li key={i} className={passed?"passed":""}>
        <button disabled={!available} aria-current={i===current?"step":undefined}
          title={available?label:i>1&&i!==4?"Coming later":"Complete the previous step first"}
          onClick={()=>{if(i!==current)go(i)}}>
          <span aria-hidden="true">{passed?<Check size={15}/>:i===7.5?"7b":i}</span>{label}
        </button>
      </li>
    })}</ol>
  </nav>
}

export default function Creator({user,initial,sheet,readOnly=false}:{readOnly?:boolean;initial?:Draft;sheet?:string;user:{id:string;name:string}}){
  const route=useNavigate();
  const [id]=useState(()=>sheet??crypto.randomUUID());
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const key="creator:"+user.id+(sheet?":"+sheet:"");
  const [draft,setDraft]=useState<Draft>(()=>{
    if(readOnly&&initial)return initial;
    try {
      const saved=sessionStorage.getItem(key);
      if(saved){
        const local=JSON.parse(saved);
        return initial?{...local,play:initial.play}:local;
      }
    } catch { /* Storage may be disabled. */ }
    return initial??{name:user.name+"'s Character",image:""};
  });
  const [warning,warn]=useState(false);
  const [settings,configure]=useState(!draft.rules);
  const screens=["settings","level","origin","background","traits","subclass","equipment","abilities","spells","appearance","review"] as const;
  const [screen,navigate]=useState<typeof screens[number]|"list"|"health">(sheet?"review":"level");
  const latest=useRef(draft);
  function go(step:number){
    configure(step===0);
    if(step!==0)navigate(step===7.5?"health":screens[step]);
    window.scrollTo(0,0);
  }
  function update(change:Partial<Draft>){
    const next={...latest.current,...change};
    if(next.extra?.length){
      if(next.classId!==latest.current.classId){
        if(!window.confirm("Changing your starting class removes additional classes and their hit dice. Continue?"))return;
        next.extra=undefined;
      }
      else if(next.training?.level!==latest.current.training?.level){
        window.alert("Remove additional classes in Review before changing your starting level.");
        return;
      }else if(change.rules&&next.extra.some(c=>data?.some(r=>r.id===c.id&&!allowed(r,change.rules!)))){
        window.alert("Remove excluded classes in Review before changing sources.");
        return;
      }
    }
    latest.current=next;
    setDraft(next);
    try {sessionStorage.setItem(key,JSON.stringify(next));warn(false)} catch {warn(true)}
  }
  const {data,failed}=useResource<Row[]>("/api/reference");

  const [picker,pick]=useState(false);
  const [preview,show]=useState<Row>();
  const [ancestry,setAncestry]=useState<{row:Row;lineage?:string}>();
  const rules=draft.rules??defaults;
  const classes=data?.filter(r=>r.section==="Classes"&&allowed(r,rules))??[];
  const selected=classes.find(r=>r.id===draft.classId);
  async function confirm(){
    if(saving)return;
    if(!draft.name.trim()||draft.name.trim().length>80){setMessage("Enter a character name of 1–80 characters.");return}
    setSaving(true);setMessage("");
    try{
      const response=await fetch("/api/builds/"+id,{method:"PUT",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...draft,rules,training:draft.training??{level:1,picks:{}}})});
      if(!response.ok){setMessage((await response.json()).error||"Could not save your character.");return}
      if(latest.current!==draft){setMessage("You made changes while saving. Save again to include them.");return}
      try{sessionStorage.removeItem(key)}catch{/* storage unavailable */}
      route("/dashboard",{replace:true});window.scrollTo(0,0);
    }catch{setMessage("Could not save your character. Check your connection and try again.")}
    finally{setSaving(false)}
  }
  async function savePlay(change:Partial<Draft>){
    if(saving||!sheet)return;
    const next={...latest.current,...change};
    setSaving(true);setMessage("");
    try{
      const response=await fetch("/api/builds/"+sheet,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(next)});
      if(!response.ok)throw Error();
      latest.current=next;setDraft(next);
      try{
        const pending=sessionStorage.getItem(key);
        if(pending){
          const local:Draft=JSON.parse(pending);
          // Keep unrelated edits when play changes inventory or advances a level.
          const merged={...local,...change};
          if(change.inventory&&local.inventory&&local.classId===next.classId){
            merged.inventory={...change.inventory,picks:local.inventory.picks};
          }
          if(change.training&&local.classId===next.classId&&local.training){
            merged.training={...change.training,picks:{...local.training.picks,...change.training.picks}};
          }
          sessionStorage.setItem(key,JSON.stringify(merged));
        }
      }catch{warn(true)}
      return true;
    }catch{setMessage("Could not save this change. Check your connection and try again.");return false}
    finally{setSaving(false)}
  }
  const action=readOnly&&sheet?<div className="sheet-action">
    <Link className="action" to={"?sheet="+encodeURIComponent(sheet)+"&view=edit"}>Edit Character</Link>
  </div>:<div className="sheet-action"><button className="action" disabled={saving} onClick={confirm}>{saving?"Saving…":sheet?"Save Changes":"Confirm Character"}</button>
    {message&&<p role="alert">{message}</p>}</div>;
  const header=<>
    <Link to="/dashboard">← My characters</Link>
    {!readOnly&&<CreatorProgress draft={draft} current={settings?0:!draft.classId||screen==="list"?1:screen==="health"?7.5:screens.indexOf(screen)} go={go}/>}
  </>;
  if(settings)return <main className="creator">
    {header}
    {data?<RuleSettings draft={draft} rows={data} cancel={()=>configure(false)} apply={d=>{
      update(d);configure(false);if(!d.classId)navigate("list");window.scrollTo(0,0);
    }}/>:<p role="status">{failed?"Unable to load sources. Refresh to try again.":"Loading sources…"}</p>}
  </main>;
  const identity=readOnly?<div className="identity">
    <div className="sheet-portrait"><Portrait image={draft.image}/></div>
    <div className="sheet-name"><small>Character Name</small><strong>{draft.name}</strong></div>
  </div>:<div className="identity">
      <button className="portrait" aria-label="Choose character portrait" onClick={()=>pick(true)}>
        <Portrait image={draft.image}/><Plus size={23}/>
      </button>
      <label>Character Name<input value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
    </div>;
  return <main className="creator">
    {header}
    {screen!=="review"&&identity}
    {warning&&<p role="alert">This tab couldn’t save your draft. Refreshing may lose changes.</p>}
    {readOnly&&!selected?<p role="status">{failed||data?"Unable to load this character’s class.":"Loading character…"}</p>:
    selected&&screen==="appearance"?<AppearanceStep profile={draft.profile} background={draft.background?.id}
      save={fn=>update({profile:fn(latest.current.profile??{fields:{},pictures:[]})})} go={target=>{navigate(target);window.scrollTo(0,0)}}/>:
    selected&&data&&(screen==="abilities"||screen==="health"||screen==="spells"||screen==="review")?<MagicSteps extra={draft.extra} savedPlay={draft.play} session={readOnly?{state:draft.play,books:draft.magic?.books,save:savePlay,saving,message}:undefined} action={action} identity={identity} health={draft.health} profile={draft.profile} inventory={draft.inventory} edit={readOnly?undefined:go} screen={screen} base={selected} rows={data} origin={draft.origin}
      background={draft.background} training={draft.training??{level:1,picks:{}}} rules={rules} magic={draft.magic} scores={draft.scores}
      update={update} go={target=>{navigate(target);window.scrollTo(0,0)}}/>:
    selected&&data&&screen==="equipment"?<EquipmentStep row={selected} rows={data} origin={draft.origin} background={draft.background}
      inventory={draft.inventory} training={draft.training?.picks??{}} advanced={(draft.training?.level??1)>=3}
      save={inventory=>update({inventory})} go={target=>{navigate(target);window.scrollTo(0,0)}}/>:
    selected&&data&&screen==="background"?<OriginStep isBackground key={"bg:"+draft.background?.id}
      rows={data.filter(r=>allowed(r,rules))} label="Background" value={draft.background} mix={rules.edition==="mixed"}
      other={data.find(r=>r.id===draft.origin?.id)?.edition} save={background=>update({background})} preview={setAncestry}
      next={()=>{navigate("traits");window.scrollTo(0,0)}}/>:
    selected&&data&&screen==="origin"?<OriginStep level={(draft.training?.level??1)+(draft.extra??[]).reduce((n,c)=>n+c.training.level,0)} key={draft.origin?.id+":"+draft.origin?.lineage}
      rows={data.filter(r=>allowed(r,rules))} label={originLabel(draft)} value={draft.origin} mix={rules.edition==="mixed"}
      other={data.find(r=>r.id===draft.background?.id)?.edition} save={origin=>update({origin})} preview={setAncestry}
      next={()=>{navigate("background");window.scrollTo(0,0)}}/>:
    selected&&data&&screen!=="list"?<ClassStep origin={draft.origin} background={draft.background} originLabel={originLabel(draft)} substep={screen==="subclass"} openStep={target=>{navigate(target);window.scrollTo(0,0)}} traits={screen==="traits"||screen==="subclass"} switchStep={()=>{navigate(screen==="traits"?"level":"origin");window.scrollTo(0,0)}} key={[selected.id,draft.origin?.id,draft.background?.id].join(":")} row={selected} rows={data} rules={rules} draft={draft.training??{level:1,picks:{}}}
      save={training=>update({training})} remove={()=>{navigate("list");window.scrollTo(0,0)}}/>:<>
    {selected&&<button className="mb-4 text-amber-200" onClick={()=>navigate("level")}>← Keep {selected.name} ({selected.edition})</button>}
    {data?<SourceList items={classes} subject="Class" selected={selected?.id} choose={show}/>:<p role="status">{failed?"Unable to load classes.":"Loading classes…"}</p>}
    </>}
    {ancestry&&<Preview {...ancestry} close={()=>setAncestry(undefined)} add={()=>{
      const {row,lineage}=ancestry;
      const same=draft.origin?.id===row.id&&draft.origin.lineage===lineage;
      if(row.section==="Backgrounds")update({background:{id:row.id,picks:{}}});
      else update({origin:{id:row.id,lineage,picks:same?draft.origin!.picks:{}}});
      setAncestry(undefined);window.scrollTo(0,0);
    }}/>}
    {picker&&<Picker close={()=>pick(false)} choose={image=>{update({image});pick(false)}}/>}
    {preview&&<Preview row={preview} close={()=>show(undefined)} add={()=>{
      update({classId:preview.id,training:preview.id===draft.classId?draft.training:undefined});navigate("level");show(undefined);window.scrollTo(0,0);
    }}/>}
  </main>
}
