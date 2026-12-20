import {test} from "node:test";
import assert from "node:assert/strict";
import {healingRule} from "../src/healing.ts";
import {fresh} from "../src/playRules.ts";
import {spendDie} from "../src/restRules.ts";

test("healing formulas distinguish self, recipient and resource limits",()=>{
 const rule=(name,body="",modern=true)=>healingRule(name,body,6,3,{WIS:4,CHA:3},2,modern);
 assert.deepEqual(rule("Second Wind"),{dice:1,size:10,bonus:6,other:false});
 assert.equal(rule("Healing Hands","roll d4s").dice,3);
 assert.equal(rule("Lay on Hands").points,2);
 assert.equal(rule("Healing Light").maxDice,2);
 assert.equal(rule("Wholeness of Body").bonus,4);
 assert.equal(rule("Wholeness of Body","",false).bonus,18);
 assert.deepEqual(rule("Potion of Supreme Healing"),{dice:10,size:4,bonus:20,other:true});
 assert.equal(rule("Cure Wounds","",false).dice,6);
 assert.equal(rule("Cure Wounds").dice,12);
 assert.equal(rule("Action Surge"),undefined);
});
test("manual short rest applies CON per die and enforces the available pool",()=>{
 const hp={levels:[{size:10},{size:10},{size:6}],total:30,con:2};
 const p={...fresh,damage:20};
 assert.equal(spendDie(hp,p,true,10,11),undefined);
 const first=spendDie(hp,p,true,10,4);
 const second=spendDie(hp,first.next,true,10,5);
 assert.equal(second.next.damage,7);
 assert.equal(spendDie(hp,second.next,true,10,1),undefined);
 assert.equal(spendDie(hp,second.next,true,6,6).next.damage,0);
});
