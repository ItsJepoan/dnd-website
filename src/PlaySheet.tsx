import {recover,variants,attackNote,itemSpells,type Relic} from "./magicRules";
import {MagicDetail,MagicPicker} from "./MagicItems";
import {GearPicker} from "./GearDirectory";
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
export type SheetProps=Pick<ReviewProps,"profile"|"ctx"|"rows"|"rules"|"inventory"|"action"|"health"|"scores"|"book">&{
 magic:Relic[];session:Session;mods:Record<string,number|undefined>;ac:ReturnType<typeof defense>;hp:ReturnType<typeof healthPlan>;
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
 const [picking,pick]=useState<false|true|"magic">(false);
 const [linkId,link]=useState("");
 const Picker=picking==="magic"?MagicPicker:GearPicker;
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
 const linked=props.magic;
 const spellItems=linked.filter(r=>itemSpells(r).length);
 function updateRelic(r:Relic,patch:Partial<CustomItem>){
   if(!inv.items.some(i=>i.id===r.item.id)){
     const kitMagic={...inv.kitMagic,[r.item.id]:{...inv.kitMagic?.[r.item.id],...patch}};
     void apply(p,"Updated "+r.item.name,{inventory:{...inv,kitMagic}});
     return;
   }
   const items=inv.items.map(i=>i.id===r.item.id?{...i,magicId:r.data.id,edition:r.data.edition??2014,...patch}:i);
   void apply(p,"Updated "+r.item.name,{inventory:{...inv,items}});
 }
 function magicControls(r:Relic){
   const {data:d,item}=r;
   const night=d.name==="Nightbringer";
   const evil=/\b(?:evil|le|ne|ce)\b/i.test(props.profile?.fields.alignment??"");
   const options=night&&evil?["Acid","Cold","Fire","Lightning","Poison"].map(v=>[v]):variants(d);
   const variant=item.variant??(options.length===1?options[0][0]:"");
   const variablePool=d.name==="Luck Blade"||d.name==="Powered Armor";
   const key="item:"+item.id;
   const cap=variablePool?p.limits[key]??d.charges:d.charges;
   const left=remaining(key,cap);
   const capacity=Math.max(3, ...classes(ctx).map(c=>c.base.row.name==="Artificer"?c.training.level>=18?6:c.training.level>=14?5:c.training.level>=10?4:3:3));
   const full=d.attune&&!item.active&&linked.filter(x=>x.data.attune&&x.item.active).length>=capacity;
   return <div className="magic-controls">
    <details><summary>{d.edition??2014} · {d.rarity} · {d.type} · Rules</summary><MagicDetail data={d}/></details>
    {options.length>0&&<select aria-label={d.name+" variant"} value={variant} onChange={e=>updateRelic(r,{variant:e.target.value})}>
      <option value="">Choose variant</option>{options.map(([v])=><option key={v}>{v}</option>)}
    </select>}
    {(d.attune||d.type!=="Armor"&&!["Scroll","Potion"].includes(d.type))&&<button disabled={full} onClick={()=>updateRelic(r,{active:!item.active})}>
      {d.attune?item.active?"End attunement":full?"Attunement full":"Attune":item.active?"Deactivate":"Activate"}
    </button>}
    {variablePool&&<label>Starting charges<select value={p.limits[key]??d.charges} onChange={e=>apply({...p,limits:{...p.limits,[key]:Number(e.target.value)}},"Set starting charges · "+d.name)}>
     {Array.from({length:d.name==="Luck Blade"?4:21},(_,i)=><option key={i}>{i}</option>)}
    </select></label>}
    {d.charges===0&&!variablePool&&d.spells.length===0&&<details><summary>Track other uses</summary>{counter(key,0,item.name)}</details>}
    {night&&!evil&&<small>Midnight Shroud requires an evil alignment.</small>}
    {night&&evil&&item.active&&variant&&<small>Immune to {variant.toLowerCase()} damage, charmed and frightened · +60 ft. darkvision</small>}
    {d.name==="Skull Helm"&&r.active&&<small>Resistant to cold, poison and necrotic damage</small>}
    {cap>0&&(!night||evil)&&<>
     <button disabled={!left||!!options.length&&!variant||d.attune&&!r.active||d.type==="Armor"&&!r.active} onClick={()=>{
       let next=spend(p,key);
       let line="Used "+d.name;
       if((/^Potion of (Greater |Superior |Supreme )?Healing$/.test(d.name)||d.name==="Amulet of the Drunkard")&&max){
        const dice=d.rarity==="Common"?2:d.rarity==="Uncommon"?4:d.rarity==="Rare"?8:10;
        const gain=Array.from({length:dice},()=>roll(4)).reduce((a,b)=>a+b,dice===10?20:dice);
        next=heal(next,max,gain);line+=" · +"+Math.min(gain,p.damage)+" HP";
       }
       if(d.name.startsWith("Rod of the Pact Keeper")){
        const pact=Object.keys(p.spent).find(k=>k.startsWith("pact:")&&p.spent[k]>0);
        if(pact)next=spend(next,pact,-1);
       }
       if(d.name==="Potion of Giant Strength"||d.name==="Potion of Heroism"||d.name==="Potion of Animal Friendship"){
        const name=d.name+(d.name==="Potion of Giant Strength"?" · "+variant.slice(-2):"");
        next=castEffect(next,{edition:d.edition??2014,name,duration:"1 hour",concentration:false,level:0},true,()=>roll(4));
        if(d.name==="Potion of Heroism"&&next.temp<10)next={...next,temp:10,tempSource:name};
       }
       void apply(next,line);
     }}>{night?"Midnight Shroud · DC 20 CON":d.name==="Hat of Wizardry"?"Attempt cantrip · DC 10 Arcana":"Use"} · {left} / {cap}</button>
     {left<d.charges&&!!recover(d,()=>1)&&<button onClick={()=>{
       const count=Math.min(d.charges-left,recover(d,roll));
       void apply(spend(p,key,-count),"Dawn · "+d.name+" +"+count+" charges");
     }}>Recharge at dawn</button>}
     {left<cap&&<button onClick={()=>apply(spend(p,key,-1),"Restored a use · "+d.name)}>+1 use</button>}
    </>}
    <details><summary>Variable or stored spells</summary>
     <form onSubmit={e=>{
       e.preventDefault();
       const name=String(new FormData(e.currentTarget).get("spell")??"").trim();
       if(name&&!itemSpells(r).some(s=>s.name.toLowerCase()===name.toLowerCase()))updateRelic(r,{grants:[...item.grants??[],name]});
       e.currentTarget.reset();
     }}><input name="spell" required maxLength={100} placeholder="Spell name"/><button>Add spell</button></form>
     {item.grants?.map(name=><button key={name} onClick={()=>updateRelic(r,{grants:item.grants?.filter(x=>x!==name)})}>Remove {name}</button>)}
    </details>
   </div>
 }
 function magicSpells(r:Relic){
  const {item,data:d}=r;
  const pool=d.name==="Luck Blade"?p.limits["item:"+item.id]??d.charges:d.charges;
  const locked=!r.active&&(d.attune||d.type==="Armor")||d.name==="Eye and Hand of Vecna"&&!item.variant;
  const drink=d.name==="Potion of Animal Friendship"&&!p.effects?.some(e=>e.name===d.name);
  return <section key={item.id}>
   <h3>{item.name} · {d.edition??2014} · {d.rarity} {item.variant} · {d.charges?remaining("item:"+item.id,pool)+" / "+pool+" charges":"Individual uses"}</h3>
   {drink&&<small>Drink the potion in Equipment first.</small>}
   {locked&&<small>Check equipment, variant and attunement first.</small>}
   {itemSpells(r).map(({name,key,cost,limit,level:grantLevel})=>{
    const row=props.rows.find(x=>x.section==="Spells"&&x.edition===(d.edition??2014)&&x.name.toLowerCase()===name.toLowerCase());
    const left=remaining(key,d.name==="Luck Blade"?pool:limit);
    const extra=d.name==="Staff of Healing"&&name==="Cure Wounds"?3:d.type==="Wand"&&["Lightning Bolt","Fireball","Magic Missile"].includes(name)?6:0;
    const effect:Effect={name,level:grantLevel??(row?rank(row)??1:1),edition:d.edition??2014,duration:row?.duration??"",concentration:!!row?.concentration};
    const timed=!!effectText(effect)||effect.concentration||!!effect.duration&&!/instantaneous/i.test(effect.duration);
    return <article className="play-row" key={name}>
     <div><strong>{name}</strong><small> · {d.name==="Crown Of Whirling Comets"?"DC 16 · ":""}{cost?d.charges?cost+" charge"+(cost===1?"":"s"):left+" / 1 use":"At will"}</small>
     {row&&<details><summary>Spell details</summary>{expanded.includes(row.id)?<SpellText id={row.id}/>:<button onClick={()=>expand([...expanded,row.id])}>Show rules</button>}</details>}</div>
     <form onSubmit={e=>{
       e.preventDefault();
       const form=new FormData(e.currentTarget);
       const plus=Number(form.get("extra")??0);
       if(locked||drink||cost+plus>left)return;
       const state=cost?spend(p,key,cost+plus):p;
       if(d.name==="Potion of Speed"||d.name==="Potion of Invisibility"){
         effect.duration=d.name==="Potion of Speed"?"1 minute":"1 hour";
         effect.concentration=false;
       }
       if(["Potion of Growth","Potion of Diminution","Potion of Gaseous Form","Balloon Pack","Oil of Slipperiness","Oil of Etherealness"].includes(d.name)){
         effect.concentration=false;
         effect.duration=d.name==="Balloon Pack"?name==="Levitate"?"10 minutes":"1 minute":d.name==="Oil of Slipperiness"?"8 hours":name==="Enlarge/Reduce"?roll(4)+" hours":"1 hour";
       }
       const next=timed||!!effect.duration&&!/instantaneous/i.test(effect.duration)?castEffect(state,{...effect,level:effect.level+plus},form.has("self"),()=>roll(4)):state;
       void apply(next,"Cast "+name+" · "+item.name);
     }}>
      {!!extra&&<select aria-label="Extra charges" name="extra">{Array.from({length:Math.max(1,Math.min(extra,left-cost)+1)},(_,i)=><option value={i} key={i}>+{i} charges</option>)}</select>}
      {timed&&<label><input type="checkbox" name="self" disabled={name==="Mage Armor"&&!!ac.armor} defaultChecked={name!=="Mage Armor"||!ac.armor}/>On self</label>}
      <button disabled={locked||drink||left<cost}>Cast {name}</button>
     </form>
     {!d.charges&&cost>0&&!left&&<button onClick={()=>apply(spend(p,key,-1),"Restored "+name)}>Restore use</button>}
    </article>
   })}
  </section>
 }
 function equipment(armorOnly=false){
   const cards=gear.map(i=>{
     const relic=linked.find(r=>r.item.id===i.id);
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
         {relic?magicControls(relic):counter(key,limit,i.name)}
         {i.custom&&<button onClick={()=>editItem(i.custom)}>Edit</button>}
         {i.custom&&!i.custom.magicId&&<button onClick={()=>{link(i.id);pick("magic")}}>Link magic item</button>}
         <button onClick={()=>apply({...p,removed:[...p.removed,i.id]},"Removed "+i.name,{inventory:cleared})}>Remove</button>
        </>}
       </>}
     </article>
   });
   return <div className="play-controls">
     {!armorOnly&&<button onClick={()=>pick("magic")}>Magic Items</button>}
     {!armorOnly&&<button aria-label="Browse equipment" onClick={()=>pick(true)}>Equipment</button>}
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
   {!!spellItems.length&&<><h2>Magic item spells</h2>{spellItems.map(magicSpells)}</>}
   {!spellItems.length&&!spells.all.length&&<p>No spells selected. Choose spells in the character builder.</p>}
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
 const activeNames=new Set(linked.filter(r=>r.active).map(r=>r.data.name));
 const weapons=gear.filter(i=>!p.removed.includes(i.id)&&/weapon|swords?|bows?|daggers?|axes?|hammer|club|mace|flail|javelin|staff|spear|glaive|rapier|whip|trident|scimitar|halberd|maul|pike|sling/i.test(i.name+" "+i.source));
 const actions=<section className="play-controls">
   <div className="class-bar"><h2>Actions</h2><button onClick={()=>select("Spells")}>Cast a spell →</button></div>
   {Object.entries(standard).map(([kind,base])=><div key={kind}>
    <h3>{kind}</h3>
    {kind==="Actions"&&<div className="play-buttons">
     {weapons.map(w=>{
       const name=attackNote(linked.find(r=>r.item.id===w.id),w.name,activeNames);
       return <button key={w.id} onClick={()=>apply(p,"Attack · "+name)}>{name}</button>
     })}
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
   {picking&&!down&&<Picker link={!!linkId} edition={inv.items.find(i=>i.id===linkId)?.edition??ctx.base.row.edition} close={()=>{pick(false);link("")}} pick={value=>{
     pick(false);
     if(linkId){
       const items=inv.items.map(i=>i.id===linkId?{...i,...value,id:i.id,image:i.image,description:i.description||value.description}:i);
       link("");
       void apply(p,"Linked "+value.name,{inventory:{...inv,items}});
       return;
     }
     void apply(p,"Added "+value.name,{inventory:{...inv,items:[...inv.items,{...value,id:crypto.randomUUID()}]}});
   }}/>}
   {item&&!down&&<ItemEditor initial={item} close={close} save={value=>{
     const items=item.id?inv.items.map(i=>i.id===value.id?value:i):[...inv.items,value];
     void apply(p,"Saved "+value.name,{inventory:{...inv,items}},true);
   }}/>}
 </div>
}
