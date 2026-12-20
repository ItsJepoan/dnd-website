import {Backpack,Shield,Swords,Coins,FlaskConical,Skull,ScrollText,Castle,Hammer,Gem,Car,WandSparkles,Box,Target,Bomb,Crosshair,Feather} from "lucide-react";
const icons:Record<string,typeof Shield>={
 Weapons:Swords,Armor:Shield,Firearms:Crosshair,Ammunition:Target,Explosives:Bomb,Tools:Hammer,Potions:FlaskConical,
 "Adventuring Gear":Backpack,Trinkets:Feather,Currency:Coins,Valuables:Gem,"Siege Equipment":Castle,
 "Mounts and Vehicles":Car,Scrolls:ScrollText,Jewelry:Gem,"Rods & Wands":WandSparkles,Poisons:Skull
};
export function CategoryIcon({category}:{category:string}){
 const Icon=icons[category]??Box;
 return <Icon size={18} aria-hidden="true"/>;
}
