// Validate and copy an allowlist, never persist arbitrary imported fields or credentials.
export function validateSnapshot(value) {
  if (!value || !Array.isArray(value.rows) || value.rows.length > 100000 || typeof value.term !== 'string' || !Number.isFinite(Date.parse(value.exportedAt))) throw new Error('课程文件格式无效，请使用「导出贸大课程」生成的 JSON。');
  const ids=new Set();
  const fields=['JXBID','KCH','KXH','KCM','SKJS','KKDW','XF','KCXZ','KCLB','KCDZ','teachingPlace','teachingPlaceHide','numberOfSelected','numberOfFirstVolunteer','classCapacity','KRL','YXRS','BKSKRL','BKSYXRS','schoolTerm'];
  const rows=value.rows.map(row=>{
    if(!row || typeof row.JXBID!=='string' || !row.JXBID || ids.has(row.JXBID) || typeof row.KCH!=='string' || !row.KCH || typeof row.KCM!=='string') throw new Error('课程文件存在缺少编号或重复的教学班。');
    ids.add(row.JXBID);
    if(row.schoolTerm && row.schoolTerm!==value.term) throw new Error('课程文件包含不同学期的数据，请重新导出。');
    const out=Object.fromEntries(fields.filter(k=>typeof row[k]==='string'||(typeof row[k]==='number'&&Number.isFinite(row[k]))||row[k]===null).map(k=>[k,row[k]]));
    out.SKSJ=(Array.isArray(row.SKSJ)?row.SKSJ:[]).map(slot=>Object.fromEntries(['SKXQ','KSJC','JSJC','SKZC','SKZCMC','YPSJDD'].filter(k=>typeof slot?.[k]==='string'||typeof slot?.[k]==='number').map(k=>[k,slot[k]])));
    return out;
  });
  let main=null;
  if(value.main?.complete===true){
    if(!Array.isArray(value.main.courseCodes)||!Array.isArray(value.main.classIds)||![...value.main.courseCodes,...value.main.classIds].every(x=>typeof x==='string')) throw new Error('主修列表格式无效。');
    main={complete:true,courseCodes:[...new Set(value.main.courseCodes)],classIds:[...new Set(value.main.classIds)]};
  }
  return {rows,main,term:value.term,exportedAt:value.exportedAt};
}
