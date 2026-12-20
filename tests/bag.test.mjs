import {test} from "node:test";
import assert from "node:assert/strict";
import {catalogueIndex,money,lookup,bagCategory} from "../src/bagRules.ts";

test("wallet includes coins but never converts a valuable into spendable funds",()=>{
 for(const item of ["a pouch containing 15gp","a pouch containing 15pg","a belt pouch with 15 GP","15gp"])assert.equal(money(item).wallet.GP,15);
 assert.equal(money("a pouch containing 5gp and a gem worth 10gp").wallet.GP,5);
 assert.equal(money("a pouch containing 5gp").item,"a pouch");
 assert.equal(money("A stone worth 50 gp").wallet.GP,0);
 assert.equal(money("a pouch containing the remainder of your last wages (10gp)").wallet.GP,10);
 assert.equal(money("Silver Piece (SP)").wallet.SP,1);
 assert.equal(money("5 EP").wallet.EP,5);
 assert.equal(money("2 PP").wallet.PP,2);
 assert.equal(money("7 cp").item,"");
});
test("kit aliases use only the supplied edition index",()=>{
 const old=catalogueIndex(["Dagger","Crossbow, light","Arrows (20)","Leather","Explorer's Pack"].map(name=>({name})));
 const modern=catalogueIndex(["Leather Armor","Light Crossbow","Arrows"].map(name=>({name})));
 assert.equal(lookup(old,"two daggers").name,"Dagger");
 assert.equal(lookup(old,"An explorer’s pack").name,"Explorer's Pack");
 assert.equal(lookup(old,"a light crossbow").name,"Crossbow, light");
 assert.equal(lookup(old,"Leather armor").name,"Leather");
 assert.equal(lookup(modern,"Leather armor").name,"Leather Armor");
 assert.equal(lookup(modern,"20 arrows").name,"Arrows");
 assert.equal(lookup(old,"20 arrows").name,"Arrows (20)");
 assert.equal(lookup(modern,"Dagger"),undefined);
 assert.equal(bagCategory("Nightbringer","",undefined,"Weapon"),"Weapons");
 assert.equal(bagCategory("20 bolts","",{group:"Ammunition"}),"Ammunition");
});
test("Artificer starting gold uses the saved roll, never an item price",()=>{
 assert.equal(money("5d4x10 starting gold",120).wallet.GP,120);
 assert.equal(money("5d4x10 starting gold").wallet.GP,0);
 assert.equal(money("Gold Piece (GP)").wallet.GP,1);
});

import {coins,magicBases,pack} from "../src/bagRules.ts";
import {restRecharge} from "../src/magicRules.ts";
test("wallet denominations and valuables stay separate",()=>{
 assert.deepEqual(coins,["CP","SP","EP","GP","PP"]);
 const [gem]=pack([{id:"a",source:"Custom",name:"Ruby worth 50 gp"}],[],[],[]);
 assert.equal(gem.category,"Valuables");
 assert.equal(gem.wallet.GP,0);
});
test("magic weapon bases use only eligible equipment of the matching edition",()=>{
 const blade={name:"Rapier",category:"Weapons",group:"Martial Melee Weapons",stats:{Damage:"1d8 piercing",Properties:"Finesse"}};
 const data={name:"Life-Sapping Blade",edition:2024,type:"Weapon",subtitle:"Weapon (Any Melee Weapon with the Finesse Property)"};
 const catalogue=[blade,{...blade,name:"Longsword",stats:{Damage:"1d8 slashing",Properties:"Versatile"}}];
 assert.deepEqual(magicBases(data,catalogue),[blade]);
 const item={id:"test",name:data.name,type:"Rapier"};
 const [weapon]=pack([{...item,source:"Magic"}],[{data,item}],[],catalogue);
 assert.equal(weapon.entry,blade);
});
test("rest recovery respects short, long, dawn and consumable rules",()=>{
 const item={type:"Wand",body:["You can't use this property again until you finish a Long Rest."]};
 assert.equal(restRecharge(item,false),false);
 assert.equal(restRecharge(item,true),true);
 assert.equal(restRecharge({...item,type:"Potion"},true),false);
 assert.equal(restRecharge({type:"Ring",body:["The ring regains all expended charges after a Short or Long Rest."]},false),true);
 assert.equal(restRecharge({type:"Ring",body:["The ring regains all expended charges daily at dawn."]},true),false);
});


import {inventoryStats,validQuantity} from "../src/bagRules.ts";
test("user quantities override bundles without changing the reference catalogue",()=>{
 const ammo={name:"Arrows",category:"Weapons",group:"Ammunition",stats:{Amount:"20",Cost:"1 GP",Weight:"1 lb."}};
 const [row]=pack([{id:"custom",name:"Arrows",edition:2024,custom:{quantity:4}}],[],[],[ammo]);
 assert.equal(row.quantity,4);
 assert.deepEqual(inventoryStats(ammo,4),{Weight:"0.2 lb.",Cost:"0.2 GP"});
 assert.equal(ammo.stats.Amount,"20");
 assert.equal(bagCategory("Ammunition +2","Bolts",ammo,"Weapon"),"Ammunition");
 assert.equal(validQuantity("1"),true);
 for(const n of ["","0","-2","1.5","1000001"])assert.equal(validQuantity(n),false);
});
