import test from 'node:test';
import assert from 'node:assert/strict';
import {slotCode,parseSlot,sessionsOf,matchesSlots,findConflicts,weeksOf} from '../extension-unified/timetable.js';
const row=(id,day,start,end,weeks='1111111111111111')=>({JXBID:id,SKSJ:[{SKXQ:String(day),KSJC:String(start),JSJC:String(end),SKZC:weeks,YPSJDD:'求302'}]});
test('calendar codes match requested day and actual period including 10th period',()=>{
 assert.equal(slotCode(1,1),'11');assert.equal(slotCode(2,2),'22');assert.equal(slotCode(1,10),'110');assert.deepEqual(parseSlot('110'),{day:1,period:10});assert.equal(parseSlot('80'),null);assert.equal(slotCode(1,0),null);
});
test('selecting one or many calendar cells finds overlapping courses or those fully within selection',()=>{
 const a=row('a',3,8,10);assert.ok(matchesSlots(a,['38']));assert.ok(!matchesSlots(a,['38'],'within'));assert.ok(matchesSlots(a,['38','39','310'],'within'));assert.ok(!matchesSlots(a,['22']));assert.ok(!matchesSlots({SKSJ:[]},['38']));assert.ok(!matchesSlots(a,['bad']));
 const b={SKSJ:[...a.SKSJ,...row('b',4,1,2).SKSJ]};assert.ok(!matchesSlots(b,['38','39','310'],'within'));assert.ok(matchesSlots(b,['38','39','310','41','42'],'within'));
});
test('calendar conflicts respect disjoint weeks and unknown schedules',()=>{
 assert.deepEqual(findConflicts([row('a',3,8,10,'1010'),row('b',3,9,10,'0101')]),[]);
 assert.equal(findConflicts([row('a',3,8,10),row('b',3,10,11)])[0].kind,'confirmed');
 assert.equal(findConflicts([row('a',3,8,10),row('b',3,10,11,'')])[0].kind,'possible');
 assert.deepEqual(findConflicts([row('a',3,8,10),row('b',4,8,10)]),[]);
 assert.deepEqual(sessionsOf({SKSJ:[{SKXQ:'3',KSJC:'',JSJC:'10'}]}),[]);
 assert.deepEqual(weeksOf({SKZCMC:'1-8周（单周）'}),[1,3,5,7]);
});
test('overlapping classes sit side by side at their real times, adjacent classes use full width',async()=>{
 const {layoutSessions}=await import('../extension-unified/timetable.js');
 const placed=layoutSessions([{id:'a',day:1,start:1,end:3},{id:'b',day:1,start:2,end:4},{id:'c',day:1,start:3,end:5},{id:'d',day:1,start:6,end:7}]);
 assert.equal(placed.find(e=>e.id==='a').lanes,3);assert.equal(new Set(placed.slice(0,3).map(e=>e.lane)).size,3);
 assert.equal(placed.find(e=>e.id==='b').start,2);assert.equal(placed.find(e=>e.id==='d').lanes,1);
 const chain=layoutSessions([{id:'a',day:1,start:1,end:2},{id:'b',day:1,start:2,end:3},{id:'c',day:1,start:3,end:4}]);
 assert.equal(chain[0].lanes,2);assert.equal(chain.find(e=>e.id==='c').lane,0);
});
