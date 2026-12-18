import {test} from "node:test";
import assert from "node:assert/strict";
import {fresh,deathSave,hit,heal,spend,traits} from "../src/playRules.ts";
import {builderInput} from "../worker/builder.ts";

test("Damage consumes temp HP before normal HP and never drops below zero",()=>{
 const damaged=hit({...fresh,temp:7},18,10);
 assert.equal(damaged.damage,3);
 assert.equal(damaged.temp,0);
 const dying=hit(damaged,18,40);
 assert.equal(dying.damage,18);
 assert.equal(dying.previous,15);
 assert.equal(heal(dying,18,30).damage,0);
});
test("A natural 1 counts twice and death survives serialization",()=>{
 const dying=hit(fresh,15,15);
 const failed=deathSave(dying,15,1);
 assert.equal(failed.fails,2);
 const dead=deathSave(failed,15,9);
 assert.equal(dead.fails,3);
 assert.deepEqual(deathSave(dead,15,20),dead);
 const sheet=builderInput.parse({name:"Mara",classId:"fighter",rules:{edition:2024,noUA:true},training:{level:2,picks:{}},image:"",play:JSON.parse(JSON.stringify(dead))});
 assert.deepEqual(sheet.play,dead);
 assert.equal(heal(dead,15,1).damage,14);
});
test("Three successes stabilize at zero, a natural 20 restores 1 HP",()=>{
 const dying=hit(fresh,32,32);
 const stable=[10,11,19].reduce((state,n)=>deathSave(state,32,n),dying);
 assert.equal(stable.stable,true);
 assert.equal(stable.damage,32);
 assert.equal(stable.wins,0);
 assert.equal(deathSave(dying,32,20).damage,31);
 assert.equal(heal(stable,32,6).stable,false);
 assert.equal(deathSave(dying,32,21),dying);
});
test("Counters remain independent and restoring uses cannot create extras",()=>{
 const play=spend(spend(fresh,"slot:1"),"item:1");
 assert.equal(spend(play,"slot:1",-2).spent["slot:1"],0);
 assert.equal(play.spent["item:1"],1);
 assert.deepEqual(fresh.spent,{});
});
test("Only selected Goliath ancestry actions appear and flight respects level",()=>{
 const ctx={base:{row:{},data:{}},race:{row:{edition:2024},data:{blocks:[["Giant Ancestry",""],["Cloud's Jaunt (Cloud Giant)",""],["Stone's Endurance (Stone Giant)","As a reaction"],["Large Form",""]]}},training:{level:3},origin:{picks:{"Giant Ancestry0":"Stone's Endurance (Stone Giant)"}}};
 const list=traits(ctx,{plan:{features:[]},pb:2},{});
 assert.equal(list.length,1);
 assert.equal(list[0].kind,"Reactions");
 assert.equal(list[0].limit,2);
});

test("additional levels survive saves and reject overlapping, missing or excess levels",()=>{
 const sheet={name:"Mara",classId:"fighter",rules:{edition:"mixed",noUA:true},training:{level:2,picks:{}},image:""};
 const withLevels=at=>({...sheet,extra:[{id:"wizard",training:{level:2,picks:{}},at}]});
 assert.deepEqual(builderInput.parse(withLevels([2,4])),withLevels([2,4]));
 for(const at of [[1,2],[3,3],[2],[3,5],[4,2]])assert.equal(builderInput.safeParse(withLevels(at)).success,false);
 assert.equal(builderInput.safeParse({...withLevels([2,3]),training:{level:19,picks:{}}}).success,false);
 assert.equal(builderInput.safeParse({...withLevels([2,3]),classId:"wizard"}).success,false);
});
