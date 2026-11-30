import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {webcrypto} from 'node:crypto';import {readPage} from '../extension-unified/reader.js';
function setup(payload) {
 const calls=[];const context={location:{origin:'https://bkxk.uibe.edu.cn',pathname:'/xsxk/elective/grablessons'},crypto:webcrypto,TextEncoder,grablessonsVue:{studentInfo:{id:'fake-account'},lcParam:{currentBatch:{code:'fake-batch'}},currentCampus:{code:'01'},menuData:{menuList:[{displayName:'主修课程',teachingClassType:'observed-dynamic-value'}]}},axios:{post:async(...args)=>{calls.push(args);return {data:payload}}}};
 const run=vm.runInNewContext(`(${readPage.toString()})`,context);return {run,calls,context};
}
test('reader discovers menu dynamically and uses only allowlisted read endpoint',async()=>{const {run,calls}=setup({code:200,data:{total:1,rows:[{KCH:'X',children:[{JXBID:'abc',secretVal:'do-not-return'}]}]}});const c=await run({kind:'context'});const result=await run({kind:'page',contextKey:c.contextKey,scope:'main',page:1});assert.equal(c.mainType,'observed-dynamic-value');assert.equal(calls[0][0],'/elective/clazz/list');assert.equal(calls[0][1].campus,'01');assert.equal(calls[0][1].teachingClassType,'observed-dynamic-value');assert.equal(result.rows[0].classIds[0],'abc');assert.ok(!JSON.stringify(result).includes('secretVal'));assert.ok(!JSON.stringify(c).includes('fake-account'));});
test('reader does not export secrets and refuses changed account',async()=>{const {run,context}=setup({code:200,data:{total:1,rows:[{JXBID:'a',KCH:'X',secretVal:'secret',SKSJ:[{SKXQ:'1',secretVal:'hidden'}]}]}});const c=await run({kind:'context'});const r=await run({kind:'page',contextKey:c.contextKey,scope:'all',page:1});assert.ok(!JSON.stringify(r).includes('secret'));context.grablessonsVue.studentInfo.id='other';await assert.rejects(run({kind:'page',contextKey:c.contextKey,scope:'all',page:1}),/变化/);});
test('HTML login redirect is an error, invalid actions are rejected',async()=>{const {run}=setup('<html>login</html>');const c=await run({kind:'context'});await assert.rejects(run({kind:'page',scope:'all',page:1,contextKey:c.contextKey}),/有效课程/);await assert.rejects(run({kind:'page',scope:'delete',page:1,contextKey:c.contextKey}),/无效/);});
test('current grouped tcList membership and first-volunteer counts survive sanitizing',async()=>{
 const {run,context}=setup({code:200,data:{total:1,rows:[{KCH:'CMP104',tcList:[{JXBID:'202620272CMP10417',secretVal:'hidden'}]}]}});
 context.grablessonsVue.lcParam.currentBatch.schoolTerm='2026-2027-2';
 const c=await run({kind:'context'});assert.equal(c.term,'2026-2027-2');
 const r=await run({kind:'page',scope:'main',page:1,contextKey:c.contextKey});assert.equal(r.rows[0].classIds[0],'202620272CMP10417');assert.ok(!JSON.stringify(r).includes('hidden'));
 const other=setup({code:200,data:{total:1,rows:[{JXBID:'a',KCH:'CMP104',numberOfSelected:118,numberOfFirstVolunteer:10}]}});
 const cc=await other.run({kind:'context'});const page=await other.run({kind:'page',scope:'all',page:1,contextKey:cc.contextKey});assert.equal(page.rows[0].numberOfFirstVolunteer,10);
});
