import {recover,variants,itemSpells,type Relic} from "./magicRules";
import {MagicDetail,MagicPicker} from "./MagicItems";
import {SheetActions} from "./SheetActions";
import {Bag,ItemInfo} from "./Bag";
import {pack,type Packed,type CatalogueItem} from "./bagRules";
import {GearPicker} from "./GearDirectory";
import {Link} from "react-router";
import {castEffect,effectText,endEffects,type Effect} from "./spellEffects";
import {HealingDialog,type HealingRequest} from "./HealingDialog";
import {healingRule,type Healing} from "./healing";
import {Sparkles,Plus} from "lucide-react";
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
import {SpellText} from "./SpellCard";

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
 const [healing,requestHeal]=useState<HealingRequest>();
 function promptHeal(name:string,rule:Healing,state:Play,resource="",line=name){
   requestHeal({...rule,name,confirm:(amount,target,dice,detail)=>{
     const gain=target?amount:Math.min(amount,p.damage);
     const used=resource?spend(state,resource,rule.points?gain:dice):state;
     const next=target?used:heal(used,max,gain);
     const log=[line,detail,target||"Self",gain?"+"+gain+" HP":""].filter(Boolean).join(" · ");
     void session.save({play:note(next,log)}).then(ok=>{if(ok)requestHeal(undefined)});
   }});
 }
 function spellHeal(name:string,tier:number,edition:number,state:Play,line:string,casting=spells.casting){
   if(!/^(Cure Wounds|Healing Word|Heal)$/.test(name))return false;
   const rule=healingRule(name,"",tier,result.pb,{CAST:mods[casting??""]},0,edition===2024);
   if(!rule)return false;
   promptHeal(name,rule,state,"",line);
   return true;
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
 const legacyGear=useResource<CatalogueItem[]>("/api/equipment?edition=2014");
 const modernGear=useResource<CatalogueItem[]>("/api/equipment?edition=2024");
 const gear=pack([...gearSources(ctx,inv).flatMap(g=>g.items.map(i=>({...i,edition:g.edition,source:g.label,custom:undefined}))),
   ...inv.items.map(i=>({...i,edition:i.edition,source:i.type||"Custom",custom:i}))],props.magic,legacyGear.data??[],modernGear.data??[],p.startingGold,p);
 const linked=props.magic;
 function ordinaryHealing(i:Packed){
   const name=(i.entry?.name??i.item).replace(/ \(common\)$/i,"").replace(/^\d+ /,"");
   const key="item:"+i.id;
   const cap=i.quantity;
   const left=remaining(key,cap);
   const rule=healingRule(name,i.entry?.notes.join(" ")??"",level,result.pb,mods,left,i.edition===2024);
   if(!rule)return null;
   return <div className="play-buttons"><button disabled={!left} onClick={()=>promptHeal(name,rule,spend(p,key))}>Heal</button>
     <span>{left} / {cap}</span>{refund(key,cap,name)}</div>
 }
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
 function refund(key:string,cap:number,name:string){
   const used=p.spent[key]||0;
   return <button aria-label={"Restore one use of "+name} disabled={!used} onClick={()=>apply(spend(p,key,Math.min(cap,used)-used-1),"Restored a use · "+name)}>+</button>
 }
 function magicControls(r:Relic){
   const {data:d,item}=r;
   const night=d.name==="Nightbringer";
   const evil=/\b(?:evil|le|ne|ce)\b/i.test(props.profile?.fields.alignment??"");
   const options=night&&evil?["Acid","Cold","Fire","Lightning","Poison"].map(v=>[v]):variants(d);
   const variant=item.variant??(options.length===1?options[0][0]:"");
   const variablePool=d.name==="Luck Blade"||d.name==="Powered Armor";
   const key="item:"+item.id;
   const dose=/Keoghtom.s Ointment/.test(d.name);
   const cap=dose?p.limits[key]??0:variablePool?p.limits[key]??d.charges:d.charges;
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
    {dose&&!cap&&<button onClick={()=>apply({...p,limits:{...p.limits,[key]:roll(4)+1}},"Rolled ointment doses")}>Roll doses · 1d4 + 1</button>}
    {night&&!evil&&<small>Midnight Shroud requires an evil alignment.</small>}
    {night&&evil&&item.active&&variant&&<small>Immune to {variant.toLowerCase()} damage, charmed and frightened · +60 ft. darkvision</small>}
    {d.name==="Skull Helm"&&r.active&&<small>Resistant to cold, poison and necrotic damage</small>}
    {cap>0&&(!night||evil)&&<>
     <button disabled={!left||!!options.length&&!variant||d.attune&&!r.active||d.type==="Armor"&&!r.active} onClick={()=>{
       let next=spend(p,key);
       const line="Used "+d.name;
       const text=d.body.join(" ");
       const row=d.body.find(Array.isArray)?.find(row=>row.includes(d.rarity));
       const formula=row?.[1]?.match(/^(\d+)(?:d(\d+)\s*\+\s*(\d+))?/);
       const rule=formula&&/^(Potion of Rejuvenation|Troll.s Blood Elixir)$/.test(d.name)
         ?{dice:formula[2]?+formula[1]:0,size:Number(formula[2]||0),bonus:Number(formula[3]||formula[1]),other:true}
         :healingRule(d.name,text,level,result.pb,mods,left,d.edition===2024);
       if(rule)return promptHeal(d.name,rule,next);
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
     }}>{night?"Midnight Shroud · DC 20 CON":d.name==="Hat of Wizardry"?"Attempt cantrip · DC 10 Arcana":d.type==="Potion"?"Drink":d.spells.length?"Spend charge":"Use effect"}</button>
     <span>{left} / {cap}</span>{refund(key,cap,d.name)}
     {left<cap&&!!recover(d,()=>1)&&<button onClick={()=>{
       const count=Math.min(cap-left,recover(d,roll));
       void apply(spend(p,key,-count),"Dawn · "+d.name+" +"+count+" charges");
     }}>Recharge at dawn</button>}
    </>}
   </div>
 }
 function magicSpells(r:Relic){
  const {item,data:d}=r;
  const pool=d.name==="Luck Blade"||d.name==="Powered Armor"?p.limits["item:"+item.id]??d.charges:d.charges;
  const locked=!r.active&&(d.attune||d.type==="Armor")||d.name==="Eye and Hand of Vecna"&&!item.variant;
  const drink=d.name==="Potion of Animal Friendship"&&!p.effects?.some(e=>e.name===d.name);
  return <section key={item.id}>
   <h3>{item.name} · {d.edition??2014} · {d.rarity} {item.variant} · {d.charges?remaining("item:"+item.id,pool)+" / "+pool+" charges":"Individual uses"}</h3>
   {drink&&<small>Drink the potion in Equipment first.</small>}
   {pool>0&&refund("item:"+item.id,pool,item.name)}
   {locked&&<small>Check equipment, variant and attunement first.</small>}
   {itemSpells(r).map(({name,key,cost,limit,level:grantLevel})=>{
    const row=props.rows.find(x=>x.section==="Spells"&&x.edition===(d.edition??2014)&&x.name.toLowerCase()===name.toLowerCase());
    const left=remaining(key,key==="item:"+item.id?pool:limit);
    const extra=d.name==="Staff of Healing"&&name==="Cure Wounds"?3:d.type==="Wand"&&["Lightning Bolt","Fireball","Magic Missile"].includes(name)?6:0;
    const effect:Effect={name,level:grantLevel??(row?rank(row)??1:1),edition:d.edition??2014,duration:row?.duration??"",concentration:!!row?.concentration};
    const timed=!!effectText(effect)||effect.concentration||!!effect.duration&&!/instantaneous/i.test(effect.duration);
    return <article className="play-row" key={name}>
     <div><strong>{name}</strong><small> · {d.name==="Crown Of Whirling Comets"?"DC 16 · ":""}{cost?d.charges?cost+" charge"+(cost===1?"":"s"):left+" / 1 use":"At will"}</small>
     {row&&<details><summary>Spell details</summary>{expanded.includes(row.id)?<SpellText row={row}/>:<button onClick={()=>expand([...expanded,row.id])}>Show rules</button>}</details>}</div>
     <form onSubmit={e=>{
       e.preventDefault();
       const form=new FormData(e.currentTarget);
       const plus=Number(form.get("extra")??0);
       if(locked||drink||cost+plus>left)return;
       const state=cost?spend(p,key,cost+plus):p;
       if(spellHeal(name,effect.level+plus,d.edition??2014,state,item.name+" · "+name))return;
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
     {cost>0&&key!=="item:"+item.id&&refund(key,limit,name)}
    </article>
   })}
  </section>
 }
 function equipment(armorOnly=false){
   function remove(i:Packed){
     if(i.quantity>1){
       void apply({...p,discarded:{...p.discarded,[i.id]:(p.discarded?.[i.id]??0)+1}},"Removed one · "+i.item);
       return;
     }
     const inventory={...inv,armor:inv.armor===i.id?undefined:inv.armor,shield:inv.shield===i.id?undefined:inv.shield};
     void apply({...p,removed:[...p.removed,i.id]},"Removed "+i.item,{inventory});
   }
   function take(i:Packed,part:Packed["contents"][number],count:number){
     if(!Number.isInteger(count)||count<1||count>part.quantity)return;
     const id="pack:"+part.key;
     const existing=inv.items.find(x=>x.id===id);
     const items=existing?inv.items.map(x=>x.id===id?{...x,quantity:(x.quantity??1)+count}:x):
       [...inv.items,{id,name:part.name,type:"Pack contents",quantity:count,edition:i.edition,image:"",description:""}];
     const next={...p,unpacked:{...p.unpacked,[part.key]:(p.unpacked?.[part.key]??0)+count}};
     if(i.contents.length===1&&count===part.quantity)
       next.discarded={...next.discarded,[i.id]:(p.discarded?.[i.id]??0)+1};
     if(p.removed.includes(id)){
       next.removed=p.removed.filter(k=>k!==id);
       next.discarded={...next.discarded,[id]:existing?.quantity??0};
     }
     void apply(next,"Unpacked "+count+" × "+part.name,{inventory:{...inv,items}});
   }
   function render(i:Packed){
     const relic=linked.find(r=>r.item.id===i.id);
     const piece=wearable(i.id,i.name,relic?.item.type??i.custom?.type);
     const custom=i.custom&&!i.custom.edition&&!i.custom.magicId&&!relic?i.custom:undefined;
     const worn=piece&&inv[piece.slot]===i.id;
     const removed=p.removed.includes(i.id);
     if(armorOnly&&(!piece||removed))return null;

     return <article className="play-row" key={i.id}>
       {i.custom?.image&&<img src={i.custom.image} alt=""/>}
       <ItemInfo item={i} note={armorOnly||removed?undefined:{
         value:inv.notes?.[i.id]??"",busy:saving,
         save:value=>{
           const notes={...inv.notes};
           if(value)notes[i.id]=value;
           else delete notes[i.id];
           return session.save({inventory:{...inv,notes}});
         }
       }}/>
       {removed?<button onClick={()=>apply({...p,removed:p.removed.filter(id=>id!==i.id)},"Restored "+i.name)}>Restore</button>:<>
        {piece&&<button aria-label={(worn?"Unequip ":"Equip ")+i.name} disabled={piece.slot==="armor"&&ctx.race?.row.name==="Tortle"} onClick={()=>apply(!worn&&piece.slot==="armor"?endEffects(p,e=>e.name==="Mage Armor"):p,(worn?"Unequipped ":"Equipped ")+i.name,{inventory:{...inv,[piece.slot]:worn?undefined:i.id}})}>{worn?"Unequip":"Equip"} · {piece.base} AC</button>}
        {!armorOnly&&<>
         {i.rollGold?<button onClick={()=>{
           const startingGold=10*(roll(4)+roll(4)+roll(4)+roll(4)+roll(4));
           void apply({...p,startingGold},"Starting gold · "+startingGold+" GP");
         }}>Roll starting gold</button>:relic?magicControls(relic):ordinaryHealing(i)}
         {relic&&!i.entry&&i.bases.length>0&&<select aria-label={"Base for "+i.name} value="" onChange={e=>updateRelic(relic,{type:e.target.value})}>
           <option value="" disabled>Choose base {relic.data.type.toLowerCase()}</option>
           {i.bases.map(b=><option key={b.id} value={b.name}>{b.name} · {b.stats.Damage||b.group}</option>)}
         </select>}
         {custom&&<button onClick={()=>editItem(custom)}>Edit</button>}
         {custom&&<button onClick={()=>{link(i.id);pick("magic")}}>Link magic item</button>}

        </>}
       </>}
     </article>
   }
   const armor=armorOnly?gear.map(render).filter(Boolean):[];
   return <div className="play-controls">
     <div className="play-buttons inventory-tools">{!armorOnly&&<button onClick={()=>pick("magic")}><Plus size={16}/>Magic Items</button>}
     {!armorOnly&&<button aria-label="Browse equipment" onClick={()=>pick(true)}><Plus size={16}/>Equipment</button>}
     {!armorOnly&&<button onClick={()=>editItem({id:"",name:"",type:"",image:"",description:""})}><Plus size={16}/>Create Custom Item</button>}</div>
     {(legacyGear.failed||modernGear.failed)&&<p role="alert">Some catalogue descriptions could not load.</p>}
     {armorOnly?(armor.length?armor:<p>No armor or shields in your inventory.</p>):
       <Bag remove={remove} take={take} changes={p.coinChanges} adjust={async(coin,delta)=>{
         if(saving)return false;
         const coinChanges={...p.coinChanges,[coin]:(p.coinChanges?.[coin]??0)+delta};
         return !!await session.save({play:note({...p,coinChanges},(delta>0?"+":"")+delta+" "+coin)});
       }} items={gear} render={render} removed={p.removed} equipped={id=>inv.armor===id||inv.shield===id}/>}
   </div>
 }
 function counter(key:string,limit:number,name:string,short=false,cost=1){
   const editable=key.startsWith("custom:");
   const cap=editable?p.limits[key]??limit:limit;
   const left=remaining(key,cap);
   const used=p.spent[key]||0;
   return <div className="play-buttons">
     <button disabled={!!cap&&left<cost} aria-label={"Use "+name} onClick={()=>{
       const next=cap?spend(p,key,cost):p;
       const line="Used "+name;
       const trait=list.find(t=>t.key===key&&t.name===name);
       const owner=classes(ctx).find(c=>c.base.row.name===trait?.origin||c.sub?.row.name===trait?.origin)??ctx;
       const rule=trait&&healingRule(name,trait.body,trait.source==="Species"?level:owner.training.level,result.pb,mods,left,owner.base.row.edition===2024);
       if(rule){
         const variable=rule.points||rule.maxDice;
         if(name==="Uncanny Metabolism")next.spent[key.replace("Uncanny Metabolism","Monk's Focus")]=0;
         return promptHeal(name,rule,variable?p:next,variable?key:"");
       }
       void apply(next,line)
     }}>Use</button>
     {!!cap&&<><span className="use-count" title={short?"Short rest":"Remaining"}>{left} / {cap}{cost>1&&<small> · costs {cost}</small>}</span>
       <button className="refund" aria-label={"Restore one use of "+name} disabled={!used}
         onClick={()=>apply(spend(p,key,Math.min(cap,used)-used-1),"Restored a use · "+name)}>+</button></>}
     {editable&&<details><summary>Edit limit</summary><form onSubmit={e=>{
       e.preventDefault();const count=Number(new FormData(e.currentTarget).get("limit"));
       void apply({...p,limits:{...p.limits,[key]:count}},"Updated limit · "+name)
     }}><label>Maximum (0 = unlimited)<input name="limit" type="number" min={0} max={9999} defaultValue={cap} required/></label>
     <button>Set limit</button>{short&&<small>Short rest</small>}</form></details>}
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
       if(spellHeal(s.name,level,effect.edition,state,line,spells.parts.find(part=>s.sources.some(source=>source.startsWith(part.name)))?.casting))return;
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
       }}><summary>{s.name}</summary>{s.row&&expanded.includes(s.name)&&<SpellText row={s.row}/>}</details>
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
 const actions=<SheetActions ctx={ctx} list={list} gear={gear} names={activeNames} p={p} counter={counter} apply={apply} select={select}/>;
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
           {source&&<details open={!effectText(e)}><summary>Spell details</summary><SpellText row={source}/></details>}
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
   {!down&&healing&&<HealingDialog request={healing} busy={saving} message={message} damage={/Preserve Life/.test(healing.name)?Math.max(0,Math.floor(max/2)-current):p.damage} close={()=>requestHeal(undefined)}/>}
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
