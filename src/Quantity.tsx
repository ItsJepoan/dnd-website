export function Quantity({value,change}:{value:string;change:(n:string)=>void}){
  return <label className="gear-quantity">Quantity
    <input type="number" min={1} max={1000000} step={1} required value={value}
      onFocus={e=>e.currentTarget.select()} onChange={e=>change(e.target.value)}/>
  </label>
}
