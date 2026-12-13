// Browser-local learning evidence and the persisted energy/retry rules.
export const ENERGY_RULES={max:5,cost:1,recoveryMs:30000,restore:2,retryMs:2000};
export const QUESTIONS=[
 ['jue','俱絕與江雪'],['jueCompare','兩個絕的字義'],['time','更定時辰'],['na','拏的字義'],
 ['coat','毳衣讀音'],['frost','霧凇字形與沆碭讀音'],['sudi','蘇堤築堤者'],['scale','芥與粒'],
 ['zhan','氈的讀音'],['white','兩個白的字義'],['qiang','兩個強的字義'],['whyDrink','強飲的心情'],
 ['guestKe','客此與客船'],['du','獨往的意涵'],['chi','痴的文本證據'],['feelings','相逢與惜別'],['lakeBeauty','劉墉眼中的西湖']
].map(([id,title],i)=>({id,title,number:i+1}));

export function ensureAssessment(state,now=Date.now()){
 state.attempts??={};state.notes??=[];
 state.assessment??={version:1,createdAt:new Date(now).toISOString(),records:{},stamina:ENERGY_RULES.max,recoverUntil:0,retryUntil:0,exhaustions:0,recoveries:0};
 const a=state.assessment;a.records??={};
 a.stamina=Number.isFinite(a.stamina)?Math.max(0,Math.min(ENERGY_RULES.max,a.stamina)):ENERGY_RULES.max;
 a.recoverUntil=Number.isFinite(a.recoverUntil)?a.recoverUntil:0;a.retryUntil=Number.isFinite(a.retryUntil)?a.retryUntil:0;
 a.exhaustions??=0;a.recoveries??=0;
 if(a.stamina===0&&!a.recoverUntil)a.recoverUntil=now+ENERGY_RULES.recoveryMs;
 return a;
}
export function energyStatus(state,now=Date.now()){
 const a=ensureAssessment(state,now);let restored=false;
 if(a.stamina===0&&now>=a.recoverUntil){a.stamina=ENERGY_RULES.restore;a.recoverUntil=0;a.retryUntil=0;a.recoveries++;restored=true;}
 const recoveryRemaining=Math.max(0,a.recoverUntil-now),retryRemaining=Math.max(0,a.retryUntil-now);
 return {stamina:a.stamina,recoveryRemaining,retryRemaining,blocked:a.stamina===0||retryRemaining>0,restored};
}
export function alreadySolved(state,id){return !!state.assessment?.records?.[id]?.solvedAt||state.notes?.some(n=>n.id===id);}
export function recordAnswer(state,{id,title,type,answers,correct},now=Date.now()){
 const status=energyStatus(state,now);if(status.blocked||alreadySolved(state,id))return null;
 const a=ensureAssessment(state,now),meta=QUESTIONS.find(q=>q.id===id);if(!meta)throw new Error('Unknown assessment question: '+id);
 const r=a.records[id]??={id,number:meta.number,title,type,priorWrongCount:state.attempts[id]||0,submissions:[]};
 const before=a.stamina;
 if(!correct){state.attempts[id]=(state.attempts[id]||0)+1;a.stamina=Math.max(0,a.stamina-ENERGY_RULES.cost);a.retryUntil=now+ENERGY_RULES.retryMs;if(a.stamina===0){a.recoverUntil=now+ENERGY_RULES.recoveryMs;a.exhaustions++;}}
 const entry={at:new Date(now).toISOString(),answers:answers.map(x=>String(x)),correct:!!correct,staminaBefore:before,staminaAfter:a.stamina};r.submissions.push(entry);
 if(correct)r.solvedAt=entry.at;
 return entry;
}
export function assessmentSummary(state){
 const a=ensureAssessment(state),rows=QUESTIONS.map(q=>{
  const r=a.records[q.id],submissions=r?.submissions||[],wrong=state.attempts[q.id]||0;
  const solved=alreadySolved(state,q.id),first=submissions.length?(!r.priorWrongCount&&submissions[0].correct):null;
  return {...q,title:r?.title||q.title,wrong,solved,first,legacy:solved&&!submissions.length,submissions};
 });
 const recorded=rows.filter(r=>r.submissions.length).length,firstCorrect=rows.filter(r=>r.first===true).length;
 return {rows,total:QUESTIONS.length,solved:rows.filter(r=>r.solved).length,recorded,firstCorrect,firstRate:recorded?Math.round(firstCorrect/recorded*100):null,wrongTotal:rows.reduce((n,r)=>n+r.wrong,0),wrongQuestions:rows.filter(r=>r.wrong>0).length,submissions:rows.reduce((n,r)=>n+r.submissions.length,0),legacy:rows.filter(r=>r.legacy).length,exhaustions:a.exhaustions,recoveries:a.recoveries};
}
export function firstResult(row){return row.first===true?'首答正確':row.first===false?'首答未答對':row.legacy?'舊版未記錄':'尚未作答';}
