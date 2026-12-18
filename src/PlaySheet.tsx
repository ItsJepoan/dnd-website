import {Link} from "react-router";
import {castEffect,effectText,endEffects,type Effect} from "./spellEffects";
import {Sparkles} from "lucide-react";
import {FlameKindling} from "lucide-react";
import {Rest} from "./Rest";
import {hitDice} from "./restRules";
import {totalLevel,classes} from "./multiclass";
import {useEffect,useState,type ReactNode} from "react";
import type {Draft} from "./Creator";
import type {ReviewProps} from "./ReviewStep";
import {featNames,defense,gearSources,healthPlan,checks,wearable} from "./characterStats";
import {rank,type spellPlan} from "./spellRules";
import {fresh,deathSave,heal,hit,stabilize,spend,roll,traits,note,type Play} from "./playRules";
import {Overlay} from "./CreatorDialog";
import {ItemEditor} from "./EquipmentStep";
import type {CustomItem,Inventory} from "./equipment";
import {useResource} from "./useResource";
import type {Article} from "./Compendium";
import {LevelUp} from "./LevelUp";
import "./play.css";

export type Session={books?:NonNullable<Draft["magic"]>["books"];state?:Play;save:(change:Partial<Draft>)=>Promise<boolean|undefined>;saving:boolean;message:string};
export type SheetProps=Pick<ReviewProps,"ctx"|"rows"|"rules"|"inventory"|"action"|"health"|"scores"|"book">&{
 session:Session;mods:Record<string,number|undefined>;ac:ReturnType<typeof defense>;hp:ReturnType<typeof healthPlan>;
 result:ReturnType<typeof checks>;spells:ReturnType<typeof spellPlan>;banner:(controls:ReactNode)=>ReactNode;
 abilities:ReactNode;classInfo:ReactNode;origins:ReactNode;
};
const tabs=["Home","Class","Origin","Equipment","Spells","Actions"];
const standard={
 "Actions":["Attack","Dash","Disengage","Dodge","Help","Hide","Ready","Search","Use an Object"],
 "Bonus actions":["Two-weapon fighting"],
 "Reactions":["Opportunity attack","Readied action"],
 "Free actions & triggers":["Speak briefly","Interact with an object","Drop an item"]
};
function SpellText({id}:{id:string}){
 const {data,failed}=useResource<Article>("/api/reference/"+encodeURIComponent(id));
 return data?<div><p>{Object.values(data.facts).join(" · ")}</p><p>{data.summary}</p>
 {data.blocks.map(([h,b],i)=>b!==data.summary&&<p key={i}><strong>{h}</strong> {b}</p>)}</div>:failed?"Details unavailable":"Loading…";
}

