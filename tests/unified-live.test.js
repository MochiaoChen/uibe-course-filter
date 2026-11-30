import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const url=fs.readFileSync(new URL('../extension-unified/live-bookmarklet.txt',import.meta.url),'utf8');
const expression=decodeURIComponent(url.slice('javascript:'.length));
const destination='https://uibe-course-browser.mochiao.chatgpt.site';
async function until(predicate){for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5));}throw new Error('live sync did not finish');}
test('one-minute bridge polls again, strips secrets, pins destination and stops',async()=>{
 const intervals=new Map(),messages=[],listeners=new Map(),calls=[];let next=0,selected=2;
 const viewer={closed:false,postMessage:(message,origin)=>messages.push({message,origin})};
 const elements=[];
 const make=()=>{const e={style:{},append(){},remove(){this.removed=true;}};elements.push(e);return e;};
 const sandbox={location:{origin:'https://bkxk.uibe.edu.cn',pathname:'/xsxk/elective/grablessons'},crypto:webcrypto,TextEncoder,alert:message=>{throw new Error(message);},document:{getElementById:()=>null,createElement:make,body:{append(){}}},window:{open:()=>viewer,addEventListener:(name,cb)=>listeners.set(name,cb),removeEventListener:name=>listeners.delete(name)},setInterval:(cb,ms)=>{intervals.set(++next,{cb,ms});return next;},clearInterval:id=>intervals.delete(id),setTimeout:cb=>queueMicrotask(cb),grablessonsVue:{studentInfo:{id:'private-account'},lcParam:{currentBatch:{code:'batch',schoolTerm:'2026-2027-2'}},currentCampus:{code:'01'},menuData:{menuList:[{displayName:'主修课程',teachingClassType:'FANKC'}]}},axios:{post:async(path,request)=>{calls.push({path,request});return {data:{code:200,data:{total:1,rows:request.teachingClassType==='ALLKC'?[{JXBID:'a',KCH:'CMP104',KCM:'线性代数',numberOfSelected:selected,numberOfFirstVolunteer:8,classCapacity:10,secretVal:'private',schoolTerm:'2026-2027-2'}]:[{KCH:'CMP104',tcList:[{JXBID:'a',secretVal:'private'}]}]}}};}}};
 vm.runInNewContext(expression,sandbox);
 await until(()=>messages.some(x=>x.message.type==='uibe-course:snapshot'));
 assert.ok([...intervals.values()].some(x=>x.ms===60000));assert.ok(messages.every(x=>x.origin===destination));
 const snapshots=()=>messages.filter(x=>x.message.type==='uibe-course:snapshot');
 assert.equal(snapshots()[0].message.data.rows[0].numberOfSelected,2);
 assert.ok(!JSON.stringify(snapshots()).includes('private'));
 const receive=listeners.get('message');
 receive({origin:'https://untrusted.example',source:viewer,data:{type:'uibe-course:stop'}});assert.equal(intervals.size,2);
 selected=3;[...intervals.values()].find(x=>x.ms===60000).cb();await until(()=>snapshots().length===2);
 assert.equal(snapshots()[1].message.data.rows[0].numberOfSelected,3);
 const n=snapshots().length;receive({origin:destination,source:viewer,data:{type:'uibe-course:ready',sessionId:'first'}});receive({origin:destination,source:viewer,data:{type:'uibe-course:ready',sessionId:'first'}});assert.equal(snapshots().length,n+1);
 receive({origin:destination,source:viewer,data:{type:'uibe-course:stop'}});assert.equal(intervals.size,0);assert.equal(listeners.size,0);assert.ok(elements[0].removed);assert.ok(calls.every(x=>x.path==='/elective/clazz/list'));
});
