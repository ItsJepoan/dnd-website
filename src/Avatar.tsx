export function Avatar({person,size=34}:{person:{name:string;image?:string|null};size?:number}){
  const initial=Array.from(person.name.trim())[0]?.toUpperCase()||"?";
  return <span aria-hidden="true" className="player-avatar" style={{width:size,height:size,fontSize:size*.44}}>
    {person.image?.startsWith("data:image/jpeg;base64,")?<img src={person.image} alt=""/>:initial}
  </span>;
}
