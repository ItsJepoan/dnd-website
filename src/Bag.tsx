import {Trash2,Backpack,ChevronDown,Sparkles,Wallet} from "lucide-react";
import {CategoryIcon} from "./CategoryIcon";
import {inventoryStats,coins,type Packed} from "./bagRules";
import type {ReactNode} from "react";
import "./bag.css";

export function Bag({remove,take,items,render,removed,equipped,changes,adjust}:{remove:(i:Packed)=>void;take:(i:Packed,part:Packed["contents"][number],count:number)=>void;changes?:Record<string,number>;adjust:(coin:string,delta:number)=>void;items:Packed[];render:(i:Packed)=>ReactNode;removed:string[];equipped:(id:string)=>boolean}){
 const active=items.filter(i=>!removed.includes(i.id));
 // Contents stay in the wallet when the empty pouch is removed.
 const cash=items.filter(i=>i.item||!removed.includes(i.id));
 const groups=new Map<string,Packed[]>();
 for(const i of active){
   if(!i.item||i.category==="Valuables")continue;
   if(!groups.has(i.category))groups.set(i.category,[]);
   groups.get(i.category)!.push(i);
 }
 const order=["Weapons","Firearms","Ammunition","Armor","Tools","Adventuring Gear","Potions","Scrolls","Rods & Wands","Jewelry","Trinkets","Valuables","Poisons","Explosives","Mounts and Vehicles","Siege Equipment","Other"];
 function row(i:Packed){
   return <div className="inventory-line" key={i.id}>
    <details className="bag-item" data-rarity={i.relic?.data.rarity}>
     <summary>
      {i.category==="Valuables"&&<CategoryIcon category="Valuables"/>}
      {i.relic&&<Sparkles size={16} aria-label="Magic item"/>}
      <span>{i.stacked&&<b>{i.quantity} × </b>}{i.item}{i.relic&&i.entry?" · "+i.entry.name.replace(/ \(\d+\)$/,""):""}</span>
      {equipped(i.id)&&<small>Equipped</small>}
      {i.relic&&<small>{i.relic.data.rarity}{i.relic.item.active&&i.relic.data.attune?" · Attuned":""}</small>}
      <ChevronDown size={16}/>
     </summary>
     {!!i.contents.length&&<div className="pack-contents">
      <small>Move items to your inventory. Once removed, they stay outside the pack.</small>
      {i.contents.map(part=><form key={part.key+":"+part.quantity} onSubmit={e=>{
        e.preventDefault();
        take(i,part,Number(new FormData(e.currentTarget).get("quantity")));
      }}>
       <span>{part.quantity} × {part.name}</span>
       <input aria-label={"Quantity of "+part.name} type={part.quantity===1?"hidden":"number"} name="quantity" min={1} max={part.quantity} defaultValue={1} required/>
       <button aria-label={"Take out "+part.name}>Take out</button>
      </form>)}
     </div>}
     {render(i)}
    </details>
    <button className="discard" aria-label={"Remove one "+i.item} title="Remove one" onClick={()=>remove(i)}><Trash2 size={16}/></button>
   </div>
 }
 return <div className="bag">
   <div className="bag-top"><Backpack size={21}/> Inventory <small>{active.filter(i=>i.item).length} entries</small></div>
   <section className="wallet">
    <div className="bag-top"><Wallet size={19}/> Wallet</div>
    <div className="coin-strip">{coins.map(c=>{
      const total=Math.max(0,cash.reduce((a,i)=>a+i.wallet[c],0)+(changes?.[c]??0));
      return <span key={c}><b>{total}</b>{c}<div><button aria-label={"Subtract "+c} disabled={total<1} onClick={()=>adjust(c,-1)}>−</button>
        <button aria-label={"Add "+c} onClick={()=>adjust(c,1)}>+</button></div></span>
    })}</div>
    {cash.filter(i=>i.rollGold).map(render)}
    {active.filter(i=>i.category==="Valuables"&&i.item).map(row)}
   </section>
   {[...groups].sort(([a],[b])=>order.indexOf(a)-order.indexOf(b)).map(([category,rows])=>
    <details open className="pocket" key={category}>
     <summary><CategoryIcon category={category}/>{category}<small>{rows.length}</small><ChevronDown size={15}/></summary>
     {rows.sort((a,b)=>a.item.localeCompare(b.item)).map(row)}
    </details>)}
   {!active.length&&<p>No items in your inventory.</p>}
   {removed.length>0&&<details className="pocket"><summary>Removed items</summary>{items.filter(i=>removed.includes(i.id)).map(render)}</details>}
 </div>
}

export function ItemInfo({item:i}:{item:Packed}){
 const d=i.entry;
 return <div className="bag-info">
  <small>{[i.source,i.edition,d?.source].filter(Boolean).join(" · ")}</small>
  <strong>{i.item||i.name}{i.relic&&d?" · "+d.name.replace(/ \(\d+\)$/,""):""}</strong>
  {d&&!i.contents.length&&<>
    <dl>{Object.entries(inventoryStats(d,i.quantity)).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {d.notes.map((s,k)=><p key={k}>{s}</p>)}
    {d.table&&<div className="item-table"><table><tbody>{d.table.map((row,k)=><tr key={k}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>}
  </>}
  {!i.contents.length&&!i.custom?.edition&&i.custom?.description&&!i.relic&&(!d||!i.custom.description.startsWith(Object.keys(d.stats)[0]+": "))&&<p>{i.custom.description}</p>}
 </div>
}