export default function PlaySheet(props:SheetProps){
 const {session,ctx,mods,ac,hp,result,spells,action,banner,abilities,classInfo,origins}=props;
 const {state:stored=fresh,saving,message}=session;
 const p=ctx.base.row.name==="Warlock"&&!ctx.extra?.length&&Object.keys(stored.spent).some(k=>k.startsWith("slot:"))
   ?{...stored,spent:Object.fromEntries(Object.entries(stored.spent).map(([k,n])=>[k.replace(/^slot:/,"pact:"),n]))}:stored;
 const inv:Inventory=props.inventory??{items:[],picks:{}};
 const [tab,select]=useState("Home");
 const [modal,open]=useState("");
 const [amount,setAmount]=useState("");
 const [manual,setManual]=useState("");
 const [item,editItem]=useState<CustomItem>();
 const [expanded,expand]=useState<string[]>([]);
 const [targets,target]=useState<Record<string,boolean>>({});
 const [rankChoice,chooseRank]=useState<Record<string,number>>({});
 const [extra,setExtra]=useState("");
 const [category,setCategory]=useState("Actions");
 const [reduction,reduce]=useState(0);
 const max=hp.total??0;
 const current=p.fails===3||p.stable||p.previous!==undefined?0:Math.max(0,max-p.damage);
 const dead=p.fails>=3;
 const down=dead||!!max&&!current;
 const level=totalLevel(ctx);
 const selected=featNames(ctx);
 const trainedFeats=new Set(classes(ctx).flatMap(c=>Object.values(c.training.picks)));
 const pickedNames=new Set(ctx.feats.filter(r=>trainedFeats.has(r.id)).map(r=>r.name));
 const featIds=JSON.stringify(ctx.feats.filter(r=>trainedFeats.has(r.id)||
    (selected.has(r.name)&&!pickedNames.has(r.name)&&r.edition===(ctx.bg?.row.edition??ctx.base.row.edition))).map(r=>[r.id,r.name]));
 const [featActions,loadFeats]=useState<{name:string;body:string}[]>([]);
 useEffect(()=>{
   const abort=new AbortController();
   const ids:[string,string][]=JSON.parse(featIds);
   void Promise.all(ids.map(async ([id,name])=>{
     const response=await fetch("/api/reference/"+encodeURIComponent(id),{signal:abort.signal});
     if(!response.ok)return [];
     const data:Article=await response.json();
     return [{name,body:data.blocks.map(([,text])=>text).join("\n")}];
   })).then(data=>{if(!abort.signal.aborted)loadFeats(data.flat())}).catch(()=>{});
   return ()=>abort.abort();
 },[featIds]);
 const list=traits(ctx,result,mods,featActions);
 const remaining=(key:string,limit:number)=>Math.max(0,limit-(p.spent[key]||0));
 function close(){open("");setAmount("");reduce(0);setManual("");editItem(undefined)}
 async function apply(state:Play,line:string,change:Partial<Draft>={},dismiss=false){
   if(saving)return;
   if(await session.save({...change,play:note(state,line)})&&dismiss)close();
 }
 const n=Number(amount);
 const valid=Number.isInteger(n)&&n>0&&n<=100000;
 const stone=list.find(t=>t.name==="Stone's Endurance"||t.name.startsWith("Stone's Endurance ("));
 const recovery=list.filter(t=>/^(Relentless Endurance|Undying Sentinel|Relentless Rage|Strength of the Grave|Blazing Revival|Soul of Artifice|Necrotic Husk|Power of Shadow|Ancient Might|Undead Fortitude)$/.test(t.name)&&(!t.limit||remaining(t.key,t.limit)));
 function saveThrow(value:number){
   const next=deathSave(p,max,value);
   setManual("");
   void session.save({play:next});
 }
 const hpField=<label>Amount<input type="number" min={1} max={100000} inputMode="numeric" value={amount} onChange={e=>setAmount(e.target.value)}/></label>;
 const healthMenu=<div className="play-controls">
   <h3>{current} / {max} HP · {p.temp} temporary</h3>
   {hpField}
   {stone&&remaining(stone.key,stone.limit)>0&&<button disabled={!!reduction} onClick={()=>reduce(Math.max(1,roll(12)+(mods.CON??0)))}>{reduction?"Reduce damage by "+reduction:"Stone’s Endurance · 1d12 + CON"}</button>}
   <div className="play-buttons">
    <button disabled={!valid} onClick={()=>apply(hit(reduction&&stone?spend(p,stone.key):p,max,Math.max(0,n-reduction)),"Damage · "+Math.max(0,n-reduction),{},true)}>Take damage</button>
    <button disabled={!valid||current===max} onClick={()=>apply(heal(p,max,n),"Healed · "+Math.min(n,p.damage),{},true)}>Heal</button>
    <button disabled={!valid} onClick={()=>apply({...endEffects(p,e=>e.name===p.tempSource),temp:n},"Temporary HP · "+n,{},true)}>Set temp HP</button>
    {!!p.temp&&<button onClick={()=>apply({...endEffects(p,e=>e.name===p.tempSource),temp:0},"Temporary HP cleared",{},true)}>Clear temp HP</button>}
   </div>
   <p>Temporary HP replaces the previous amount and absorbs damage first.</p>
 </div>;
 const deathPanel=<section className="play-controls play-death">
   <h2>{dead?"Deceased":p.stable?"Stable · 0 HP":"Death saving throws"}</h2>
   {dead?<><button onClick={()=>apply(heal(p,max,1),"Revivify · 1 HP",{},true)}>Revivify</button>
     <p>In a party? <Link className="text-amber-200 underline" to="/campaigns">Open campaigns</Link> to choose a replacement or wait for revival.</p></>:<>
    {!p.stable&&<>
     {p.previous!==undefined&&!p.wins&&!p.fails&&recovery.map(t=>{
       const owner=classes(ctx).find(c=>c.base.row.name===(t.name==="Undying Sentinel"?"Paladin":"Barbarian"))??ctx;
       const gain=t.name==="Undying Sentinel"&&owner.sub?.row.edition===2024?1+owner.training.level*3:t.name==="Relentless Rage"&&ctx.base.row.edition===2024?2*owner.training.level:t.name==="Blazing Revival"?Math.floor(max/2):1;
       return <div key={t.key}><details open={t.name!=="Relentless Endurance"}><summary>{t.name} · Requirements</summary><p>{t.body}</p></details>
        <button onClick={()=>apply(spend(heal(p,max,gain),t.key),t.name+" · "+gain+" HP",{},true)}>Use {t.name} · {gain} HP</button></div>
     })}
     <h3>Successes {p.wins}/3 · Failures {p.fails}/3</h3>
     <p>10 or higher succeeds. A 1 counts twice against you. A 20 restores 1 HP.</p>
     <div className="play-buttons">
       <button onClick={()=>saveThrow(roll(20))}>Roll d20</button>
       <label>Manual d20<input type="number" min={1} max={20} value={manual} onChange={e=>setManual(e.target.value)}/></label>
       <button disabled={!Number.isInteger(+manual)||+manual<1||+manual>20} onClick={()=>saveThrow(+manual)}>Apply roll</button>
       <button onClick={()=>apply(stabilize(p),"Stabilized")}>Stabilize</button>
       <button onClick={()=>apply(heal(p,max,p.previous||1),"Death saves canceled",{},true)}>Cancel · restore {p.previous||1} HP</button>
     </div>
    </>}
    {hpField}<button disabled={!valid} onClick={()=>apply(heal(p,max,n),"Healed · "+n,{},true)}>Heal</button>
   </>}
   <p>{p.log[0]}</p>
 </section>;
 const gear=[...gearSources(ctx,inv).flatMap(g=>g.items.map(i=>({...i,source:g.label,custom:undefined}))),
   ...inv.items.map(i=>({...i,source:i.type||"Custom",custom:i}))];
 function equipment(armorOnly=false){
   const cards=gear.map(i=>{
     const piece=wearable(i.id,i.name,i.custom?.type);
     const worn=piece&&inv[piece.slot]===i.id;
     const removed=p.removed.includes(i.id);
     if(armorOnly&&(!piece||removed))return null;
     const cleared={...inv,...(piece&&worn?{[piece.slot]:undefined}:{})};
     const key="item:"+i.id;
     const limit=p.limits[key]??(/potion|scroll|ration|elixir/i.test(i.name+" "+i.source)?Number(i.name.match(/^\d+/)?.[0]||1):0);
     return <article className="play-row" key={i.id}>
       {i.custom?.image&&<img src={i.custom.image} alt=""/>}
       <div><small>{i.source}</small><h3>{i.name}</h3>{i.custom?.description&&<p>{i.custom.description}</p>}</div>
       {removed?<button onClick={()=>apply({...p,removed:p.removed.filter(id=>id!==i.id)},"Restored "+i.name)}>Restore</button>:<>
        {piece&&<button aria-label={(worn?"Unequip ":"Equip ")+i.name} disabled={piece.slot==="armor"&&ctx.race?.row.name==="Tortle"} onClick={()=>apply(!worn&&piece.slot==="armor"?endEffects(p,e=>e.name==="Mage Armor"):p,(worn?"Unequipped ":"Equipped ")+i.name,{inventory:{...inv,[piece.slot]:worn?undefined:i.id}})}>{worn?"Unequip":"Equip"} · {piece.base} AC</button>}
        {!armorOnly&&<>
         {counter(key,limit,i.name)}
         {i.custom&&<button onClick={()=>editItem(i.custom)}>Edit</button>}
         <button onClick={()=>apply({...p,removed:[...p.removed,i.id]},"Removed "+i.name,{inventory:cleared})}>Remove</button>
        </>}
       </>}
     </article>
   });
   return <div className="play-controls">
     {!armorOnly&&<button onClick={()=>editItem({id:"",name:"",type:"",image:"",description:""})}>Add custom item</button>}
     {cards.some((card,i)=>card&&!p.removed.includes(gear[i].id))?cards.filter((_,idx)=>!p.removed.includes(gear[idx].id)):<p>{armorOnly?"No armor or shields in your inventory.":"No items in your inventory."}</p>}
     {!armorOnly&&p.removed.length>0&&<details><summary>Removed items</summary>{cards.filter((_,idx)=>p.removed.includes(gear[idx].id))}</details>}
   </div>
 }
 function counter(key:string,limit:number,name:string,short=false){
   const cap=p.limits[key]??limit;
   const left=remaining(key,cap);
   const used=p.spent[key]||0;
   return <div className="play-buttons">
     <button disabled={!!cap&&!left} aria-label={"Use "+name} onClick={()=>{
       let next=cap?spend(p,key):p;
       let line="Used "+name;
       if(name==="Second Wind"&&max){
         const gain=roll(10)+(classes(ctx).find(c=>c.base.row.name==="Fighter")?.training.level??level);
         next=heal(next,max,gain);line+=" · +"+Math.min(gain,p.damage)+" HP";
       }
       if(/^(?:\d+ )?potion of healing$/i.test(name)&&max){
         const gain=roll(4)+roll(4)+2;
         next=heal(next,max,gain);line+=" · +"+Math.min(gain,p.damage)+" HP";
       }
       void apply(next,line)
     }}>Use {cap?left+" / "+cap:""}</button>
     {!!used&&!!cap&&<button onClick={()=>apply(spend(p,key,-1),"Restored a use · "+name)}>+1 use</button>}
     <details><summary>Uses</summary><form onSubmit={e=>{
       e.preventDefault();const count=Number(new FormData(e.currentTarget).get("limit"));
       void apply({...p,limits:{...p.limits,[key]:count}},"Updated limit · "+name)
     }}><label>Maximum (0 = unlimited)<input name="limit" type="number" min={0} max={9999} defaultValue={cap} required/></label>
     <button>Set limit</button>{short&&<small>Short rest</small>}</form></details>
   </div>
 }

 const counts=[...spells.slots,...spells.pact];
 const slotKey=(tier:number)=>(tier>9||!ctx.extra?.length&&ctx.base.row.name==="Warlock"?"pact:":"slot:")+((tier-1)%9+1);
 const slotLabel=(tier:number)=>(slotKey(tier).startsWith("pact:")?"Pact ":"Level ")+((tier-1)%9+1);
 const spellPanel=<section className="play-controls">
   <h2>Spells</h2>
   {counts.some(Boolean)&&<div className="play-slots">{counts.map((count,i)=>{
     if(!count)return null;
     const key=slotKey(i+1),left=remaining(key,count);
     return <div key={key}><small>{slotLabel(i+1)}</small><strong>{left} / {count}</strong>
       <button aria-label={"Spend "+slotLabel(i+1).toLowerCase()+" slot"} disabled={!left} onClick={()=>apply(spend(p,key),"Spent "+slotLabel(i+1)+" slot")}>−</button>
       <button aria-label={"Restore "+slotLabel(i+1).toLowerCase()+" slot"} disabled={left===count} onClick={()=>apply(spend(p,key,-1),"Restored "+slotLabel(i+1)+" slot")}>+</button>
     </div>
   })}</div>}
   {!spells.all.length&&<p>No spells selected. Choose spells in the character builder.</p>}
   {spells.all.map(s=>{
     const tier=s.row?rank(s.row):undefined;
     const unprepared=s.sources.every(source=>source.endsWith(" · Spellbook"));
     const mastery=s.sources.some(source=>source.includes("Spell Mastery"));
     const free=s.sources.some(source=>/Magic Initiate|Species|Feat ·|Epic boon|Signature Spells|Mystic Arcanum/i.test(source))||
       spells.groups.some(g=>g.name.startsWith("Background")&&g.notes.some(n=>/magic initiate|strixhaven initiate/i.test(n))&&s.sources.some(source=>source.startsWith(g.name)))||
       spells.groups.some(g=>g.name.startsWith("Background")&&g.grants.some(a=>a.name===s.name));
     const key=(s.sources.some(source=>source.includes("Signature Spells"))?"spell:Signature Spells:":"spell:")+s.name;
     const slots=counts.flatMap((count,i)=>count&&i%9+1>=(tier??10)?[i+1]:[]);
     const chosen=slots.includes(rankChoice[key])?rankChoice[key]:slots.find(t=>remaining(slotKey(t),counts[t-1]))??slots[0];
     const effect:Effect={name:s.name,level:tier??1,edition:s.row?.edition??ctx.base.row.edition,
       duration:s.row?.duration??"",concentration:!!s.row?.concentration};
     const tracked=!!effectText(effect);
     const armored=s.name==="Mage Armor"&&!!ac.armor;
     const self=!armored&&(targets[key]??tracked);
     const timed=tracked||effect.concentration||!!effect.duration&&!/instantaneous/i.test(effect.duration);
     function cast(state:Play,line:string,level=effect.level){
       const next=timed?castEffect(state,{...effect,level},self,()=>roll(4)):state;
       void apply(next,line+(self?" · Self":"")+(next.temp>p.temp?" · "+next.temp+" temporary HP":""));
     }
     const cantrip=tier===0;
     const noCost=tier===undefined||free;
     const cap=p.limits[key]??1;
     const left=remaining(key,cap);
     return <article className="play-row" key={key}>
       <div><small>{tier===undefined?"Granted":cantrip?"Cantrip":"Level "+tier}</small>
       <details onToggle={e=>{
         const isOpen=e.currentTarget.open;
         expand(names=>isOpen?[...names,s.name]:names.filter(n=>n!==s.name));
       }}><summary>{s.name}</summary>{s.row&&expanded.includes(s.name)&&<SpellText id={s.row.id}/>}</details>
       <small>{s.sources.join(" · ")}</small>
       {!unprepared&&timed&&<label className="spell-target"><input type="checkbox" checked={self} disabled={armored}
          onChange={ev=>target({...targets,[key]:ev.target.checked})}/>
          {armored?"Other target only · Remove armor to use on yourself":"Apply to me"}</label>}
       {effect.concentration&&p.effects?.some(e=>e.concentration&&e.name!==s.name)&&<small>Ends concentration on {p.effects.find(e=>e.concentration)?.name}</small>}
       </div>
       {unprepared?<small>Not prepared</small>:cantrip||mastery?<button onClick={()=>cast(p,"Cast "+s.name)}>Cast</button>:<>
       {slots.length>0&&<>
        <select aria-label={s.name+" slot"} value={chosen} onChange={e=>chooseRank({...rankChoice,[key]:+e.target.value})}>
        {slots.map(t=><option key={t} value={t}>{slotLabel(t)} · {remaining(slotKey(t),counts[t-1])} left</option>)}</select>
        <button disabled={!remaining(slotKey(chosen),counts[chosen-1])} onClick={()=>cast(spend(p,slotKey(chosen)),"Cast "+s.name+" · "+slotLabel(chosen),(chosen-1)%9+1)}>Cast</button>
       </>}
       {!slots.length&&!noCost&&<small>No suitable slot</small>}
       {noCost&&<button disabled={!left} onClick={()=>cast(spend(p,key),"Cast "+s.name+" without a slot")}>Free cast · {left}/{cap}</button>}
       </>}
     </article>
   })}
 </section>;
 const weapons=gear.filter(i=>!p.removed.includes(i.id)&&/weapon|swords?|bows?|daggers?|axes?|hammer|club|mace|flail|javelin|staff|spear|glaive|rapier|whip|trident|scimitar|halberd|maul|pike|sling/i.test(i.name+" "+i.source));
 const actions=<section className="play-controls">
   <div className="class-bar"><h2>Actions</h2><button onClick={()=>select("Spells")}>Cast a spell →</button></div>
   {Object.entries(standard).map(([kind,base])=><div key={kind}>
    <h3>{kind}</h3>
    {kind==="Actions"&&<div className="play-buttons">
     {weapons.map(w=><button key={w.id} onClick={()=>apply(p,"Attack · "+w.name)}>{w.name}</button>)}
     <button onClick={()=>apply(p,"Unarmed strike")}>Unarmed strike</button>
    </div>}
    <div className="play-buttons">{base.map(a=><button key={a} onClick={()=>apply(p,a)}>{a}</button>)}</div>
    {list.filter(t=>t.kind===kind&&(t.limit||t.name==="Action Surge"||kind!=="Free actions & triggers"||/no action|without an action|when you (hit|take|roll|make)|once per turn|once on each|once on your turn/i.test(t.body))).map(t=>
      <article key={t.key+t.name} className="play-row"><details><summary>{t.name}</summary><p>{t.body}</p></details>
        {counter(t.key,t.limit,t.name,t.short)}</article>)}
    {Object.keys(p.limits).filter(key=>key.startsWith("custom:"+kind+":")).map(key=>{
      const name=key.slice(kind.length+8);
      return <article key={key} className="play-row"><strong>{name}</strong>{counter(key,0,name)}
      <button onClick={()=>{
        const limits={...p.limits};delete limits[key];
        void apply({...p,limits},"Removed "+name)
      }}>Remove</button></article>
    })}
   </div>)}
   <form onSubmit={e=>{
     e.preventDefault();
     if(!extra.trim())return;
     const key="custom:"+category+":"+extra.trim();
     const limit=Number(new FormData(e.currentTarget).get("uses"));
     void apply({...p,limits:{...p.limits,[key]:limit}},"Added "+extra);setExtra("")
   }} className="play-buttons">
     <label>Action name<input value={extra} required maxLength={70} onChange={e=>setExtra(e.target.value)}/></label>
     <select aria-label="Action type" value={category} onChange={e=>setCategory(e.target.value)}>{Object.keys(standard).map(k=><option key={k}>{k}</option>)}</select>
     <label>Uses (0 = unlimited)<input name="uses" type="number" min={0} max={9999} defaultValue={0}/></label>
     <button>Add action</button>
   </form>
 </section>;
 const pools=hitDice(hp,p);
 const controls=<div className="camp-header"><div className="folio-vitals">
   <div><button onClick={()=>open("Level up")} aria-label="Level up" disabled={down||saving||level>=20}><small>Level</small><b>{level}</b></button></div>
   <div><button onClick={()=>open("Armor Class")} aria-label="Armor Class" disabled={down||saving}><small>Armor Class</small><b>{ac.value??"—"}</b>{ac.text.includes("(temporary)")&&<small className="spell-stat">✦ Spell</small>}</button></div>
   <div><button onClick={()=>open("Hit points")} aria-label="Hit points" disabled={down||saving||!max}><small>HP</small><b>{current}/{max||"—"}</b><small>{p.temp?"+"+p.temp+" temp":""}</small>
   {(p.tempSource||p.effects?.some(e=>e.name==="Aid"&&!e.other))&&<small className="spell-stat">✦ Spell</small>}</button></div>
 </div>
 <div className="camp-bar"><span>Hit Dice <b>{pools.map(d=>d.left+"/"+d.total+" d"+d.size).join(" · ")}</b></span>
 <button onClick={()=>open("Rest")} disabled={down||saving}><FlameKindling size={18}/> Rest</button></div>
 </div>;
 return <div className="class-step appearance review playing">
   <div className="folio-title"><h1>Character Sheet</h1>
   {!down&&<><nav aria-label="Sheet sections">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>select(t)}>{t}</button>)}</nav>{!saving&&action}</>}
   </div>
   {banner(controls)}
   {!!p.effects?.length&&<section className="active-magic" aria-label="Active spell effects">
     <h2><Sparkles size={17}/> Temporary spell effects</h2>
     {p.effects.map(e=>{
       const source=props.rows.find(r=>r.section==="Spells"&&r.edition===e.edition&&r.name===e.name);
       return <div key={e.name}>
         <div><strong>{e.name}</strong> <small>{e.name==="False Life"&&e.edition===2024?"Until spent or long rest":e.duration}{e.concentration?" · Concentration":""}</small>
           <p>{!e.other&&e.name==="Mage Armor"&&ac.armor?"Inactive while wearing armor":effectText(e)}{e.name===p.tempSource?" · "+p.temp+" HP left":""}</p>
           {source&&<details open={!effectText(e)}><summary>Spell details</summary><SpellText id={source.id}/></details>}
         </div>
         <button aria-label={"End "+e.name} disabled={down||saving} onClick={()=>apply(endEffects(p,a=>a===e),"Ended "+e.name)}>End effect</button>
       </div>
     })}
   </section>}
   <div className="play-status" role="status">{message|| (saving?"Saving…":down?"":p.log[0])}</div>
   <fieldset disabled={saving}>
   {down?deathPanel:<>
    {!max&&<p>Complete Constitution and hit points in Edit Character to enable health tracking.</p>}
    {tab==="Home"&&<><div className="play-buttons">
     {!!p.log.length&&<details><summary>Recent activity</summary>{p.log.map((line,i)=><p key={i}>{line}</p>)}</details>}</div>{abilities}</>}
    {tab==="Class"&&<div className="folio-pages">{classInfo}</div>}
    {tab==="Origin"&&<div className="folio-pages">{origins}</div>}
    {tab==="Equipment"&&<section><h2>Equipment</h2>{equipment()}</section>}
    {tab==="Spells"&&spellPanel}
    {tab==="Actions"&&actions}
   </>}
   </fieldset>
   {!down&&modal==="Rest"&&<Rest {...props} session={{...session,state:p}} list={list} close={close}/>}
   {!down&&modal&&modal!=="Rest"&&<Overlay title={modal} close={close}><fieldset disabled={saving} className="play-modal">
     {message&&<p role="alert">{message}</p>}
     {modal==="Hit points"?healthMenu:modal==="Armor Class"?<><p>{ac.text}</p>{equipment(true)}</>:<LevelUp {...props} session={{...session,state:p}} close={close}/>}
   </fieldset></Overlay>}
   {item&&!down&&<ItemEditor initial={item} close={close} save={value=>{
     const items=item.id?inv.items.map(i=>i.id===value.id?value:i):[...inv.items,value];
     void apply(p,"Saved "+value.name,{inventory:{...inv,items}},true);
   }}/>}
 </div>
}
