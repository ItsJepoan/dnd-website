import {useState,type ReactNode} from "react";
import {Footprints,Swords,Zap,Undo2,WandSparkles,Backpack,Plus} from "lucide-react";
import {attackNote} from "./magicRules";
import type {Packed} from "./bagRules";
import type {Trait,Play} from "./playRules";
import {classes} from "./multiclass";
import type {SpellContext} from "./spellRules";

const basic=[
 ["Movement & defense","Dash","Disengage","Dodge","Hide"],
 ["Support & awareness","Help","Ready","Search"],
 ["Objects","Use an Object"],
 ["Combat","Attack","Two-weapon fighting","Opportunity attack","Readied action"]
];
const guidance:Record<string,string>={
 Dash:"Gain extra movement equal to your current speed for this turn.",
 Disengage:"Your movement won’t provoke opportunity attacks for the rest of this turn.",
 Dodge:"Focus on defending yourself until your next turn. You need to see the attacker to hinder its attack.",
 Hide:"Find cover or concealment and make a Stealth check.",
 Help:"Assist an ally with a task or distract an enemy for an ally’s attack.",
 Ready:"Choose a trigger and an action or movement. Spend your reaction to respond when it happens.",
 Search:"Look for a clue, hidden creature or other detail in your surroundings.",
 "Use an Object":"Use an item that requires an action, or interact with a second object.",
 "Opportunity attack":"Use your reaction to strike a foe that provokes an attack by leaving your reach.",
 "Readied action":"Spend your reaction when the trigger you chose occurs.",
 "Two-weapon fighting":"After attacking with a Light weapon, check whether you can strike with a different Light weapon."
};
const timing=["Actions","Bonus actions","Reactions","Free actions & triggers"];
const label=["Action","Bonus action","Reaction","Free / trigger"];
const triggers=/no action|without (?:using )?an action|when(?:ever)? (?:you (?!gain|finish|reach|learn|choose|take this|select)|a creature|an enemy)|once per turn|once on each|once on your turn|as part of (?:an|the) attack/i;
const offensive=/\b(?:breath weapon|unarmed strike|natural weapons?|claws?|bite|talons?|horns|tusks|sneak attack|flurry of blows|arcane shot|divine smite|psychic blades|martial arts|reckless attack|fanged bite|hammering horns|hooves|goring rush|tentacles|tail strike)\b/i;
const extraAttack=/^(?:extra attack|two extra attacks|three extra attacks)\b/i;
type Props={ctx:SpellContext;list:Trait[];gear:Packed[];names:Set<string>;p:Play;
 apply:(p:Play,line:string)=>Promise<void>;counter:(key:string,limit:number,name:string,short?:boolean,cost?:number)=>ReactNode;
 select:(tab:string)=>void};
