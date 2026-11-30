import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalize,numeric,timeCodes,course,mainIndex,matches,sortCourses,collectPages} from '../extension-unified/core.js';
const data=JSON.parse(fs.readFileSync(new URL('../extension-unified/snapshot.json',import.meta.url)));
const row={JXBID:'a',KCH:'SIFI418',KXH:'01',KCM:'金融经济学导论',XF:'3.000',SKJS:'张三[123]',KCLB:'专业方向课',teachingPlace:'1-16周/12/张三/博207,1-16周/51/张三/博207',SKSJ:[{YPSJDD:'博207',SKXQ:'1',KSJC:'3',JSJC:'4'},{YPSJDD:'博207',SKXQ:'5',KSJC:'1',JSJC:'2'}],numberOfSelected:10,classCapacity:20,BKSKRL:40};
test('canonical strings preserve leading zero, ignore whitespace/case/fullwidth',()=>{assert.equal(normalize(' ｓifi 418\n'),'SIFI418');assert.equal(normalize('01'),'01');assert.equal(numeric(''),null);assert.equal(numeric('3.000'),3);});
test('compact time input uses day plus actual period without legacy ambiguity',()=>{assert.deepEqual(timeCodes(row),['1:3','1:4','5:1','5:2']);const c=course(row);assert.ok(matches(c,{times:['13','51'],timeMode:'all'}));assert.ok(!matches(c,{times:['12']}));assert.ok(!matches(c,{times:['51'],timeMode:'exclude'}));assert.ok(!matches(course({...row,teachingPlace:'',SKSJ:[]}),{times:['12'],timeMode:'exclude'}));});
test('combined filters support fuzzy name, teacher, whitespace insensitive code and 博学 alias',()=>{const c=course(row,mainIndex({complete:true,courseCodes:['sifi418']}));assert.ok(matches(c,{scope:'main',name:'经济学',teacher:'张三',number:'sifi 418 01',place:'博学 207',credits:['3'],types:['专业方向课'],times:['13'],available:true,selectedMin:'8',selectedMax:'11',capacityMin:'20',capacityMax:'25'}));assert.ok(!matches(c,{credits:['2']}));assert.ok(!matches(c,{place:'博208'}));});
test('missing membership is unknown; course and class evidence are distinct',()=>{assert.equal(course(row).mainStatus,'unknown');assert.equal(course(row,mainIndex({complete:false,courseCodes:['SIFI418']})).mainStatus,'unknown');assert.equal(course(row,mainIndex({complete:true,courseCodes:['SIFI418']})).mainStatus,'course');assert.equal(course(row,mainIndex({complete:true,classIds:['a']})).mainStatus,'exact');assert.equal(course(row,mainIndex({complete:true})).mainStatus,'absent');});
test('zero capacity is preserved, undergraduate plan never substitutes for seats',()=>{const c=course({...row,classCapacity:0,numberOfSelected:0});assert.equal(c.remaining,0);assert.ok(!matches(c,{available:true}));assert.equal(course({...row,classCapacity:null}).remaining,null);assert.ok(!matches(course({...row,classCapacity:null}),{capacityMin:'1'}));});
test('numeric sorting and unknown values last',()=>{const arr=[course({...row,JXBID:'b',XF:'12'}),course({...row,JXBID:'c',XF:null}),course({...row,XF:'2'})];assert.deepEqual(sortCourses(arr,'credits:asc').map(c=>c.credits),[2,12,null]);assert.deepEqual(sortCourses(arr,'credits:desc').map(c=>c.credits),[12,2,null]);});
test('all real snapshot teaching classes have unique IDs and integer-valued credits',()=>{assert.equal(data.rows.length,2200);assert.equal(new Set(data.rows.map(r=>r.JXBID)).size,2200);assert.ok(data.rows.every(r=>Number.isInteger(numeric(r.XF))));assert.ok(data.rows.some(r=>timeCodes(r).includes('1:1')));});
test('pagination returns all 2200 real records',async()=>{const out=await collectPages(async({page})=>({total:2200,rows:data.rows.slice((page-1)*100,page*100)}),'all','x',()=>{},()=>false,async()=>{});assert.equal(out.length,2200);});
test('pagination rejects duplicates, missing rows and changing total',async()=>{await assert.rejects(collectPages(async()=>({total:200,rows:data.rows.slice(0,100)}),'all','x',()=>{},()=>false,async()=>{}),/重复/);await assert.rejects(collectPages(async()=>({total:200,rows:[]}),'all','x',()=>{},()=>false,async()=>{}),/分页/);await assert.rejects(collectPages(async({page})=>({total:page===1?200:201,rows:data.rows.slice((page-1)*100,page*100)}),'all','x',()=>{},()=>false,async()=>{}),/总数/);});
test('empty main list is a completed empty result, cancellation never returns a partial list',async()=>{assert.deepEqual(await collectPages(async()=>({total:0,rows:[]}),'main','x',()=>{},()=>false),[]);await assert.rejects(collectPages(async()=>({total:0,rows:[]}),'all','x',()=>{},()=>true),/取消/);});

test('current semester schedules expose every actual period and Chinese aliases',()=>{
 const current={...row,teachingPlace:'1-16周[讲授]/星期三/8节-10节/李蔚[主讲]/求302',SKSJ:[{SKXQ:'3',KSJC:'8',JSJC:'10',YPSJDD:'求302'}],numberOfSelected:118,numberOfFirstVolunteer:10,classCapacity:120};
 const c=course(current);assert.deepEqual(c.times,['3:8','3:9','3:10']);
 assert.ok(matches(c,{times:['三8','3:10'],timeMode:'all'}));
 assert.ok(!matches(c,{times:['3:9'],timeMode:'exclude'}));
 assert.ok(matches(c,{times:['38']}));assert.ok(!matches(c,{times:['37']}));
 assert.equal(c.volunteers,10);assert.equal(c.demand,128);assert.equal(c.remaining,2);
 assert.equal(c.schedule,current.teachingPlace);
 assert.deepEqual(timeCodes({...current,SKSJ:[]}),['3:8','3:9','3:10']);
});
test('invalid structured periods remain unknown instead of free time',()=>{
 assert.deepEqual(timeCodes({...row,teachingPlace:'',SKSJ:[{SKXQ:'3',KSJC:'',JSJC:'10'}]}),[]);
});

test('day plus two-digit period remains unambiguous',()=>{const c=course({...row,SKSJ:[{SKXQ:'1',KSJC:'10',JSJC:'12'}],teachingPlace:''});assert.ok(matches(c,{times:['110']}));assert.ok(matches(c,{times:['112']}));assert.ok(!matches(c,{times:['11']}));assert.ok(!matches(c,{times:['12']}));});
