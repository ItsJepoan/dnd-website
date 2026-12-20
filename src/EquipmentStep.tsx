import {useGearNames} from "./useGearNames";
import {Quantity} from "./Quantity";
import {validQuantity} from "./bagRules";
import {MagicPicker} from "./MagicItems";
import {GearPicker} from "./GearDirectory";
import {raceParent} from "./raceRules";
import {wearable} from "./characterStats";
import {useState} from "react";
import {Backpack,Package,Plus,Pencil,Trash2} from "lucide-react";
import type {Row,Article} from "./Compendium";
import type {Origin} from "./originRules";
import {useResource} from "./useResource";
import {Overlay} from "./CreatorDialog";
import {readImage} from "./readImage";
import {OriginChoices} from "./OriginDisplay";
import {backgroundEquipment,classEquipment,kit,type CustomItem,type Inventory} from "./equipment";
import "./equipment.css";

export function ItemEditor({initial,close,save}:{initial:CustomItem;close:()=>void;save:(item:CustomItem)=>void}){
  const [item,set]=useState(initial);
  const [amount,change]=useState("1");
  const [busy,loading]=useState(false);
  const [error,warn]=useState("");
  async function upload(file:File){
    loading(true);warn("");
    try{
      const image=await readImage(file,320);
      set(old=>({...old,image}));
    }catch{warn("Choose a valid PNG, JPEG or WebP up to 10 MB.")}
    finally{loading(false)}
  }
  return <Overlay title={initial.id?"Edit item":"Create Custom Item"} close={close} action={
    <button className="action" form="custom-item" disabled={busy||!item.name.trim()||!validQuantity(amount)}>{initial.id?"Save changes":"Add item"}</button>}>
    <form className="item-editor" id="custom-item" onSubmit={e=>{
      e.preventDefault();
      if(!busy&&item.name.trim())save({...item,...initial.id?{}:{quantity:Number(amount)},id:item.id||crypto.randomUUID(),name:item.name.trim(),type:item.type.trim()});
    }}>
      <label>Name<input required autoFocus value={item.name} onChange={e=>set({...item,name:e.target.value})}/></label>
      {!initial.id&&<Quantity value={amount} change={change}/>}
      <label>Type<input list="item-types" placeholder="e.g. Trinket" value={item.type} onChange={e=>set({...item,type:e.target.value})}/></label>
      <datalist id="item-types">{["Shield","Leather Armor","Studded Leather","Chain Shirt","Scale Mail","Breastplate","Half Plate","Chain Mail","Plate"].map(t=><option key={t}>{t}</option>)}</datalist>
      <small>For custom armor, use a standard armor type or Shield to equip it.</small>
      <label>Image<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{
        const file=e.target.files?.[0];if(file)upload(file);e.target.value="";
      }}/></label>
      {error&&<p role="alert">{error}</p>}
      {item.image&&<div className="flex items-center gap-4"><img width={80} src={item.image} alt="Item preview"/>
        <button type="button" onClick={()=>set({...item,image:""})}>Remove image</button></div>}
      <label>Description<textarea rows={4} value={item.description} onChange={e=>set({...item,description:e.target.value})}/></label>
    </form>
  </Overlay>
}

type WearProps={inventory:Inventory;save:(v:Inventory)=>void;restricted:boolean};
function Equip({id,name,type,inventory,save,restricted}:WearProps&{id:string;name:string;type?:string}){
  const piece=wearable(id,name,type);
  if(!piece)return null;
  const active=inventory[piece.slot]===id;
  if(restricted&&piece.slot==="armor"&&!active)return <small>Shell only</small>;
  return <button className="equip-toggle" aria-pressed={active} aria-label={(active?"Unequip ":"Equip ")+name}
    onClick={()=>save({...inventory,[piece.slot]:active?undefined:id})}>{active?"Unequip":"Equip"} · {piece.slot==="shield"?"+2":piece.base} AC</button>
}
function GearList({items,source,...props}:WearProps&{items:string[];source?:string}){
  const label=useGearNames(Number(source?.slice(0,4)));
  return <ul className="gear-list">{items.map((item,i)=><li key={i}><Package size={17}/><div>{label(item)}<Equip {...props} id={source+":"+i+":"+item} name={item}/></div></li>)}</ul>
}
function useEntry(id?:string){
  return useResource<Article>(id?"/api/reference/"+encodeURIComponent(id):"");
}
type Props={row:Row;rows:Row[];origin?:Origin;background?:Origin;training:Record<string,string>;inventory?:Inventory;
  save:(v:Inventory)=>void;go:(step:"abilities"|"origin"|"background"|"traits"|"subclass")=>void;advanced:boolean};
