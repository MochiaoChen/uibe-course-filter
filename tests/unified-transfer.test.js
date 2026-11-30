import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSnapshot} from '../extension-unified/transfer.js';
const data={term:'2026-2027-2',exportedAt:'2026-11-30T07:00:00Z',rows:[{JXBID:'a',KCH:'CMP104',KCM:'线性代数',KXH:'01',schoolTerm:'2026-2027-2',numberOfFirstVolunteer:12,secretVal:'private',SKSJ:[{SKXQ:'4',KSJC:'1',JSJC:'2',secretVal:'private'}]}],main:{complete:true,courseCodes:['CMP104'],classIds:['a']},studentInfo:{id:'private'},contextKey:'private'};
test('web imports keep new schedule and demand fields, strip credentials and identity',()=>{const clean=validateSnapshot(data);assert.equal(clean.rows[0].numberOfFirstVolunteer,12);assert.equal(clean.main.classIds[0],'a');assert.ok(!JSON.stringify(clean).includes('private'));});
test('imports reject duplicate IDs, mixed semesters and malformed membership',()=>{
 assert.throws(()=>validateSnapshot({...data,rows:[...data.rows,...data.rows]}),/重复/);
 assert.throws(()=>validateSnapshot({...data,term:'2026-2027-1'}),/学期/);
 assert.throws(()=>validateSnapshot({...data,main:{complete:true}}),/主修/);
 assert.throws(()=>validateSnapshot({...data,exportedAt:'invalid'}),/格式/);
});
