import {matches,normalize,numeric} from './core.js';
import {slotCode,parseSlot,sessionsOf,matchesSlots,findConflicts,layoutSessions} from './timetable.js';

export function createPlanner({getCourses,getTerm,showDetail,onChange,say}){
 const $=s=>document.querySelector(s);
 const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
 const days=['周一','周二','周三','周四','周五','周六','周日'];
 let selected=new Set(),plan=new Set(),term=null,limit=30,anchor=null,picking=false;
 const palette=['violet','sage','peach','blue','rose','mint'];
 const hash=id=>[...id].reduce((v,c)=>(v*31+c.charCodeAt(0))>>>0,0);
 function persist(){try{localStorage.setItem(`bkxk-plan:${term}`,JSON.stringify([...plan]));}catch(error){say('排课计划未能保存到本机，请检查浏览器存储空间。',true);}}
 function has(id){return plan.has(id);}
 function toggle(c){if(plan.has(c.id))plan.delete(c.id);else plan.add(c.id);persist();onChange();}
 function setSlots(values){selected=new Set(values);limit=30;refresh();}
 function toggleSlot(code,event){
  const point=parseSlot(code);
  if(event?.shiftKey&&anchor&&anchor.day===point.day){for(let p=Math.min(anchor.period,point.period);p<=Math.max(anchor.period,point.period);p++)selected.add(slotCode(point.day,p));}
  else if(selected.has(code))selected.delete(code);else selected.add(code);
  anchor=point;limit=30;refresh();
 }
 function chosen(){return getCourses().filter(c=>plan.has(c.id));}
 function refresh(){
  const next=getTerm();if(term!==next){term=next;try{const stored=JSON.parse(localStorage.getItem(`bkxk-plan:${term}`)||'[]');plan=new Set(Array.isArray(stored)?stored.filter(x=>typeof x==='string'):[]);}catch{plan=new Set();}selected.clear();}
  const courses=getCourses(),planned=chosen(),week=$('#plan-week').value;
  const activeRows=planned.map(c=>({...c.raw,SKSJ:(c.raw.SKSJ||[]).filter(s=>week==='all'||!sessionsOf({SKSJ:[s]})[0]?.weeks||sessionsOf({SKSJ:[s]})[0].weeks.includes(Number(week)))}));
  const conflicts=findConflicts(activeRows),confirmed=new Set(conflicts.filter(p=>p.kind==='confirmed').flatMap(p=>[p.firstId,p.secondId])),possible=new Set(conflicts.filter(p=>p.kind==='possible').flatMap(p=>[p.firstId,p.secondId]));
  const missing=[...plan].filter(id=>!courses.some(c=>c.id===id));
  $('#plan-size').textContent=plan.size;$('#plan-term').textContent=term==='尚未同步'?'':term;
  $('#plan-summary').textContent=planned.length?`${planned.length} 个教学班 · ${planned.reduce((sum,c)=>sum+(c.credits||0),0)} 学分 · 本机排课计划`:'从左侧加入课程，或点击日历节次找课';
  const unknown=planned.filter(c=>!sessionsOf(c.raw).length).length;
  const notes=[];if(conflicts.length)notes.push(`${conflicts.filter(c=>c.kind==='confirmed').length} 组时间冲突${possible.size?'，另有周次待核验的重叠':''}，重叠课程左右并排显示`);
  if(unknown)notes.push(`${unknown} 个教学班排课待定`);if(missing.length)notes.push(`${missing.length} 个班次未出现在最新列表，请在已加入课程中核验`);
  $('#plan-alert').hidden=!notes.length;$('#plan-alert').textContent=notes.join('；');
  $('#slot-summary').textContent=selected.size?`已选 ${[...selected].sort((a,b)=>{const x=parseSlot(a),y=parseSlot(b);return x.day-y.day||x.period-y.period;}).join('、')}`:'点选右侧节次找课';$('#clear-slots').hidden=!selected.size;
  const query=normalize($('#plan-search').value),scope=$('#plan-scope').value;
  const filtered=courses.filter(c=>matches(c,{scope})&&(!query||[c.name,c.code+c.section,c.teacher].some(s=>normalize(s).includes(query)))&&matchesSlots(c.raw,[...selected],$('#slot-mode').value));
  $('#candidate-count').textContent=`${filtered.length} 个班次`;const mobile=$('#mobile-find');if(mobile)mobile.textContent=selected.size?`查看 ${filtered.length} 个匹配班次`:'查找课程';
  const list=$('#candidates');list.replaceChildren();
  if(!filtered.length)list.append(el('p',courses.length?'没有匹配课程，试着减少所选节次或切换课程范围。':'尚未同步课程。先在学校页面开启同步，或导入课程文件。','picker-empty'));
  for(const c of filtered.slice(0,limit)){
   const item=el('article',undefined,'candidate');const top=el('div',undefined,'candidate-top');const title=el('button',c.name,'candidate-name');title.type='button';title.onclick=()=>showDetail(c);top.append(title);
   const action=el('button',has(c.id)?'已加入':'加入课表',has(c.id)?'add-plan added':'add-plan');action.type='button';action.setAttribute('aria-label',`${has(c.id)?'移出':'加入'}${c.name} ${c.code} ${c.section}课表`);action.onclick=()=>toggle(c);
   item.append(top,el('p',`${c.code} / ${c.section} · ${c.credits??'—'} 学分 · ${c.teacher||'教师待定'}`,'candidate-meta'));
   const sessions=sessionsOf(c.raw);item.append(el('p',sessions.map(s=>`${days[s.day-1]} ${s.start}–${s.end}节${s.place?' · '+s.place:''}`).join('；')||'时间待定','candidate-schedule'));
   const bottom=el('div',undefined,'candidate-bottom');bottom.append(el('span',`已选 ${c.selected??'—'}/${c.capacity??'—'}${c.volunteers!==null?' · 志愿 '+c.volunteers:''}`,'candidate-meta'),action);item.append(bottom);list.append(item);
  }
  $('#more-candidates').hidden=filtered.length<=limit;
  const calendar=$('#calendar'),dayCount=$('#show-weekend').checked?7:5;
  let events=[];
  for(const c of planned){const merged=new Map();for(const s of sessionsOf(c.raw)){
   if(week!=='all'&&s.weeks&&!s.weeks.includes(Number(week)))continue;
   const key=[s.day,s.start,s.end,s.place].join(':');if(merged.has(key))continue;merged.set(key,{...s,id:c.id,course:c});
  }events.push(...merged.values());}
  const periods=Math.max(13,...events.map(e=>e.end));calendar.style.setProperty('--days',dayCount);calendar.style.setProperty('--periods',periods);calendar.replaceChildren();
  const axis=el('div','节次','calendar-corner');axis.style.gridColumn=1;axis.style.gridRow=1;calendar.append(axis);
  for(let d=1;d<=dayCount;d++){const head=el('div',days[d-1],'day-heading');head.style.gridColumn=d+1;head.style.gridRow=1;calendar.append(head);}
  for(let p=1;p<=periods;p++){
   const time=el('div',undefined,'period-label');time.append(el('strong',p),el('small','第 '+p+' 节'));time.style.gridColumn=1;time.style.gridRow=p+1;calendar.append(time);
   for(let d=1;d<=dayCount;d++){
    const code=slotCode(d,p),cell=el('button',code,'calendar-cell');cell.type='button';cell.dataset.slot=code;cell.setAttribute('aria-label',`${days[d-1]}第${p}节 ${code}`);cell.setAttribute('aria-pressed',String(selected.has(code)));cell.style.gridColumn=d+1;cell.style.gridRow=p+1;cell.onclick=e=>toggleSlot(code,e);calendar.append(cell);
   }
  }
  for(const event of layoutSessions(events).filter(e=>e.day<=dayCount)){
   const c=event.course,conflict=confirmed.has(c.id),maybe=possible.has(c.id),block=el('button',undefined,`calendar-event ${palette[hash(c.id)%palette.length]}${conflict?' conflict':''}${maybe?' possible':''}`);block.type='button';if(event.end-event.start<2)block.classList.add('short');if(Array.from({length:event.end-event.start+1},(_,i)=>slotCode(event.day,event.start+i)).some(code=>selected.has(code)))block.classList.add('slot-selected');
   block.style.gridColumn=event.day+1;block.style.gridRow=`${event.start+1} / ${event.end+2}`;block.style.width=`calc(${100/event.lanes}% - 8px)`;block.style.marginLeft=`calc(${event.lane*100/event.lanes}% + 4px)`;
   block.dataset.courseId=c.id;block.dataset.lane=event.lane;block.dataset.lanes=event.lanes;block.dataset.start=event.start;block.dataset.end=event.end;
   const label=el('strong',c.name);block.append(label);if(conflict||maybe)block.append(el('span',conflict?'时间冲突':'周次待核验','conflict-label'));
   block.append(el('span',c.teacher||'教师待定'),el('span',event.place||'地点待定'),el('span',`${event.start}–${event.end} 节 · ${event.weekText}`,'event-time'));
   block.title=`${c.name} ${c.section} · ${days[event.day-1]} ${event.start}–${event.end}节 · ${event.weekText}`;
   block.onclick=e=>{if(picking){const values=Array.from({length:event.end-event.start+1},(_,i)=>slotCode(event.day,event.start+i));const remove=values.every(x=>selected.has(x));values.forEach(x=>remove?selected.delete(x):selected.add(x));refresh();}else showDetail(c);};calendar.append(block);
  }
  if(!planned.length){const tip=el('div',undefined,'calendar-empty-note');tip.append(el('strong','把想上的课，放进这一周'),el('span','点选节次找课，或从左侧加入课程'));tip.style.gridColumn=`2 / ${dayCount+2}`;tip.style.gridRow='5 / 8';calendar.append(tip);}
  const body=$('#plan-list-body');body.replaceChildren();
  if(!plan.size)body.append(el('p','还没有加入课程。'));
  for(const id of plan){const c=courses.find(c=>c.id===id),item=el('div',undefined,'plan-list-row'),text=el('div');text.append(el('strong',c?.name||'班次待核验'),el('p',c?`${c.code} / ${c.section} · ${c.teacher} · ${c.credits??'—'} 学分`:id));const remove=el('button','移除');remove.type='button';remove.onclick=()=>{plan.delete(id);persist();onChange();};item.append(text,remove);body.append(item);}
 }
 $('#plan-search').oninput=()=>{limit=30;refresh();};$('#plan-scope').onchange=()=>{limit=30;refresh();};$('#slot-mode').onchange=refresh;
 $('#clear-slots').onclick=()=>setSlots([]);$('#more-candidates').onclick=()=>{limit+=30;refresh();};$('#show-weekend').onchange=refresh;
 for(let week=1;week<=32;week++){const option=el('option',`第 ${week} 周`);option.value=week;$('#plan-week').append(option);}$('#plan-week').onchange=refresh;
 $('#open-plan-list').onclick=()=>$('#plan-list').showModal();$('#close-plan-list').onclick=()=>$('#plan-list').close();
 const mobile=el('button','查找课程','mobile-find');mobile.id='mobile-find';mobile.type='button';mobile.onclick=()=>document.querySelector('.course-picker').scrollIntoView({behavior:'smooth',block:'start'});document.querySelector('.schedule-controls').append(mobile);
 const pick=el('button','选节次找课','pick-mode');pick.type='button';pick.setAttribute('aria-pressed','false');pick.onclick=()=>{picking=!picking;pick.setAttribute('aria-pressed',String(picking));pick.textContent=picking?'结束节次选择':'选节次找课';$('#calendar').classList.toggle('picking',picking);};document.querySelector('.schedule-controls').append(pick);
 $('#print-plan').onclick=async()=>{
  try{
   const css=await (await fetch('style.css')).text(),section=document.querySelector('.schedule-section').cloneNode(true);section.querySelectorAll('.schedule-controls, #print-plan').forEach(n=>n.remove());
   const doc=document.implementation.createHTMLDocument('贸大课表 '+term),style=doc.createElement('style');style.textContent=css+'body{padding:24px;display:block!important} .schedule-section{padding:0!important}.calendar-scroll{overflow:visible!important;max-height:none!important}#calendar{min-width:900px}.calendar-note{display:block}@media print{body{padding:0}button{color:inherit}.calendar-cell{color:transparent!important} @page{size:A4 landscape;margin:8mm}}';doc.head.append(style);doc.body.append(section);
   const url=URL.createObjectURL(new Blob(['<!doctype html>'+doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'})),link=el('a');link.href=url;link.download=`贸大课表-${term}.html`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('课表已导出为可独立打开的网页，可打印或另存为 PDF。');
  }catch(error){say('导出失败：'+error.message,true);}
 };
 return {refresh,toggle,has,setSlots};
}