export function SheetActions({ctx,list,gear,names,p,apply,counter,select}:Props){
 const [basicAction,explain]=useState("");
 const [duplicate,warn]=useState(false);
 const [adding,setAdding]=useState(false);
 const fighter=Math.max(0,...classes(ctx).filter(c=>c.base.row.name==="Fighter").map(c=>c.training.level));
 const attacks=fighter>=20?4:fighter>=11?3:fighter>=5||list.some(t=>extraAttack.test(t.name))?2:1;
 const pact=classes(ctx).flatMap(c=>Object.values(c.training.picks));
 const pactHits=pact.includes("Devouring Blade")?3:pact.includes("Thirsting Blade")?2:0;
 const carried=gear.filter(w=>!p.removed.includes(w.id)&&w.item);
 const weapons=carried.filter(w=>["Weapons","Firearms"].includes(w.category)&&!w.entry?.group.includes("Ammunition"));
 const features=list.filter(t=>!/^(Arcane Shot( Options)?|Combat Superiority|Battle Master Maneuvers|Maneuver Options|Metamagic|Eldritch Invocations|Four Elements Disciplines)$/i.test(t.name)&&!extraAttack.test(t.name)&&!/^Core .* Traits$|^(?:Spellcasting|Equipment|Starting Equipment|Fighting Style|Weapon Mastery|Ability Score Improvement|Epic Boon|Mastery choices|Invocation choices)$/i.test(t.name));
 const natural=features.filter(t=>t.source==="Species"&&(/^(?:Longtooth|Hooves|.*Claws|Talons|Horns|Ram|Bite|Vampiric Bite|Antlers|Iron Fists|Sharp Tusks|Jaws of Death|Powerful Jaw|Natural Weapon(?:ry|s)?)$/i.test(t.name)||
   /unarmed strikes?/i.test(t.body)&&/\d+d\d+/i.test(t.body)&&!/Root Magic|Bear Hug|Trunk/i.test(t.name)));
 const strikes=features.filter(t=>!natural.includes(t)&&(t.choice==="Arcane Shot Options"||offensive.test(t.name)||/make (?:a|an|one|two) (?:melee|ranged|unarmed|weapon|attack)|as an unarmed strike|natural weapons?/i.test(t.body)));
 const show=(t:Trait)=><article key={t.key+t.name} className="play-row">
   <details className="action-description"><summary>{t.name}</summary><p>{t.body}</p></details>
   <small>{t.origin} · {t.choice==="Metamagic"?"Metamagic":t.choice==="Arcane Shot Options"?"Arcane Shot":t.kind===timing[3]?(triggers.test(t.body)&&t.name!=="Action Surge"?"Trigger":"Free action"):label[timing.indexOf(t.kind)]}</small>
   {counter(t.key,t.limit,t.name,t.short,t.cost)}
 </article>;
 const custom=Object.keys(p.limits).filter(k=>k.startsWith("custom:"));
 return <section className="play-controls turn">
  <h2>How a turn works</h2>
  <div className="turn-steps">
   <div><Footprints/>Movement<small>Split your speed before, between or after attacks.</small></div>
   <div><Swords/>Action<small>Choose one, such as Attack or Dash.</small></div>
   <div><Zap/>Bonus action<small>At most one, if a feature allows it.</small></div>
   <div><Undo2/>Reaction<small>Respond to a trigger, even off turn. Refreshes at the start of your turn.</small></div>
  </div>
  <p>Move and act in any order allowed by your abilities. You can usually interact with one object for free.</p>
  <section className="action-group"><h2>Basic actions</h2>
   {basic.map(([group,...actions])=><div className="basic-line" key={group}><strong>{group}</strong><div className="play-buttons">
    {actions.map(a=><button key={a} onClick={()=>a==="Attack"?document.getElementById("sheet-attacks")?.scrollIntoView({block:"start"}):explain(basicAction===a?"":a)}>
     {a}{a==="Two-weapon fighting"?" · Bonus":/Opportunity|Readied/.test(a)?" · Reaction":""}
    </button>)}
   </div></div>)}
   {basicAction&&<div className="play-row"><div><strong>{basicAction}</strong><p>{guidance[basicAction]}</p></div>
     <button onClick={()=>{void apply(p,basicAction);explain("")}}>Use {basicAction}</button></div>}
  </section>
  <section className="action-group" id="sheet-attacks"><h2>Attacks</h2>
    <p><strong>{attacks} {attacks===1?"attack":"attacks"} per Attack action</strong>{attacks>1?" · Extra Attack":""}</p>
    {pactHits>attacks&&<p>{pactHits} attacks with your pact weapon.</p>}
    <div className="attack-grid play-buttons">{[
      ...weapons.map(w=>({
        id:w.id,name:attackNote(w.relic,w.item+(w.relic&&w.entry?" · "+w.entry.name:""),names),
        damage:w.entry?.stats.Damage,
        detail:[w.entry?.group,w.entry?.stats.Properties,w.entry?.stats.Mastery,...w.entry?.notes??[],
          w.relic?w.relic.data.body.filter(b=>typeof b==="string").join("\n"):w.custom?.description].filter(Boolean).join(" · ")||w.item
      })),
      ...natural.map(t=>({id:t.key,name:t.name,damage:t.body.match(/\d+d\d+(?:\s*\+\s*(?:your )?(?:Strength|Constitution|Dexterity) modifier)?(?:\s+(?:bludgeoning|piercing|slashing))?/i)?.[0],detail:t.body})),
      ...natural.length?[]:[{id:"unarmed",name:"Unarmed strike",damage:"",detail:"Strike with a punch, kick or headbutt. A normal hit deals 1 + your Strength modifier in bludgeoning damage unless a feature changes it."}],
      {id:"improvised",name:"Improvised weapon",damage:"",detail:"Attack with an object at hand. Your DM can use a similar weapon’s stats or assign a damage type and 1d4 damage."}
    ].map(a=>{
      const t=natural.find(n=>n.key===a.id);
      return <div key={a.id}><details><summary><span>{a.name}<small>{a.damage}</small></span></summary>
        <p>{a.detail}</p><button onClick={()=>apply(p,"Attack · "+a.name)}>Attack</button>
        {t&&!!t.limit&&<><small>{t.name==="Vampiric Bite"?"Empower bite":t.name}</small>{counter(t.key,t.limit,t.name,t.short)}</>}
      </details></div>
    })}</div>
    {!!strikes.length&&<><h3>Special attacks & modifiers</h3>{strikes.map(show)}</>}
  </section>
  <div className="turn-links">
    <section className="action-group"><h2>Casting a spell</h2><button onClick={()=>select("Spells")}><WandSparkles size={16}/> Go to spells →</button></section>
    <section className="action-group"><h2>Items</h2><button onClick={()=>select("Equipment")}><Backpack size={16}/> View equipment →</button></section>
  </div>
  {["Class","Species","Background","Feat"].map(source=>{
    const rows=features.filter(t=>t.source===source&&!natural.includes(t)&&!strikes.includes(t)&&(t.choice||t.limit||t.kind!==timing[3]||t.name==="Action Surge"||triggers.test(t.body)));
    if(!rows.length&&source==="Feat")return null;
    return <section key={source} className="action-group"><h2>{source} actions</h2>
      {rows.length?rows.map(show):<small>No actions listed for this character.</small>}</section>
  })}
  <section className="action-group">
   <div className="class-bar"><h2>Custom actions</h2><button aria-expanded={adding} onClick={()=>setAdding(!adding)}>{adding?"Cancel":<><Plus size={16}/> Add action</>}</button></div>
   {adding&&<form className="custom-action" onSubmit={e=>{
    e.preventDefault();
    const fd=new FormData(e.currentTarget),name=String(fd.get("name")).trim();
    const key="custom:"+fd.get("kind")+":"+name;
    if(!name||custom.includes(key)){warn(true);return}
    warn(false);
    void apply({...p,limits:{...p.limits,[key]:Number(fd.get("uses"))}},"Added "+name);
    setAdding(false);
   }}>
    <label>Name<input name="name" required maxLength={70} pattern=".*\S.*" placeholder="Action name"/></label>
    <label>Timing<select name="kind">{timing.map((v,i)=><option key={v} value={v}>{label[i]}</option>)}</select></label>
    <label>Uses · 0 unlimited<input name="uses" type="number" min={0} max={9999} defaultValue={0} required/></label>
    <button>Save action</button>
    {duplicate&&<small role="alert">Use a unique name for this timing.</small>}
   </form>}
   {custom.map(key=>{
    const [,kind,...rest]=key.split(":"),name=rest.join(":");
    return <article key={key} className="play-row"><strong>{name}</strong><small>{label[timing.indexOf(kind)]}</small>{counter(key,0,name)}
    <button onClick={()=>{
      const limits={...p.limits},spent={...p.spent};delete limits[key];delete spent[key];
      void apply({...p,limits,spent},"Removed "+name);
    }}>Remove</button></article>
   })}
  </section>
 </section>
}