export default function EquipmentStep({row,rows,origin,background,training,inventory={items:[],picks:{}},save,go,advanced}:Props){
  const [picking,pick]=useState<false|true|"magic">(false);
 const Picker=picking==="magic"?MagicPicker:GearPicker;
  const [editing,edit]=useState<CustomItem>();
  const [removed,remember]=useState<CustomItem>();
  const cls=useEntry(row.id),bg=useEntry(background?.id),species=useEntry(origin?.id);
  const bgRow=rows.find(r=>r.id===background?.id);
  const picks=inventory.classId===row.id?inventory.picks:{};
  const {choices,items}=classEquipment(kit(cls.data),picks,training,row.edition);
  const remaining=choices.filter(c=>!c.options.includes(picks[c.key])).length;
  const bgItems=background&&bgRow?backgroundEquipment(bgRow,kit(bg.data),background.picks):[];
  const parent=useEntry(raceParent(rows.find(r=>r.id===origin?.id),rows)?.id);
  const speciesItems=[kit(parent.data),kit(species.data)].filter(Boolean);
  const wear={inventory,save,restricted:rows.find(r=>r.id===origin?.id)?.name==="Tortle"};
  const previous=advanced?"subclass":"traits";
  return <div className="class-step equipment">
    <div className="class-bar"><div><small>Step 6</small><h1>Equipment</h1></div>
      <button onClick={()=>go(previous)}>← Back to {advanced?"Subclass":"Class Traits"}</button></div>
    <div className="gear-actions">
      <button className="action" onClick={()=>edit({id:"",name:"",image:"",type:"",description:""})}><Plus size={18}/>Create Custom Item</button>
      <button onClick={()=>pick("magic")}><Plus size={18}/>Magic Items</button>
      <button aria-label="Browse equipment" onClick={()=>pick(true)}><Plus size={18}/>Equipment</button>
    </div>
    {removed&&<p role="status">Removed {removed.name}. <button onClick={()=>{save({...inventory,items:[...inventory.items,removed]});remember(undefined)}}>Undo</button></p>}
    {!!inventory.items.length&&<section><h2>Added items</h2>{inventory.items.map(item=><article key={item.id} className="custom-gear">
      {item.image?<img src={item.image} alt=""/>:<Backpack size={32}/>}
      <div><small>{item.type}</small><strong>{item.quantity&&item.quantity>1?item.quantity+" × ":""}{item.name}</strong><p>{item.description}</p><Equip {...wear} {...item}/></div>
      {!item.edition&&!item.magicId&&<button aria-label={"Edit "+item.name} onClick={()=>edit(item)}><Pencil size={17}/></button>}
      <button aria-label={"Remove "+item.name} onClick={()=>{remember(item);save({...inventory,items:inventory.items.filter(i=>i.id!==item.id)})}}><Trash2 size={17}/></button>
    </article>)}</section>}
    <section><h2>Class · {row.name}</h2>
      {!cls.data?<p>{cls.failed?"Could not load class equipment.":"Loading equipment…"}</p>:<>
        <details open><summary><span>Starting equipment</span><small>{choices.length-remaining} / {choices.length}</small></summary>
          <div className="class-body">{choices.map(c=><div key={c.key} className="choice-set">
            <h3 className="choice-title">{c.label}</h3>
            <OriginChoices label={c.label+" options"} pool={c.options} chosen={[picks[c.key]||""]} descriptions={{}}
              select={(_,v)=>save({...inventory,classId:row.id,picks:{...picks,[c.key]:v}})}/>
          </div>)}</div>
        </details>
        {remaining>0&&<p role="status">{remaining} equipment {remaining===1?"choice":"choices"} remaining</p>}
        <GearList {...wear} source={row.id} items={items}/>
      </>}
    </section>
    <section><h2>Background{bgRow&&" · "+bgRow.name}</h2>
      {background&&!bg.data?<p>{bg.failed?"Could not load background equipment.":"Loading equipment…"}</p>:
        bgItems.length?<GearList {...wear} source={bgRow?.id} items={bgItems}/>:<p>{!background?"No background selected.":!kit(bg.data)?"No starting equipment listed for this background.":"Choose a starting kit in Background."}</p>}
      <button onClick={()=>go("background")}>{background?"Edit background choices":"Choose background"} →</button>
    </section>
    {origin&&speciesItems.length>0&&<section><h2>Species / Race · {origin.lineage||rows.find(r=>r.id===origin.id)?.name}</h2>
      <GearList {...wear} source={origin.id} items={speciesItems}/>
    </section>}
    <button className="action mt-5" onClick={()=>go("abilities")}>Continue to Abilities & Skills →</button>
    {picking&&<Picker edition={row.edition} close={()=>pick(false)} pick={value=>{
      save({...inventory,items:[...inventory.items,{...value,id:crypto.randomUUID()}]});
      pick(false);
    }}/>}
    {editing&&<ItemEditor initial={editing} close={()=>edit(undefined)} save={item=>{
      save({...inventory,items:editing.id?inventory.items.map(i=>i.id===item.id?item:i):[...inventory.items,item]});
      edit(undefined);
    }}/>}
  </div>
}
