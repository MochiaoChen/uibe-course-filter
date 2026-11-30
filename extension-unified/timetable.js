import {numeric,normalizeTime} from './core.js';

export function slotCode(day,period){
  if(!Number.isInteger(day)||day<1||day>7||!Number.isInteger(period)||period<1||period>30)return null;
  return `${day}${period}`;
}
export function parseSlot(value){
  const match=normalizeTime(value).match(/^([1-7]):([1-9]|[12][0-9]|30)$/);
  return match?{day:Number(match[1]),period:Number(match[2])}:null;
}
export function weeksOf(slot){
  const bits=String(slot.SKZC??'');
  if(/^0*[01]+$/.test(bits)&&bits.length<=60)return [...bits].flatMap((b,i)=>b==='1'?[i+1]:[]);
  const text=String(slot.SKZCMC??'');
  if(!text)return null;
  const weeks=new Set();
  for(const match of text.matchAll(/(\d+)(?:\s*[-—~至]\s*(\d+))?/g)){
    const start=Number(match[1]),end=Number(match[2]||match[1]);
    if(start<1||end<start||end>60)return null;
    for(let w=start;w<=end;w++)if((!text.includes('单')||w%2===1)&&(!text.includes('双')||w%2===0))weeks.add(w);
  }
  return weeks.size?[...weeks].sort((a,b)=>a-b):null;
}
export function sessionsOf(row){
  return (Array.isArray(row.SKSJ)?row.SKSJ:[]).flatMap(slot=>{
    const day=numeric(slot.SKXQ),start=numeric(slot.KSJC),end=numeric(slot.JSJC);
    if(!slotCode(day,start)||!slotCode(day,end)||end<start)return [];
    return [{day,start,end,place:String(slot.YPSJDD||''),weeks:weeksOf(slot),weekText:String(slot.SKZCMC||'周次待定')}];
  });
}
export function matchesSlots(row,selection,mode='any'){
  if(!selection.length)return true;
  const selected=new Set(selection.map(parseSlot).filter(Boolean).map(s=>slotCode(s.day,s.period)));
  if(!selected.size)return false;
  const sessions=sessionsOf(row),actual=new Set(sessions.flatMap(s=>Array.from({length:s.end-s.start+1},(_,i)=>slotCode(s.day,s.start+i))));
  if(!actual.size)return false;
  return mode==='within'?[...actual].every(s=>selected.has(s)):[...actual].some(s=>selected.has(s));
}
export function findConflicts(rows){
  const conflicts=[];
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
    const a=rows[i],b=rows[j];let kind=null;
    for(const x of sessionsOf(a))for(const y of sessionsOf(b)){
      if(x.day!==y.day||x.end<y.start||y.end<x.start)continue;
      if(x.weeks&&y.weeks){if(x.weeks.some(w=>y.weeks.includes(w)))kind='confirmed';}
      else if(kind!=='confirmed')kind='possible';
    }
    if(kind)conflicts.push({firstId:String(a.JXBID),secondId:String(b.JXBID),kind});
  }
  return conflicts;
}

// Interval partitioning: overlaps share the same time coordinates but use
// separate horizontal lanes. Consecutive non-overlapping sessions reuse a lane.
export function layoutSessions(events){
  const result=[];
  for(let day=1;day<=7;day++){
    const sorted=events.filter(e=>e.day===day).map(e=>({...e})).sort((a,b)=>a.start-b.start||b.end-a.end||String(a.id).localeCompare(String(b.id)));
    let group=[],limit=0;
    const flush=()=>{
      const ends=[];
      for(const e of group){let lane=ends.findIndex(end=>end<e.start);if(lane<0)lane=ends.length;ends[lane]=e.end;e.lane=lane;}
      for(const e of group)result.push({...e,lanes:ends.length});
      group=[];
    };
    for(const e of sorted){if(group.length&&e.start>limit)flush();if(!group.length)limit=e.end;group.push(e);limit=Math.max(limit,e.end);}
    flush();
  }
  return result;
}
