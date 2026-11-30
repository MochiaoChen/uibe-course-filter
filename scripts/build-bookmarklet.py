from pathlib import Path
root=Path(__file__).resolve().parent.parent
ext=root/'extension-unified'
reader=(ext/'reader.js').read_text().replace('export ','')
core=(ext/'core.js').read_text();collect=core[core.index('export async function collectPages'):].replace('export ','')
body='''
if(location.origin!=='https://bkxk.uibe.edu.cn'||!location.pathname.includes('/elective/grablessons')){alert('请先登录学校选课系统并进入选课轮次，再点击书签。');return;}
if(document.getElementById('uibe-export-progress')){alert('已有导出任务，请等待完成。');return;}
const panel=document.createElement('div');panel.id='uibe-export-progress';
Object.assign(panel.style,{position:'fixed',top:'20px',right:'20px',zIndex:'2147483647',background:'#fff',color:'#182234',border:'2px solid #375de0',borderRadius:'12px',padding:'20px',boxShadow:'0 8px 40px #0003',font:'16px sans-serif'});
const status=document.createElement('p'),stop=document.createElement('button');stop.textContent='取消导出';let cancelled=false;stop.onclick=()=>{cancelled=true;status.textContent='正在取消…';};panel.append(status,stop);document.body.append(panel);
try{
 status.textContent='正在连接课程页面…';
 const context=await readPage({kind:'context'});
 const progress=(scope,n,total)=>{status.textContent=`正在导出${scope==='all'?'全校课程':'主修列表'} ${n}/${total}，请保持页面打开`;};
 const rows=await collectPages(readPage,'all',context.contextKey,progress,()=>cancelled);
 let main=null;
 if(context.mainType&&context.campus){
  await new Promise(r=>setTimeout(r,1100));
  const membership=await collectPages(readPage,'main',context.contextKey,progress,()=>cancelled);
  main={complete:true,courseCodes:[...new Set(membership.flatMap(r=>r.courseCodes))],classIds:[...new Set(membership.flatMap(r=>r.classIds))]};
 }
 if(cancelled)throw new Error('已取消导出。');
 if((await readPage({kind:'context'})).contextKey!==context.contextKey)throw new Error('账号或轮次已变化，请重新导出。');
 const data={rows,main,term:context.term||[...new Set(rows.map(r=>r.schoolTerm))].join(','),exportedAt:new Date().toISOString()};
 const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='uibe-courses-'+data.term+'.json';a.textContent='保存课程文件';panel.append(a);a.click();
 status.textContent=`已导出 ${rows.length} 个教学班。回到网页版点击“导入课程”。若未自动下载，请点击“保存课程文件”。`;
 stop.textContent='关闭';stop.onclick=()=>{URL.revokeObjectURL(url);panel.remove();};
}catch(error){status.textContent=error.message;stop.textContent='关闭';stop.onclick=()=>panel.remove();}
'''
# Line comments must keep their newline inside the bookmark URL.
from urllib.parse import quote
source='void(async()=>{\n'+reader+'\n'+collect+'\n'+body+'\n})()'
(ext/'bookmarklet.txt').write_text('javascript:'+quote(source,safe=""))
print('Built same-origin read-only export bookmarklet.')
# A live bridge runs in the school's origin. Only allowlisted course data is
# delivered to the exact course-browser origin via postMessage, never a server.
live='''
if(location.origin!=='https://bkxk.uibe.edu.cn'||!location.pathname.includes('/elective/grablessons')){alert('请先登录学校选课系统并进入轮次，再点击书签。');return;}
if(document.getElementById('uibe-live-progress')){alert('每分钟同步已经开启，可在右上角停止。');return;}
const destination='https://uibe-course-browser.mochiao.chatgpt.site';
const viewer=window.open(destination+'/?live=1','_blank');
if(!viewer){alert('浏览器未能打开课程库，请允许本次弹出窗口后重试。');return;}
const panel=document.createElement('div');panel.id='uibe-live-progress';
Object.assign(panel.style,{position:'fixed',top:'20px',right:'20px',zIndex:'2147483647',background:'#fff',color:'#182234',border:'2px solid #375de0',borderRadius:'12px',padding:'20px',boxShadow:'0 8px 40px #0003',font:'16px sans-serif',maxWidth:'360px'});
const status=document.createElement('p'),stop=document.createElement('button');stop.textContent='停止自动同步';panel.append(status,stop);document.body.append(panel);
let stopped=false,busy=false,latest=null,ready=false,lastContext=null,viewerSession=null;
const send=message=>{try{viewer.postMessage(message,destination);}catch{}};
const finish=()=>{stopped=true;clearInterval(timer);clearInterval(hello);window.removeEventListener('message',receive);send({type:'uibe-course:stopped'});panel.remove();};
stop.onclick=finish;
function receive(event){
 if(event.origin!==destination||event.source!==viewer)return;
 if(event.data?.type==='uibe-course:ready'){ready=true;if(viewerSession!==event.data.sessionId){viewerSession=event.data.sessionId;if(latest)send({type:'uibe-course:snapshot',data:latest});}}
 if(event.data?.type==='uibe-course:stop')finish();
}
window.addEventListener('message',receive);
async function update(){
 if(stopped||busy)return;
 if(viewer.closed){finish();return;}
 busy=true;send({type:'uibe-course:syncing'});
 try{
  const context=await readPage({kind:'context'});
  if(lastContext&&lastContext!==context.contextKey){latest=null;send({type:'uibe-course:invalidated'});}
  const progress=(scope,n,total)=>{status.textContent=`每分钟同步：${scope==='all'?'全校':'主修'} ${n}/${total}。请保持原站打开。`;};
  const rows=await collectPages(readPage,'all',context.contextKey,progress,()=>stopped);
  let main=null;
  if(context.mainType&&context.campus){await new Promise(r=>setTimeout(r,1100));const members=await collectPages(readPage,'main',context.contextKey,progress,()=>stopped);main={complete:true,courseCodes:[...new Set(members.flatMap(r=>r.courseCodes))],classIds:[...new Set(members.flatMap(r=>r.classIds))]};}
  if(stopped)return;
  if((await readPage({kind:'context'})).contextKey!==context.contextKey)throw new Error('账号或轮次已变化，将在下次同步重新读取。');
  lastContext=context.contextKey;latest={rows,main,term:context.term||[...new Set(rows.map(r=>r.schoolTerm))].join(','),exportedAt:new Date().toISOString()};
  send({type:'uibe-course:snapshot',data:latest});
  status.textContent=`已同步 ${rows.length} 个教学班 · ${new Date().toLocaleTimeString()}。每分钟刷新；请保持学校页面打开。${ready?'':'正在等待网页版连接。'}`;
 }catch(error){status.textContent=`同步失败：${error.message}。一分钟后重试。`;send({type:'uibe-course:error',message:error.message});}finally{busy=false;}
}
const timer=setInterval(update,60000);
const hello=setInterval(()=>{if(viewer.closed){finish();return;}send({type:'uibe-course:hello'});},3000);
update();
'''
source='void(async()=>{\n'+reader+'\n'+collect+'\n'+live+'\n})()'
(ext/'live-bookmarklet.txt').write_text('javascript:'+quote(source,safe=""))
print('Built one-minute local live-sync bookmarklet.')
