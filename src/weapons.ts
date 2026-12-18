// Shared by Weapon Mastery and starting kits until the item catalogue is available.
const groups = {
  "simple melee": "Club|Dagger|Greatclub|Handaxe|Javelin|Light Hammer|Mace|Quarterstaff|Sickle|Spear",
  "simple ranged": "Dart|Light Crossbow|Shortbow|Sling",
  "martial melee": "Battleaxe|Flail|Glaive|Greataxe|Greatsword|Halberd|Lance|Longsword|Maul|Morningstar|Pike|Rapier|Scimitar|Shortsword|Trident|War Pick|Warhammer|Whip",
  "martial ranged": "Blowgun|Hand Crossbow|Heavy Crossbow|Longbow|Musket|Pistol"
};

export function weaponNames(category="",range=""){
  return Object.entries(groups)
    .filter(([kind])=>kind.startsWith(category)&&kind.endsWith(range))
    .flatMap(([,names])=>names.split("|")).sort();
}

export function resolveWeapons(items:string[],choose:(label:string,options:string[])=>string){
  let index=0;
  return items.flatMap(item=>{
    const match=item.match(/^(?:(?:any|a|an)\s+)?(?:(one|two|1|2)\s+)?(?:(simple|martial|unusual)\s+)?(?:(melee|ranged)\s+)?weapons?(?: of your choice)?$/i);
    if(!match)return [item];
    const [,amount,category="",range=""]=match.map(s=>s?.toLowerCase());
    const options=weaponNames(category==="unusual"?"":category,range);
    const kind=[category,range,"weapon"].filter(Boolean).join(" ");
    return Array.from({length:amount==="two"||amount==="2"?2:1},()=>{
      const label=kind[0].toUpperCase()+kind.slice(1)+" "+(++index);
      return choose(label,options);
    }).filter(Boolean);
  });
}
