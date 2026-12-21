import {Info,StickyNote,Trash2,Backpack,ChevronDown,Sparkles,Wallet} from "lucide-react";
import {CategoryIcon} from "./CategoryIcon";
import {inventoryStats,coins,type Packed} from "./bagRules";
import {useState,type ReactNode} from "react";
import "./bag.css";

export function Bag({remove,take,items,render,removed,equipped,changes,adjust}:{remove:(i:Packed)=>void;take:(i:Packed,part:Packed["contents"][number],count:number)=>void;changes?:Record<string,number>;adjust:(coin:string,delta:number)=>Promise<boolean>;items:Packed[];render:(i:Packed)=>ReactNode;removed:string[];equipped:(id:string)=>boolean}){
 const active=items.filter(i=>!removed.includes(i.id));
 // Contents stay in the wallet when the empty pouch is removed.
 const cash=items.filter(i=>i.item||!removed.includes(i.id));
 const [rates,showRates]=useState(false);
 const [currency,selectCoin]=useState<typeof coins[number]>("GP");
 const [amount,setAmount]=useState("");
 const balance=(coin:typeof coins[number])=>Math.max(0,cash.reduce((sum,i)=>sum+i.wallet[coin],0)+(changes?.[coin]??0));
 const available=balance(currency);
 const quantity=Number(amount);
 const valid=/^\d+$/.test(amount)&&Number.isSafeInteger(quantity)&&quantity>0;
 const canAdd=valid&&Number.isSafeInteger(available+quantity);
 const canPay=valid&&quantity<=available;
 async function transfer(sign:1|-1){
   if(sign===1?!canAdd:!canPay)return;
   if(await adjust(currency,sign*quantity))setAmount("");
 }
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
    <div className="bag-top"><Wallet size={19}/> Wallet
      <button className="coin-info" type="button" aria-label="Coin exchange rates" title="Coin exchange rates" aria-expanded={rates} onClick={()=>showRates(!rates)}><Info size={17}/></button>
    </div>
    {rates&&<div className="coin-rates">
      <span><b>10 CP</b> <i>=</i> 1 SP</span>
      <span><b>5 SP</b> <i>=</i> 1 EP</span>
      <span><b>2 EP</b> <i>=</i> 1 GP</span>
      <span><b>10 GP</b> <i>=</i> 1 PP</span>
    </div>}
    <div className="coin-strip">{coins.map(c=>{
      const total=balance(c);
      return <span key={c}><b>{total}</b>{c}<div><button aria-label={"Subtract "+c} disabled={total<1} onClick={()=>adjust(c,-1)}>−</button>
        <button aria-label={"Add "+c} disabled={!Number.isSafeInteger(total+1)} onClick={()=>adjust(c,1)}>+</button></div></span>
    })}</div>
    <div className="wallet-transfer" role="group" aria-label="Adjust wallet">
      <input type="text" inputMode="numeric" placeholder="Amount" aria-label="Coin amount" value={amount} onChange={e=>setAmount(e.target.value)}/>
      <select aria-label="Currency" value={currency} onChange={e=>selectCoin(e.target.value as typeof currency)}>
        {coins.map(c=><option key={c}>{c}</option>)}
      </select>
      <button type="button" disabled={!canPay} onClick={()=>transfer(-1)}>− Pay</button>
      <button type="button" disabled={!canAdd} onClick={()=>transfer(1)}>+ Add</button>
      {amount&&(!valid||!canPay)&&<small role="status">{valid?"You have "+available+" "+currency+" available to pay.":"Enter a positive whole number."}</small>}
    </div>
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

type NoteProps={value:string;busy:boolean;save:(value:string)=>Promise<boolean|undefined>};

function ItemNote({name,value,busy,save}:NoteProps&{name:string}){
 const [draft,setDraft]=useState<string>();
 const label=(value?"Edit note for ":"Add note to ")+name;
 async function commit(text:string){
   if(!busy&&await save(text.trim()))setDraft(undefined);
 }
 if(draft===undefined)return <div className="gear-note">
   <button type="button" className="note-icon" aria-label={label} title={label} onClick={()=>setDraft(value)}><StickyNote size={16}/></button>
   {value&&<p>{value}</p>}
 </div>;
 return <form className="note-editor" onSubmit={e=>{e.preventDefault();void commit(draft)}}>
   <textarea aria-label={"Note for "+name} autoFocus rows={3} maxLength={4000} placeholder="Write an item note…" value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/>
   <button type="submit" disabled={busy||!draft.trim()||draft.trim()===value}>Save note</button>
   <button type="button" disabled={busy} onClick={()=>setDraft(undefined)}>Cancel</button>
   {value&&<button type="button" disabled={busy} onClick={()=>void commit("")}>Delete note</button>}
 </form>
}

export function ItemInfo({item:i,note}:{item:Packed;note?:NoteProps}){
 const d=i.entry;
 return <div className="bag-info">
  {note&&<ItemNote name={i.item} {...note}/>}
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
