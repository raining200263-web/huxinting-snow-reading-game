import { SnowWorld } from './world.js';
import { paintInkStroke,paintInkDot,washPaper } from './ink.js';
import { shuffleChoices } from './choices.js';
import { ENERGY_RULES,QUESTIONS,ensureAssessment,energyStatus,alreadySolved,recordAnswer,assessmentSummary,firstResult } from './assessment.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='snow-lake-reading-v1';
const ORIGINAL=[
 '崇禎五年十二月，余住西湖。大雪三日，湖中人鳥聲俱絕。',
 '是日，更定矣，余拏一小舟，擁毳衣、爐火，獨往湖心亭看雪。霧凇沆碭，天與雲、與山、與水，上下一白。湖上影子，惟長堤一痕、湖心亭一點，與余舟一芥、舟中人兩三粒而已。',
 '到亭上，有兩人鋪氈對坐，一童子燒酒，爐正沸。見余，大喜，曰：「湖中焉得更有此人！」拉余同飲，余強飲三大白而別。問其姓氏，是金陵人客此。',
 '及下船，舟子喃喃曰：「莫說相公痴，更有痴似相公者。」'
];
const LIU_QUOTE='西湖之美，晴不如雨，雨不如夜，夜不如雪，雪不如月中之雪、湖心亭看雪。';
const QUESTION_NUMBERS=Object.fromEntries(QUESTIONS.map(q=>[q.id,q.number]));
const questionKicker=(id,label)=>'第 '+QUESTION_NUMBERS[id]+' 題／17 · '+label;
const chapters=['卷一・雪落西湖','卷二・親手入畫','卷三・亭中逢客','卷四・同好與知己','尾聲・畫中雪意'];
const fresh=()=>({node:'arrival',notes:[],attempts:{},layers:[[],[],[],[]],wideDone:false,boatPosition:null,boatYaw:0,returnPosition:null,returnYaw:Math.PI,afterWide:'sail',muted:false,gear:false,gearItems:[],wardrobeOpened:false,completed:false,studentName:'',completedAt:null,drawStep:0,washStrokes:[]});
let wardrobeUI=null,speechUI=null,answerGateUI=null;let lastAssessmentPaint=0;
let discardSave=false;
let saved=null;try{saved=JSON.parse(localStorage.getItem(KEY));}catch{}
let state=fresh(),world,epoch=0,nodeStarted=0,timers=[],animation=null,drawCleanup=null,activeQuiz=null,paintingURL=null,certificateObjectURL=null,paused=false;
const input={forward:0,turn:0};const keys=new Set();let joy={x:0,y:0};
const bird=new Audio('./assets/hawk1.mp3');bird.preload='auto';bird.loop=true;bird.volume=.2;let birdLevel=0;
const music=$('#backgroundMusic');music.volume=.28;let musicStarted=false;
function startMusic(){musicStarted=true;music.muted=state.muted;if(!document.hidden&&music.paused)music.play().catch(()=>{});}
let audioContext=null,windGain=null;
const waterSound=$('#waterSound');
let waterGain=null,waterMediaSource=null;
function initWaterAudio(){
 if(!waterGain){waterGain=audioContext.createGain();waterGain.gain.value=0;waterGain.connect(audioContext.destination);waterMediaSource=audioContext.createMediaElementSource(waterSound);waterMediaSource.connect(waterGain);}
 waterSound.muted=state.muted;if(!document.hidden&&waterSound.paused)waterSound.play().catch(()=>{});
}
function updateWaterSound(){
 if(!waterGain)return;
 const moving=(world.sailing&&Math.abs(world.speed)>.12)||world.mode==='return';
 const audible=moving&&!paused&&!document.hidden&&!state.muted;
 waterGain.gain.setTargetAtTime(audible?.48:0,audioContext.currentTime,audible?.18:.28);
}
function soundInit(){startMusic();try{audioContext??=new (window.AudioContext||window.webkitAudioContext)();audioContext.resume();initWaterAudio();if(!windGain){const len=audioContext.sampleRate*3,buffer=audioContext.createBuffer(1,len,audioContext.sampleRate),d=buffer.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*.35;const src=audioContext.createBufferSource();src.buffer=buffer;src.loop=true;const filter=audioContext.createBiquadFilter();filter.type='lowpass';filter.frequency.value=320;windGain=audioContext.createGain();windGain.gain.value=state.muted?0:.035;src.connect(filter).connect(windGain).connect(audioContext.destination);src.start();}}catch{}}
function setMuted(v){state.muted=v;bird.muted=v;music.muted=v;waterSound.muted=v;if(waterGain)waterGain.gain.value=0;if(windGain)windGain.gain.value=v?0:.035;$('#audioBtn').textContent=v?'聲音 關':'聲音 開';$('#audioBtn').setAttribute('aria-label',v?'開啟聲音':'關閉聲音');save();}
function save(){if(discardSave)return;try{localStorage.setItem(KEY,JSON.stringify(state));}catch{}}
function later(fn,ms){const e=epoch;timers.push(setTimeout(()=>{if(epoch===e)fn();},ms));}
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('visible');setTimeout(()=>$('#toast').classList.remove('visible'),2700);}
function note(id,text){if(!state.notes.some(n=>n.id===id))state.notes.push({id,text});save();}
function chapter(i,task){$('#chapterLabel').textContent=chapters[i];$('#taskLabel').textContent=task;}
function caption(t){$('#sceneCaption').textContent=t;}
function clearUI(){epoch++;if(certificateObjectURL){URL.revokeObjectURL(certificateObjectURL);certificateObjectURL=null;}timers.forEach(clearTimeout);timers=[];animation=null;activeQuiz=null;answerGateUI=null;wardrobeUI=null;speechUI=null;$('#guestSpeech').hidden=true;$$('.pickup-flight').forEach(el=>el.remove());drawCleanup?.();drawCleanup=null;$('#dialogue').hidden=true;$('#taskPanel').hidden=true;$('#taskPanel').className='paper-panel';$('#drawingPanel').hidden=true;$('#sailUI').hidden=true;caption('');$('#nextBtn').disabled=false;input.forward=input.turn=0;joy={x:0,y:0};keys.clear();}
function dialogue(speaker,text,next,opts={}){const d=$('#dialogue');d.hidden=false;$('#speaker').textContent=speaker;$('#dialogueText').textContent=text;$('#textType').textContent=opts.type||'課文原文';$('#dialogueNote').textContent=opts.note||'點選繼續，讓旅程向前。';$('#nextBtn').textContent=opts.button||'繼續';$('#nextBtn').onclick=()=>typeof next==='function'?next():go(next);if(opts.delay){$('#nextBtn').disabled=true;$('#dialogueNote').textContent=opts.wait||'停一會兒，看看眼前的雪。';later(()=>{$('#nextBtn').disabled=false;$('#dialogueNote').textContent=opts.note||'準備好後，繼續旅程。';},opts.delay);}d.classList.remove('fade-in');void d.offsetWidth;d.classList.add('fade-in');}
function panel(html){const p=$('#taskPanel');p.innerHTML=html;p.hidden=false;return p;}
function bottom(label,small='答錯扣1格體力；先讀提示，再重試。'){return `<div class="panel-bottom"><small>${small}</small><button class="primary" id="panelContinue" disabled>${label}</button></div>`;}
function wrongPulse(element){
 element.classList.remove('wrong-flash');void element.offsetWidth;element.classList.add('wrong-flash');later(()=>element.classList.remove('wrong-flash'),1400);
}
function recordSubmission(id,question,type,answers,correct){
 const entry=recordAnswer(state,{id,title:question,type,answers,correct});if(!entry){refreshAssessmentUI(true);return false;}save();$('#toast').classList.remove('visible');refreshAssessmentUI(true);return true;
}
function refreshAssessmentUI(force=false){
 const now=Date.now();if(!force&&now-lastAssessmentPaint<200)return;lastAssessmentPaint=now;
 const status=energyStatus(state,now);if(status.restored){save();toast('體力恢復2格，可以繼續作答。');}
 const hud=$('#staminaHUD');hud.hidden=$('#hud').hidden;
 const text='體力 '+status.stamina+'／'+ENERGY_RULES.max;hud.setAttribute('aria-label',text+'，點選查看恢復規則');
 const html='<span>體力</span><span class="energy-cells" aria-hidden="true">'+Array.from({length:ENERGY_RULES.max},(_,i)=>'<i class="'+(i<status.stamina?'filled':'')+'"></i>').join('')+'</span><strong>'+status.stamina+'/'+ENERGY_RULES.max+'</strong>';
 if(hud.innerHTML!==html)hud.innerHTML=html;hud.classList.toggle('exhausted',status.stamina===0);
 answerGateUI?.(status);
}
function installAnswerGate(id,setDisabled){
 const gate=$('#answerGate');let mode='';
 answerGateUI=status=>{
  const solved=alreadySolved(state,id);setDisabled(status.blocked||solved);
  const nextMode=solved?'':status.recoveryRemaining>0?'rest':status.retryRemaining>0?'retry':'';
  gate.hidden=!nextMode;gate.classList.toggle('resting',nextMode==='rest');
  if(nextMode!==mode){mode=nextMode;
   if(mode==='rest'){gate.innerHTML='<div class="rest-emblem" aria-hidden="true">憩</div><div><strong>雪夜歇息・體力已用完</strong><p>先讀提示，歇一會兒再出發。剩餘 <b id="restSeconds"></b> 秒，將恢復2格體力。</p><progress max="1" value="0" aria-label="體力恢復進度"></progress><button class="quiet" id="restJournal">翻閱課文原文</button></div>';$('#restJournal').onclick=openJournal;}
   else if(mode==='retry')gate.innerHTML='<p>先讀錯誤提示，<b id="retrySeconds"></b> 秒後可再作答。</p>';
   else gate.innerHTML='';
  }
  if(mode==='rest'){$('#restSeconds').textContent=Math.ceil(status.recoveryRemaining/1000);gate.querySelector('progress').value=1-status.recoveryRemaining/ENERGY_RULES.recoveryMs;}
  if(mode==='retry')$('#retrySeconds').textContent=Math.ceil(status.retryRemaining/1000);
 };
 refreshAssessmentUI(true);
}
function gradingOverview(detailed=false){
 const s=assessmentSummary(state);if(!detailed)return '<div class="grading-overview"><strong>完成 '+s.solved+'／'+s.total+' 題</strong><span>答錯 <b>'+s.wrongTotal+'</b> 次</span></div>';return '<div class="grading-overview"><strong>完成 '+s.solved+'／'+s.total+' 題</strong><span>答錯總次數 <b>'+s.wrongTotal+'</b></span><span>曾答錯 <b>'+s.wrongQuestions+'</b> 題</span><span>體力耗盡 <b>'+s.exhaustions+'</b> 次</span></div><p class="grading-reference">首答答對 '+s.firstCorrect+'／'+s.recorded+' 題（已記錄部分，僅供參考）'+(s.legacy?'；'+s.legacy+'題為舊版進度，未記錄首答。':'')+'</p>';
}
function openGradeReport(){
 const s=assessmentSummary(state);
 modal('通關作答紀錄',gradingOverview(true)+'<p class="mini-note">重答後答對即可通關。答錯總次數是所有錯誤提交的合計；曾答錯題數則每題最多算一次。多空格題有任一空錯誤，該次提交算一次錯答。</p><div class="grading-table-wrap"><table class="grading-table"><thead><tr><th>題號</th><th>題目</th><th>首答（參考）</th><th>答錯次數</th><th>完成</th></tr></thead><tbody>'+s.rows.map(r=>'<tr><td>'+r.number+'</td><td>'+esc(QUESTIONS[r.number-1].title)+'</td><td>'+firstResult(r)+'</td><td>'+r.wrong+'</td><td>'+(r.solved?'已答對':'未完成')+'</td></tr>').join('')+'</tbody></table></div><p class="mini-note">證書僅列完成題數與答錯總次數，填上真實姓名後收藏畫作，即可交給老師評分。紀錄保存在本裝置。</p>');
}

const CHOICE_HISTORY_KEY=KEY+':choice-orders';
let choiceHistory={};try{const stored=JSON.parse(localStorage.getItem(CHOICE_HISTORY_KEY));if(stored&&typeof stored==='object'&&!Array.isArray(stored))choiceHistory=stored;}catch{}
function orderedChoices(id,options,answer){
 state.answerPositions??=[0,0,0,0];const order=shuffleChoices(options,answer,choiceHistory[id],state.answerPositions);
 choiceHistory[id]=order.map(o=>o.index);try{localStorage.setItem(CHOICE_HISTORY_KEY,JSON.stringify(choiceHistory));}catch{}save();return order;
}

const DEPARTURE_TIMES=[{period:'清晨',start:5,end:7},{period:'中午',start:11,end:13},{period:'晚上',start:19,end:21}];
function clockFace(hour){
 const hand=hour%12*Math.PI/6,x=60+Math.sin(hand)*25,y=60-Math.cos(hand)*25;
 const ticks=Array.from({length:60},(_,i)=>{const a=i*Math.PI/30,r=i%5===0?47:50;return '<line x1="'+(60+Math.sin(a)*r).toFixed(2)+'" y1="'+(60-Math.cos(a)*r).toFixed(2)+'" x2="'+(60+Math.sin(a)*53).toFixed(2)+'" y2="'+(60-Math.cos(a)*53).toFixed(2)+'" class="'+(i%5===0?'clock-major':'clock-minor')+'"/>';}).join('');
 const numbers=Array.from({length:12},(_,i)=>{const n=i+1,a=n*Math.PI/6;return '<text x="'+(60+Math.sin(a)*38).toFixed(2)+'" y="'+(60-Math.cos(a)*38).toFixed(2)+'">'+n+'</text>';}).join('');
 return '<svg class="clock-face" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><circle class="clock-rim" cx="60" cy="60" r="57"/>'+ticks+numbers+'<line class="clock-minute" x1="60" y1="65" x2="60" y2="27"/><line class="clock-hour" x1="60" y1="60" x2="'+x.toFixed(2)+'" y2="'+y.toFixed(2)+'"/><circle class="clock-pin" cx="60" cy="60" r="3.5"/></svg>';
}
function clockOption(_,index){const time=DEPARTURE_TIMES[index];return '<span class="clock-choice"><strong class="clock-period">'+time.period+'</strong><span class="clock-range"><span class="clock-endpoint"><small>開始</small>'+clockFace(time.start)+'</span><span class="clock-until">至</span><span class="clock-endpoint"><small>結束</small>'+clockFace(time.end)+'</span></span></span>';}

function quiz({id,kicker,question,quote,options,answer,feedback,hint,next,renderOption=null}){
 activeQuiz=id;ensureAssessment(state);
 const shuffled=orderedChoices(id,options,answer);
 panel(`<div class="panel-kicker">${esc(questionKicker(id,kicker||'讀懂眼前這一景'))}</div><h2>${esc(question)}</h2>${quote?`<p class="question-quote">${esc(quote)}</p>`:''}<div class="options">${shuffled.map((o,i)=>`<button class="option" data-option="${o.index}" aria-label="${esc('ABCD'[i]+' '+o.text)}"><span class="option-letter">${'ABCD'[i]}</span>${renderOption?renderOption(o.text,o.index):`<span>${esc(o.text)}</span>`}</button>`).join('')}</div><div id="feedback" aria-live="polite"></div><div id="answerGate" class="answer-gate" hidden></div>${bottom('收下這個發現')}`);
 const showSuccess=()=>{$$('.option').forEach(el=>{el.disabled=true;el.classList.toggle('correct',+el.dataset.option===answer);});$('#feedback').innerHTML=`<div class="feedback">${esc(feedback)}</div>`;$('#panelContinue').disabled=false;$('#panelContinue').onclick=()=>go(next);};
 $$('.option').forEach(b=>b.onclick=()=>{
  const i=+b.dataset.option,correct=i===answer;if(!recordSubmission(id,question,'選擇題',[options[i]],correct))return;
  if(correct){note(id,feedback);showSuccess();}
  else{b.classList.add('selected-wrong');wrongPulse(b);$('#feedback').innerHTML=`<div class="feedback wrong"><strong>答錯，體力 −1</strong><br>${esc(hint||'再看看原文中人物的動作與景物。')}</div>`;}
  refreshAssessmentUI(true);
 });
 installAnswerGate(id,disabled=>$$('.option').forEach(el=>el.disabled=disabled));if(alreadySolved(state,id))showSuccess();else if(state.assessment.records[id]?.submissions.at(-1)?.correct===false){const last=state.assessment.records[id].submissions.at(-1);$$('.option').forEach(el=>el.classList.toggle('selected-wrong',options[+el.dataset.option]===last.answers[0]));$('#feedback').innerHTML='<div class="feedback wrong"><strong>上次答錯已扣1格體力</strong><br>'+esc(hint||'再看看原文，找出線索。')+'</div>';}
}
function selectsCard({id,kicker,question,quote,fields,feedback,hint,next}){
 activeQuiz=id;ensureAssessment(state);
 const fieldOrders=fields.map((f,i)=>orderedChoices(id+':field:'+i,f.options,f.answer));
 panel(`<div class="panel-kicker">${esc(questionKicker(id,kicker))}</div><h2>${esc(question)}</h2>${quote?`<p class="question-quote">${esc(quote)}</p>`:''}${fields.map((f,i)=>`<label class="field-label" for="field${i}">${f.label}</label><div class="field-choice"><select class="choice-select" id="field${i}"><option value="">點選選項</option>${fieldOrders[i].map(o=>`<option value="${o.index}">${esc(o.text)}</option>`).join('')}</select></div>`).join('')}<div id="feedback" aria-live="polite"></div><div id="answerGate" class="answer-gate" hidden></div><div class="panel-bottom"><small>多空格合算一題；有錯即扣1格體力。</small><button id="checkFields" class="primary">確認選擇</button><button id="panelContinue" class="primary" hidden>收下這個發現</button></div>`);
 const showSuccess=()=>{$('#feedback').innerHTML=`<div class="feedback">${esc(feedback)}</div>`;fields.forEach((f,i)=>{$('#field'+i).value=String(f.answer);$('#field'+i).disabled=true;$('#field'+i).parentElement.classList.remove('field-wrong');});$('#checkFields').hidden=true;$('#panelContinue').hidden=false;$('#panelContinue').onclick=()=>go(next);};
 fields.forEach((_,i)=>$('#field'+i).onchange=()=>$('#field'+i).parentElement.classList.remove('field-wrong'));
 $('#checkFields').onclick=()=>{
  if(energyStatus(state).blocked||alreadySolved(state,id))return;
  const values=fields.map((f,i)=>$('#field'+i).value);if(values.some(v=>v==='')){toast('還有空格沒有選好；填完整再確認，不會扣體力。');return;}
  const correct=fields.every((f,i)=>+values[i]===f.answer);
  if(!recordSubmission(id,question,'多空格題',fields.map((f,i)=>f.label+'：'+f.options[+values[i]]),correct))return;
  if(correct){note(id,feedback);showSuccess();}
  else{fields.forEach((f,i)=>{const wrap=$('#field'+i).parentElement,wrong=+values[i]!==f.answer;wrap.classList.toggle('field-wrong',wrong);if(wrong)wrongPulse(wrap);});$('#feedback').innerHTML=`<div class="feedback wrong"><strong>答錯，體力 −1</strong><br>${esc(hint)}</div>`;}
  refreshAssessmentUI(true);
 };
 installAnswerGate(id,disabled=>{fields.forEach((_,i)=>$('#field'+i).disabled=disabled);$('#checkFields').disabled=disabled;});if(alreadySolved(state,id))showSuccess();else{const last=state.assessment.records[id]?.submissions.at(-1);if(last?.correct===false){fields.forEach((f,i)=>{const value=f.options.findIndex(o=>last.answers[i]===f.label+'：'+o);$('#field'+i).value=value<0?'':String(value);$('#field'+i).parentElement.classList.toggle('field-wrong',value!==f.answer);});$('#feedback').innerHTML='<div class="feedback wrong"><strong>上次答錯已扣1格體力</strong><br>'+esc(hint)+'</div>';}}
}

const wardrobeIcons={
 coat:'<svg viewBox="0 0 90 90" aria-hidden="true"><path d="M31 13 13 28 7 52 24 56 29 40 24 82 67 82 62 40 68 56 84 51 77 28 58 13 45 24Z" fill="#84958b" stroke="#435c56" stroke-width="2"/><path d="m31 13 16 25 11-25M34 20l21 30-14 26" fill="none" stroke="#e4e4cf" stroke-width="5"/><path d="M26 52h38" stroke="#394f49" stroke-width="6"/><path d="m29 15 3-4 4 5 4-4 5 6 4-6 5 3 4-3 4 4" fill="none" stroke="#f1eddc" stroke-width="6"/></svg>',
 fire:'<svg viewBox="0 0 90 90" aria-hidden="true"><path d="M24 40V25a21 21 0 0 1 42 0v15" fill="none" stroke="#665d46" stroke-width="5"/><path d="m22 41 5 35h36l6-35Z" fill="#8e7853" stroke="#524e3c" stroke-width="2"/><ellipse cx="45" cy="41" rx="24" ry="9" fill="#45493e" stroke="#b49a68" stroke-width="4"/><path d="m34 41 6-5 8 4 6-3 5 4" fill="none" stroke="#c47f46" stroke-width="3"/><path d="M33 76v7m24-7v7" stroke="#524e3c" stroke-width="5"/></svg>'
};
function startWardrobe(){
 chapter(1,'從衣櫃取用行裝');
 const chosen=new Set(state.gearItems?.length?state.gearItems:(state.gear?['coat','fire']:[]));
 let open=!!state.wardrobeOpened||chosen.size>0;
 world.setView('wardrobe',0);world.setWardrobe(open,[...chosen],true);
 panel(`<div class="wardrobe-heading"><span class="panel-kicker">雪夜行裝</span><h2>張岱的衣櫃</h2><p class="wardrobe-quote">擁毳衣、爐火。</p><p>打開櫃門，點道具取用。</p></div><button id="openWardrobe" class="primary wardrobe-open">打開衣櫃</button><div id="wardrobeHotspots" hidden><button class="wardrobe-hotspot" data-take="coat" aria-label="取用毳衣"><span>毳衣<small>取用</small></span></button><button class="wardrobe-hotspot fire-spot" data-take="fire" aria-label="取用火爐"><span>火爐<small>提起</small></span></button><button class="wardrobe-hotspot fan-spot" data-take="fan" aria-label="查看摺扇"><span>摺扇<small>查看</small></span></button></div><div class="wardrobe-footer"><div class="bag-title">我的行裝 <span id="bagCount">0 / 2</span></div><div class="bag-slots"><button class="bag-slot" data-return="coat" disabled>${wardrobeIcons.coat}<span>毳衣<small>尚未取用</small></span></button><button class="bag-slot" data-return="fire" disabled>${wardrobeIcons.fire}<span>火爐<small>尚未取用</small></span></button></div><p id="gearStatus" aria-live="polite">從櫃中取用原文明寫的兩件行裝。</p><button class="primary" id="departBtn" disabled>行裝已備，出發</button></div>`);
 $('#taskPanel').classList.add('wardrobe-panel');$('#openWardrobe').hidden=open;
 const refresh=()=>{
  for(const k of ['coat','fire']){const b=$(`[data-return="${k}"]`),taken=chosen.has(k);b.classList.toggle('taken',taken);b.disabled=!taken;b.querySelector('small').textContent=taken?(k==='coat'?'已披上・點選放回':'已提起・點選放回'):'尚未取用';$(`[data-take="${k}"]`).hidden=taken;}
  const ready=chosen.has('coat')&&chosen.has('fire');$('#bagCount').textContent=`${chosen.size} / 2`;$('#departBtn').disabled=!ready;$('#gearStatus').textContent=ready?'毳衣已披上，火爐已提起。可以啟程了。':'從櫃中取用原文明寫的兩件行裝。';
  state.gearItems=[...chosen];state.wardrobeOpened=open;world.setWardrobe(open,[...chosen]);world.setGear(chosen.has('fire'));save();
 };
 $('#openWardrobe').onclick=()=>{open=true;$('#openWardrobe').hidden=true;refresh();};
 const fly=k=>{
  const p=world.wardrobeHotspots()[k],target=$(`[data-return="${k}"]`).getBoundingClientRect(),el=document.createElement('div');el.className='pickup-flight';el.innerHTML=wardrobeIcons[k];el.style.left=`${p.x-36}px`;el.style.top=`${p.y-40}px`;document.body.append(el);
  const animation=el.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${target.x+target.width/2-p.x}px,${target.y+target.height/2-p.y}px) scale(.35)`,opacity:.25}],{duration:700,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});animation.onfinish=()=>el.remove();
 };
 $$('[data-take]').forEach(b=>b.onclick=()=>{const k=b.dataset.take;if(k==='fan'){$('#gearStatus').textContent='再讀「擁毳衣、爐火」，摺扇先留在櫃中。';b.classList.add('wrong-item');later(()=>b.classList.remove('wrong-item'),600);return;}if(chosen.has(k))return;fly(k);chosen.add(k);refresh();toast(k==='coat'?'你從衣櫃取下毳衣，披在身上。':'你提起火爐，準備安置在船頭一側。');});
 $$('[data-return]').forEach(b=>b.onclick=()=>{chosen.delete(b.dataset.return);refresh();});
 $('#departBtn').onclick=()=>{state.gear=true;note('gear','毳衣與爐火顯示雪夜的寒冷，也為黑白雪景添上一點溫暖。');go('frostStory');};
 wardrobeUI=()=>{const positions=world.wardrobeHotspots();$('#wardrobeHotspots').hidden=!open||world.wardrobeOpen<.85;for(const b of $$('[data-take]')){const p=positions[b.dataset.take];b.style.left=`${p.x}px`;b.style.top=`${p.y}px`;}};
 refresh();wardrobeUI();
}

const handlers={
 arrival(){chapter(0,'初住西湖');world.setSnow(.18);world.setNight(0);world.setView('overview',0);birdLevel=.22;bird.volume=birdLevel;bird.play().catch(()=>{});dialogue('張岱','崇禎五年十二月，余住西湖。','snow',{note:'崇禎五年：西元一六三二年。',button:'看雪漸深'});},
 snow(){bird.play().catch(()=>{});chapter(0,'大雪三日');world.setView('overview',2);dialogue('張岱','大雪三日，湖中人鳥聲俱絕。','silence',{delay:8000,wait:'三日雪深，聽鳥聲慢慢消失。',button:'讀懂這片寂靜'});animation=(t)=>{const p=Math.min(1,t/8);world.setSnow(.18+p*.82);world.setNight(Math.sin(p*Math.PI*5)**2*.3);birdLevel=.22*(1-p)**2;if(p<.28)caption('第一日');else if(p<.62)caption('第二日');else if(p<.94)caption('第三日');else{caption('');world.setNight(.25);}};},
 silence(){chapter(0,'讀懂「絕」');world.setSnow(1);world.setNight(.25);birdLevel=0;bird.pause();quiz({id:'jue',kicker:'聽覺與詩意',question:'哪組詩句描寫的情境，最接近「湖中人鳥聲俱絕」？',quote:'「絕」：此指消失。',options:['兩個黃鸝鳴翠柳，一行白鷺上青天。','千山鳥飛絕，萬徑人蹤滅。','春眠不覺曉，處處聞啼鳥。'],answer:1,feedback:'張岱寫人聲、鳥聲消失；柳宗元〈江雪〉寫飛鳥與行人的蹤跡消失。兩者都呈現人鳥活動消隱、天地寂靜的景象。',hint:'留意哪一組寫的是人鳥活動消失，而非處處有鳥鳴。',next:'jueCompare'});},
 jueCompare(){chapter(0,'比較兩個「絕」');quiz({id:'jueCompare',kicker:'字義比較・〈湖心亭看雪〉與〈與朱元思書〉',question:'根據文本，「湖中人鳥聲俱絕」與「奇山異水，天下獨絕」的「絕」，意思相同嗎？',quote:'湖中人鳥聲俱「絕」。／奇山異水，天下獨「絕」。',options:['相同，都指消失。','不同：前者指消失，後者指卓越、獨一無二。','相同，都指卓越、獨一無二。'],answer:1,feedback:'「俱絕」寫人聲、鳥聲消失；「天下獨絕」讚美山水卓越、獨一無二。同字放在不同語境，意思可能不同。',hint:'前句寫雪後的寂靜，後句讚美奇山異水。',next:'evening'});},
 evening(){chapter(1,'雪夜出發');world.setSnow(1);world.setNight(1);birdLevel=0;world.setView('boat',2.8);dialogue('張岱','是日，更定矣，余拏一小舟，擁毳衣、爐火，獨往湖心亭看雪。','time',{note:'先讀懂時辰與行裝，再登舟。',button:'準備登舟'});},
 time(){chapter(1,'確認出發時辰');world.setNight(1);quiz({id:'time',kicker:'更定矣',question:'張岱準備出發的「更定」，是哪一組鐘面表示的時段？',options:['清晨五點至七點','中午十一點至一點','晚上七點至九點'],answer:2,feedback:'「更定」是初更時分，約晚上七點至九點。張岱在入夜後仍特地乘舟賞雪。',hint:'「更」是古代夜間計時的單位。看看標示「晚上」的鐘面，短針指出時數，長針指向十二。',next:'na',renderOption:clockOption});$('#taskPanel').classList.add('clock-panel');$('.options').classList.add('clock-options');},
 na(){chapter(1,'選擇出遊方式');quiz({id:'na',kicker:'余拏一小舟',question:'「拏」在這句話裡是什麼意思？',quote:'余拏一小舟。',options:['乘坐','用手拿起','建造'],answer:0,feedback:'「拏」讀ㄋㄚˊ，在這裡指乘坐。張岱乘小舟前往湖心亭。',hint:'把整句放回「前往湖心亭」的情境想想。',next:'coat'});},
 coat(){chapter(1,'認識雪夜行裝');quiz({id:'coat',kicker:'擁毳衣、爐火',question:'「毳衣」的正確讀音是？',options:['ㄇㄠˊ ㄧ','ㄘㄨㄟˋ ㄧ','ㄘㄨㄟˇ ㄧ'],answer:1,feedback:'「毳衣」讀ㄘㄨㄟˋ ㄧ，指羽毛衣。「毳」由三個「毛」組成，可聯想到鳥獸的細毛。',hint:'「毳」不是「毛」的讀音；注意它讀第四聲。',next:'gear'});},
 gear(){startWardrobe();},
 frostStory(){chapter(1,'近看枝頭霧凇');world.setGear(true);world.setView('frost',3.2);dialogue('張岱','霧凇沆碭，','frostQuiz',{delay:3200,note:'先近看枝頭細小的白色冰晶，再點右下角觀察讀題。',button:'看雪景'});},
 frostQuiz(){world.setView('frost',0);chapter(1,'霧凇沆碭');selectsCard({id:'frost',kicker:'一題，辨字形與字音',question:'讓「霧凇沆碭」回到雪景裡。',quote:'霧＿＿沆碭，',fields:[{label:'① 空格應填入哪個字？',options:['淞','凇','松'],answer:1},{label:'②「沆碭」的正確讀音是？',options:['ㄏㄤˊ ㄉㄤˋ','ㄏㄤˋ ㄊㄤˊ','ㄏㄤˋ ㄉㄤˋ'],answer:2}],feedback:'「凇」是兩點的「冫」，可聯想到寒冷結冰。霧凇是霧氣遇冷凝結的白色冰晶；「沆碭」讀ㄏㄤˋ ㄉㄤˋ，形容白茫茫的樣子。',hint:'留意「凇」左邊是兩點；「沆碭」兩個字都讀第四聲。',next:'snowPanorama'});},
 snowPanorama(){chapter(1,'從枝頭，望向天地');world.setView('frost',0);world.setView('snowPanorama',5.4);caption('由枝頭，望向天地。');animation=t=>{world.lakeFog.density=.0125+Math.min(1,t/5.4)*.007;};later(()=>{world.setView('snowPanorama',0);caption('');dialogue('張岱','天與雲、與山、與水，上下一白。','wash',{note:'讓天、雲、山、水在留白中連成一體。',button:'開始作畫'});},5500);},
 wash(){chapter(1,'暈染：上下一白');world.setView('snowPanorama',0);startWash();},
 draw(){chapter(1,'落筆：痕、點、芥、粒');startDrawing();},
 dikeQuiz(){chapter(1,'認識長堤：蘇堤');quiz({id:'sudi',kicker:'延伸小知識・蘇堤',question:'文中的長堤指蘇堤。蘇堤是誰主持修築的？',options:['白居易','蘇軾','張岱'],answer:1,feedback:'蘇堤由蘇軾主持修築，也稱蘇公堤。這是延伸的背景知識，張岱原文未交代築堤者。',hint:'想一想「蘇堤」名稱中的「蘇」，與哪位宋代文人的姓氏相同？',next:'draw'});},
 enter(){chapter(1,'走進自己的畫');world.applyDrawing(state.layers);world.setGear(true);world.setView('wide',0);caption('你畫的那一芥，\n成了眼前的小舟。');later(()=>world.setView('boat',3),650);dialogue('張岱','湖上影子，惟長堤一痕、湖心亭一點，與余舟一芥、舟中人兩三粒而已。','sail',{delay:4000,note:'筆跡已留在堤岸與船上；亭的位置由你點下。',button:'坐進自己的船'});},
 sail(){
  chapter(1,'沿湖前行，半程觀景');world.setSnow(1);world.setNight(1);world.setGear(true);if(state.layers[1].length)world.applyDrawing(state.layers);
  $('#sailUI').hidden=false;$('#sailGoal').textContent='湖心亭';$('#sailHint').textContent=state.wideDone?'繼續前往你點出的湖心亭。':'先划向遠處亭子，半程會停舟觀察雪湖。';$('#lookWide').hidden=!state.wideDone;$('#lookWide').textContent='再看雪景';
  const pos=state.boatPosition?.slice(),yaw=state.boatYaw,journey=Math.hypot(world.routeStart.x-world.target.x,world.routeStart.z-world.target.z-9);let halfwayTriggered=false;
  world.startSailing(dist=>{
   $('#distance').textContent=`距亭約 ${Math.max(0,Math.round(dist))} 公尺`;state.boatPosition=[world.boat.position.x,world.boat.position.y,world.boat.position.z];state.boatYaw=world.boatYaw;
   if(!state.wideDone&&!halfwayTriggered&&dist<=journey*.5){halfwayTriggered=true;state.afterWide='sail';save();go('wide');}
  },()=>{save();go('pavilion');});
  if(pos){world.boat.position.set(...pos);world.boatYaw=yaw;world.boat.rotation.y=yaw;}
  $('#lookWide').onclick=()=>{world.stopSailing();world.setView('wide',3.5);$('#sailUI').hidden=true;dialogue('張岱・心聲','天地如此遼闊，而我也只是畫裡的兩三粒。',()=>go('sail'),{type:'依文意改寫',button:'回到船中',delay:3500});};
  $('#sailGuide').onclick=()=>{world.guided=!world.guided;$('#sailGuide').textContent=world.guided?'改為親手划船':'循亭而行';toast(world.guided?'小舟會朝亭前進，半程會自動停舟觀景。':'前推搖桿划槳，左右轉舵。');};$('#sailGuide').textContent='循亭而行';
 },
 wide(){chapter(1,'停舟俯瞰：天地中的自己');world.stopSailing();world.setView('wide',4.5);caption('一芥小舟，兩三粒人影。');later(()=>{caption('');go('scale');},5600);},
 scale(){world.setView('wide',0);chapter(1,'天地與人物的尺度');quiz({id:'scale',kicker:'從舟中，到天地之間',question:'為什麼把小舟寫成「一芥」，把人寫成「兩三粒」？',quote:'與余舟一芥、舟中人兩三粒而已。',options:['以細小的舟與人，反襯天地遼闊，也讓自己融入風景。','表示舟與人原本就只有米粒大小。','說明亭子附近的人數一定是三個。'],answer:0,feedback:'「芥、粒」把舟與人化為微小的視覺符號，反襯雪湖的遼闊。張岱既看風景，也把自己放進風景之中。',hint:'把眼前整片雪湖，和畫面中的舟、人相比較。',next:'afterWide'});$('#taskPanel').classList.add('scale-panel');},
 afterWide(){state.wideDone=true;save();go(state.afterWide||'sail');},
 pavilion(){chapter(2,'一點之中，竟有人在');world.setAtPavilion();world.setView('pavilion',4);world.guestPose='sit';world.pose='idle';caption('三個人影，\n一點爐火。');dialogue('張岱','到亭上，有兩人鋪氈對坐，一童子燒酒，爐正沸。','pavilionThought',{delay:3000,note:'兩位客人、一名童子，逐漸看得清楚。',button:'走近看看'});},
 pavilionThought(){chapter(2,'有備而來');caption('');world.setView('greet',2);dialogue('張岱・心聲','鋪氈對坐，還有童子燒酒，爐正沸……看來，他們早有準備。','zhan',{type:'依文意改寫',button:'看看氈毯'});},
 zhan(){chapter(2,'認識亭中行裝');quiz({id:'zhan',kicker:'鋪氈對坐',question:'兩位客人坐著的「氈」，正確讀音是？',options:['ㄊㄢˇ','ㄓㄢˋ','ㄓㄢ'],answer:2,feedback:'「氈」讀ㄓㄢ，是用獸毛製成的墊毯。雪夜備好氈毯與爐火，可見他們有備而來。',hint:'「氈」與「毯」讀音不同；它與「詹」同音。',next:'greet'});},
 greet(){
  chapter(2,'見余，大喜');world.setView('surprise',2);world.guestPose='greet';world.greetPhase=0;
  dialogue('張岱','見余，大喜，','invite',{note:'客人轉身，驚喜地抬手招呼。',delay:3200,button:'回應招呼'});
  animation=t=>{world.greetPhase=Math.min(1,t/2.6);};later(()=>showGuestSpeech('湖中焉得更有此人！'),1100);
 },
 invite(){chapter(2,'客人舉杯邀飲');world.guestPose='toast';world.toastPhase=0;world.landZhang.userData.seated=false;world.pose='idle';world.setView('drink',2);animation=t=>{world.toastPhase=Math.min(1,t/2.2);};dialogue('張岱','拉余同飲，','seat',{delay:2400,note:'客人舉杯致意，伸手邀你到氈旁入座。',button:'走到氈旁'});},
 seat(){chapter(2,'點選氈旁，坐下共飲');world.guestPose='cupSit';world.pose='idle';world.landZhang.userData.seated=false;world.setView('drink',1);panel('<div class="seat-prompt"><span class="panel-kicker">客人已舉杯相邀</span><p>點選氈旁，坐下共飲。</p></div><button id="sitDownBtn" class="primary">坐下共飲</button>');$('#taskPanel').classList.add('seat-panel');speechUI=()=>{const p=world.seatAnchor();$('#sitDownBtn').style.left=p.x+'px';$('#sitDownBtn').style.top=Math.max(200,Math.min(innerHeight-100,p.y))+'px';};$('#sitDownBtn').onclick=()=>go('seated');speechUI();},
 seated(){chapter(2,'入座，讀懂三大白');later(()=>world.setView('firstDrink',1.2),1800);world.landZhang.userData.seated=false;world.pose='sitdown';world.sitPhase=0;world.guestPose='cupSit';world.setView('drink',.9);animation=t=>{world.sitPhase=Math.min(1,t/1.8);};dialogue('張岱','余強飲三大白而別。','white',{delay:3200,note:'先讀懂詞義與相遇的心情，再推進共飲情節。',button:'讀「三大白」'});},
 white(){world.setView('firstDrink',0);world.guestPose='cupSit';chapter(2,'三大白・第一個發現');quiz({id:'white',kicker:'同一個字，不同意思',question:'根據文本，比較「三大白」與「上下一白」，哪一項字義配對正確？',quote:'余強飲三大「白」而別。／上下一「白」。',options:['兩處都是白色的景象。','前者指酒杯，後者指白色的景象。','前者指白色的景象，後者指酒杯。'],answer:1,feedback:'「白」在此指酒杯，「三大白」就是三大杯酒；與「上下一白」的「白」意思不同。',hint:'這一句描寫的是亭中共飲，試著用量詞理解。',next:'drink1'});},
 drink1(){playDrink(1,'qiang');},
 qiang(){world.setView('firstDrink',0);world.guestPose='cupSit';chapter(2,'強飲・第二個發現');quiz({id:'qiang',kicker:'留意「強」的讀音與意思',question:'根據文本，比較「余強飲三大白」與「為賦新詞強說愁」，哪一項解釋正確？',quote:'余「強」飲三大白而別。／為賦新詞「強」說愁。',options:['兩處都讀ㄑㄧㄤˇ，都是勉強的意思。','前者讀ㄑㄧㄤˊ，指強壯；後者讀ㄑㄧㄤˇ，指勉強。','兩處都讀ㄐㄧㄤˋ，都是倔強的意思。'],answer:0,feedback:'「強飲」與「強說愁」的「強」都讀ㄑㄧㄤˇ，都是勉強的意思：前者勉強自己飲酒，後者勉強表達愁緒。',hint:'可用「勉強」這個詞來理解這裡的動作。',next:'drink2'});},
 drink2(){playDrink(2,'whyDrink');},
 whyDrink(){world.setView('firstDrink',0);world.guestPose='cupSit';chapter(2,'共飲・第三個發現');quiz({id:'whyDrink',kicker:'把動作放回相遇的情境',question:'根據這場相遇，張岱為什麼勉強「飲」三大杯？',options:['他們早已約好在湖心亭一起飲酒。','他想交換條件，請對方告訴自己姓氏。','意外遇見賞雪同好，為回應對方的熱情而盡興共飲。'],answer:2,feedback:'「強飲」寫出勉強自己飲酒的動作，也流露偶遇知己、難卻盛情的心情。',hint:'回想「大喜」「拉余同飲」帶出的熱情與驚喜。',next:'drink3'});},
 drink3(){playDrink(3,'farewell');},
 identity(){chapter(3,'問其姓氏');world.guestPose='sit';world.pose='farewell';world.farewellPhase=1;world.setView('pavilion',1);world.landZhang.visible=true;showGuestSpeech('金陵人','客人');dialogue('張岱','問其姓氏，是金陵人客此。','guestKe',{note:'金陵：今南京。「客此」：客居在這裡。',button:'讀懂「客此」'});},
 guestKe(){chapter(3,'讀懂金陵人的「客」');quiz({id:'guestKe',kicker:'金陵：今南京',question:'根據文本，比較「是金陵人客此」與「夜半鐘聲到客船」的「客」，哪一項正確？',quote:'是金陵人「客」此。／夜半鐘聲到「客」船。',options:['兩處都是名詞，都指旅客。','前者是名詞，指客人；後者是動詞，指客居。','前者是動詞，指寄居、旅居；後者是形容詞，指旅客乘坐的。'],answer:2,feedback:'金陵是今南京。「客此」指寄居、旅居在此，「客」由名詞活用為動詞；「客船」中的「客」修飾「船」，指旅客乘坐的，作形容詞。',hint:'「此」指這個地方；試把「客此」解釋為「在這個地方暫住」。',next:'partingThought'});},
 farewell(){chapter(3,'起身，拱手告辭');world.landZhang.userData.seated=false;world.guestPose='bow';world.pose='farewell';world.farewellPhase=0;world.setView('pavilion',2.2);world.landZhang.visible=true;animation=t=>{world.farewellPhase=Math.min(1,t/3.2);};dialogue('張岱','余強飲三大白而別。','identity',{delay:3400,note:'起身拱手，向雪夜相逢的同好致意。',button:'問其姓氏'});},
 partingThought(){chapter(3,'偶然相逢，短暫相聚');world.pose='idle';world.guestPose='sit';world.setView('pavilion',1);dialogue('張岱・心聲','今夜竟在此處遇見同好……\n他們亦是異鄉之客。此別之後，又何時能再會？','boarding',{type:'依文意改寫',note:'這份惜別，是可由文本支持的進一步想像。',button:'登舟返航'});},
 boarding(){chapter(3,'沿亭前棧橋登舟');world.landZhang.userData.seated=false;world.pose='walk';world.guestPose='sit';world.setView('return',2.8);world.landZhang.visible=true;world.landZhang.rotation.y=0;dialogue('張岱・心聲','與亭中客人告別，登舟返航。','returnSail',{type:'情境過場',delay:4800,note:'準備好後，划回出發的岸邊。',button:'開始返航'});animation=t=>{const p=Math.min(1,t/4.2);world.landZhang.position.set(-.3*(1-p),.55-.3*p,1.6+6.4*p);if(p>=1){world.landZhang.visible=false;world.pose='sit';world.landZhang.position.set(-.3,.55,1.6);}};},
 returnSail(){
  chapter(3,'划回出發的岸邊');world.setSnow(1);world.setNight(1);world.setGear(true);world.guestPose='sit';world.pose='sit';
  $('#sailUI').hidden=false;$('#sailGoal').textContent='返航靠岸';$('#sailHint').textContent='划回有棧橋的岸邊，抵岸後準備下船。';$('#lookWide').hidden=true;
  const pos=state.returnPosition?.slice(),yaw=state.returnYaw;
  world.startSailing(dist=>{$('#distance').textContent='距岸約 '+Math.max(0,Math.round(dist))+' 公尺';state.returnPosition=[world.boat.position.x,world.boat.position.y,world.boat.position.z];state.returnYaw=world.boatYaw;},()=>{save();go('landing');},true);
  if(pos){world.boat.position.set(...pos);world.boatYaw=yaw;world.boat.rotation.y=yaw;}
  $('#sailGuide').textContent='循岸而行';$('#sailGuide').onclick=()=>{world.guided=!world.guided;$('#sailGuide').textContent=world.guided?'改為親手划船':'循岸而行';toast(world.guided?'沿原路返航，抵岸後才聽舟子說話。':'前推搖桿划槳，左右轉舵。');};
 },
 landing(){chapter(3,'返抵岸邊，準備下船');world.stopSailing();world.setAtShore();world.setView('landing',2.4);dialogue('張岱','及下船，','boatman',{delay:2400,note:'小舟已返抵岸邊；下船時，聽見舟子喃喃自語。',button:'下船，聽舟子說話'});},
 boatman(){chapter(3,'舟子的喃喃自語');world.setAtShore();world.guestPose='sit';world.setView('boatman',2);dialogue('舟子','莫說相公痴，更有痴似相公者。','du',{note:'及下船，舟子喃喃曰——',delay:1500,button:'回想「獨往」'});},
 du(){chapter(3,'同行與同好');quiz({id:'du',kicker:'回看前文留下的線索',question:'既然「獨往湖心亭看雪」，為什麼又有舟子同行？',quote:'舟中人兩三粒。',options:['「獨」表示船上始終只有張岱，後文才臨時增加人物。','「獨」著重獨自出遊賞雪；舟子操舟同行，卻未必共享他的雅興。','「獨」表示湖上沒有其他賞雪者，亭中客人一定比張岱晚到。'],answer:1,feedback:'同行的人，不一定是同好。「舟中人兩三粒」已顯示船上不只一人；「獨」突出了張岱獨自賞雪的情趣，亭中相遇才使這份雅興得到共鳴。',hint:'船夫的工作是操舟；「莫說相公痴」也顯示他與張岱看待賞雪的角度不同。',next:'evidence'});},
 evidence(){chapter(3,'為「痴」找出證據');selectsCard({id:'chi',kicker:'從人物行動找證據',question:'哪些原文最能支持張岱與金陵客對賞雪的投入？',fields:[{label:'張岱的「痴」',options:['問其姓氏。','是金陵人客此。','更定矣……獨往湖心亭看雪。'],answer:2},{label:'金陵客的「痴」',options:['有兩人鋪氈對坐，一童子燒酒，爐正沸。','天與雲、與山、與水，上下一白。','及下船，舟子喃喃曰。'],answer:0}],feedback:'張岱入夜後仍特地乘舟賞雪；金陵客在他抵達前已備好氈毯、爐火，於亭中賞雪。「痴」呈現他們醉心雪景、不同於一般人的雅興。',hint:'找出「什麼時候仍去賞雪」以及「為賞雪做了哪些準備」，比籍貫或一般景物更直接。',next:'feelings'});},
 feelings(){chapter(3,'相逢之喜，惜別之情');selectsCard({id:'feelings',kicker:'支持一種有依據的情感解讀',question:'若認為這場偶遇「既欣喜，也可能悵惘」，哪些配對最有依據？',quote:'「悵惘」是進一步解讀；原文未交代他們是否重逢。',fields:[{label:'① 相遇時的心情與理由',options:['戒備：客人怕陌生人靠近。','驚喜：意外遇見能共同欣賞雪景的人。','憤怒：有人比張岱更早到亭中。'],answer:1},{label:'② 告別後可能的心情與理由',options:['悵惘：同好也是異鄉客，相聚短暫，不知何時再會。','後悔：原文明說此行十分無趣。','安心：原文已約定隔日再聚。'],answer:0},{label:'③ 支持「相聚短暫、客居異鄉」的原文',options:['毳衣、爐火。','天與雲、與山、與水。','「而別」與「是金陵人客此」'],answer:2}],feedback:'因偶遇賞雪同好而驚喜；想到對方客居此地、相聚短暫，也可能產生惜別的悵惘，可理解為不知何時再會。',hint:'用「大喜」支持驚喜，用「而別」「客此」支持短暫與漂泊；保留「可能」的解讀空間。',next:'painting'});},
 painting(){chapter(4,'天地，重新成為幾筆');world.setView('finalWide',4);world.pose='sit';caption('一痕、一點、一芥、兩三粒。');dialogue('張岱・心聲','這一湖雪色，這一場偶遇，\n就留在畫裡。',()=>{paintingURL=world.capturePainting();go('galleryRead');},{type:'依文意改寫',delay:4500,note:'你的筆跡，與你走過的雪湖，一起留在畫中。',button:'收卷成畫'});},
 galleryRead(){chapter(4,'劉墉眼中的西湖之美');if(!paintingURL){world.setView('finalWide',0);world.update(0,0,input);paintingURL=world.capturePainting();}world.setView('gallery',3.8);dialogue('劉墉',LIU_QUOTE,'lakeBeauty',{type:'〈畫說湖心亭看雪〉節錄',delay:4000,note:'由晴、雨、夜、雪，一步步讀出作者最偏愛的美景。',button:'讀懂西湖之美'});},
 lakeBeauty(){chapter(4,'讀出賞景的次序');if(!paintingURL){world.setView('finalWide',0);world.update(0,0,input);paintingURL=world.capturePainting();world.setView('gallery',0);}quiz({id:'lakeBeauty',kicker:'劉墉・畫說湖心亭看雪',question:'根據文本，劉墉認為西湖最美的是哪一種景致？',quote:LIU_QUOTE,options:['晴天的西湖','月中之雪、湖心亭看雪','雨天的西湖','沒有雪的夜景'],answer:1,feedback:'作者用「不如」層層比較，最後落在「月中之雪、湖心亭看雪」：兼有月與雪的湖心亭景致最令他醉心。',hint:'每一個「不如」後面的景致，都比前面的更得作者喜愛。留意最後的比較。',next:'ending'});},
 ending(){chapter(4,'劉墉・畫前靜賞');state.completed=true;state.completedAt??=new Date().toISOString();save();if(!paintingURL){world.setView('finalWide',0);world.update(0,0,input);paintingURL=world.capturePainting();}world.setView('gallery',3.8);caption('劉墉　靜賞雪意');later(()=>{caption('');panel('<div class="seal">雪</div><div class="panel-kicker">入畫行舟 · 閱讀完成</div><h2>你曾在這幅畫裡。</h2><p class="mini-note">畫下幾筆，走過一湖雪色。<br>也在偶然的相逢裡，讀見知己的難得。</p><p class="complete-counter">已收下 '+state.notes.length+' 則閱讀發現</p>'+gradingOverview()+'<label class="certificate-label" for="studentName">請填寫真實姓名，為畫作落款</label><input id="studentName" type="text" autocomplete="name" maxlength="30" placeholder="真實姓名" value="'+esc(state.studentName||'')+'"><p id="certificateHint" class="mini-note" aria-live="polite">填好姓名後，即可收藏具名畫作與過關證書。</p><div class="ending-actions"><a class="download" id="downloadPainting" aria-disabled="true">填寫姓名後收藏</a><button class="quiet" id="previewCertificate" disabled>預覽過關證書</button><button class="quiet" id="gradeReportBtn">通關作答紀錄</button><button class="quiet" id="endingJournal">翻閱手札</button><button class="quiet" id="replayBtn">重新啟卷</button></div>');$('#taskPanel').classList.add('ending-panel');setupCertificate();$('#gradeReportBtn').onclick=openGradeReport;$('#endingJournal').onclick=openJournal;$('#replayBtn').onclick=confirmRestart;},4200);}

};

function showGuestSpeech(text,speaker='？？？'){
 const bubble=$('#guestSpeech');bubble.querySelector('p').textContent=text;bubble.querySelector('small').textContent=speaker;bubble.hidden=false;
 speechUI=()=>{const p=world.guestSpeechAnchor();bubble.style.left=Math.max(180,Math.min(innerWidth-180,p.x))+'px';bubble.style.top=Math.max(165,p.y)+'px';};speechUI();
}

function setupCertificate(){
 const field=$('#studentName'),link=$('#downloadPainting'),preview=$('#previewCertificate');let version=0,url=null;const certificateEpoch=epoch;
 const refresh=async()=>{
  const name=field.value.trim(),ticket=++version;state.studentName=name;save();url=null;link.removeAttribute('href');link.removeAttribute('download');link.setAttribute('aria-disabled','true');preview.disabled=true;
  if(!name){link.textContent='填寫姓名後收藏';$('#certificateHint').textContent='請填寫真實姓名，再為畫作落款。';return;}
  link.textContent='收藏'+name+'的畫';$('#certificateHint').textContent='正在為畫作落款……';
  try{
   const image=new Image();image.src=paintingURL;await image.decode();if(ticket!==version||certificateEpoch!==epoch)return;
   const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1310;const ctx=canvas.getContext('2d');ctx.fillStyle='#f3efe2';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,1600,1000);
   ctx.strokeStyle='#a9b0a1';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(100,1020);ctx.lineTo(1500,1020);ctx.stroke();ctx.fillStyle='#304d4d';ctx.font='32px "PMingLiU",serif';ctx.fillText('湖心亭看雪 · 入畫行舟過關證書',100,1076);
   ctx.font='42px "Microsoft JhengHei",sans-serif';ctx.fillText(name+'的畫',100,1142,1370);
   const result=assessmentSummary(state);ctx.font='30px "Microsoft JhengHei",sans-serif';ctx.fillStyle='#304d4d';
   ctx.fillText('完成 '+result.solved+'／'+result.total+' 題　　答錯 '+result.wrongTotal+' 次',100,1208);
   const date=new Date(state.completedAt);ctx.font='24px "Microsoft JhengHei",sans-serif';ctx.fillStyle='#5a6f66';ctx.fillText(date.getFullYear()+' 年 '+(date.getMonth()+1)+' 月 '+date.getDate()+' 日',100,1260);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(ticket!==version||certificateEpoch!==epoch)return;if(!blob)throw new Error('PNG export unavailable');if(certificateObjectURL)URL.revokeObjectURL(certificateObjectURL);url=URL.createObjectURL(blob);certificateObjectURL=url;link.href=url;link.download='湖心亭看雪_'+name.replace(/[\\/:*?"<>|]/g,'_')+'_過關證書.png';link.setAttribute('aria-disabled','false');preview.disabled=false;$('#certificateHint').textContent='證書附有姓名、完成題數與答錯次數，可收藏後交給老師評分。';
  }catch{if(ticket===version)$('#certificateHint').textContent='畫作暫時無法輸出，請稍後重新輸入姓名。';}
 };
 field.addEventListener('input',refresh);link.onclick=e=>{if(!url){e.preventDefault();field.focus();}};preview.onclick=()=>{if(url)modal('過關證書預覽','<img class="certificate-preview" alt="'+esc(state.studentName)+'的湖心亭看雪過關證書" src="'+url+'"><p class="mini-note">關閉預覽後，可點「收藏'+esc(state.studentName)+'的畫」下載；平板也可長按圖片儲存。</p>');};refresh();
}

function go(id){if(!handlers[id]){console.error('Unknown story node',id);return;}clearUI();state.node=id;nodeStarted=performance.now()/1000;save();handlers[id]();}
function playDrink(count,next){chapter(2,`亭中共飲・第${'一二三'[count-1]}杯`);world.setAtPavilion();world.landZhang.userData.seated=true;world.pose='drink';world.setView('firstDrink',.9);world.guestPose='cupSit';world.drinkPhase=0;caption(`第${'一二三'[count-1]}杯`);animation=t=>{world.drinkPhase=Math.min(1,t/2.8);};later(()=>{world.pose='sit';caption('');dialogue('張岱',count===3?'余強飲三大白而別。':'雪夜偶遇，同賞一湖雪色。',next,{type:count===3?'課文原文':'情境過場',button:count===3?'起身告辭':'繼續讀這場相遇'});},3100);}

const ink=$('#inkCanvas');let c=ink.getContext('2d');
function setupInk(){ink.width=1200;ink.height=680;}
function paperBase(){c.fillStyle='#eaeade';c.fillRect(0,0,1200,680);const gr=c.createLinearGradient(0,0,0,680);gr.addColorStop(0,'#dce3de');gr.addColorStop(.45,'#f2f0e4');gr.addColorStop(1,'#e1e5de');c.fillStyle=gr;c.fillRect(0,0,1200,680);c.save();c.globalAlpha=.15;c.fillStyle='#7f9795';c.beginPath();c.moveTo(0,220);for(let x=0;x<=1200;x+=10)c.lineTo(x,160+Math.sin(x*.008)*40+Math.sin(x*.02)*14);c.lineTo(1200,300);c.lineTo(0,300);c.fill();c.restore();for(let i=0;i<80;i++){c.fillStyle=`rgba(120,120,90,${.008+(i%3)*.003})`;c.fillRect(i*17%1200,0,1,680);}}
function normalized(e){const r=ink.getBoundingClientRect();const p={x:Math.max(.02,Math.min(.98,(e.clientX-r.left)/r.width)),y:Math.max(.03,Math.min(.97,(e.clientY-r.top)/r.height)),t:Math.round(performance.now())};if(e.pointerType==='pen'&&e.pressure>0)p.p=e.pressure;return p;}
function strokeLine(points,width=3){paintInkStroke(c,points,{width:width*2.6,scaleX:1200,scaleY:680});}
function dot(p,r=4){paintInkDot(c,p,{radius:r*1.35,scaleX:1200,scaleY:680});}
function startWash(){
 $('#drawingPanel').hidden=false;$('#drawTitle').textContent='暈染・上下一白';$('#drawSteps').innerHTML='<span class="active">白</span>';$('#drawHint').textContent='用手指或滑鼠大筆暈染，讓天地山水的界線慢慢消失。';$('#drawNext').textContent='留住這片白';$('#drawNext').disabled=true;setupInk();paperBase();const overlay=document.createElement('canvas');overlay.width=1200;overlay.height=680;const oc=overlay.getContext('2d');oc.drawImage(ink,0,0);oc.fillStyle='#657f80';oc.globalAlpha=.25;oc.fillRect(0,330,1200,350);oc.globalAlpha=1;let down=false,last=null,coverage=new Set(),strokes=state.washStrokes||[],currentStroke=null;
 const render=()=>{c.fillStyle='#efefe5';c.fillRect(0,0,1200,680);c.drawImage(overlay,0,0);};render();
 const paint=p=>{washPaper(oc,last||p,p);for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++){let xx=Math.floor(p.x*20)+x,yy=Math.floor(p.y*12)+y;if(xx>=0&&xx<20&&yy>=0&&yy<12)coverage.add(xx+yy*20);}last=p;render();const amount=coverage.size/240;world.scene.fog.density=.0125+amount*.005;$('#drawNext').disabled=amount<.35;if(amount>=.35)$('#drawHint').textContent='天、雲、山、水，漸漸連成一片。可以再暈染，也可以落下四影。';};
 const pd=e=>{e.preventDefault();ink.setPointerCapture(e.pointerId);down=true;last=null;currentStroke=[];strokes.push(currentStroke);const p=normalized(e);currentStroke.push(p);paint(p);},pm=e=>{if(down){const p=normalized(e);currentStroke.push(p);paint(p);}},pu=()=>{down=false;last=null;state.washStrokes=strokes;save();}; for(const st of strokes){last=null;for(const p of st)paint(p);}last=null;ink.addEventListener('pointerdown',pd);ink.addEventListener('pointermove',pm);ink.addEventListener('pointerup',pu);ink.addEventListener('pointercancel',pu);$('#drawUndo').onclick=()=>{state.washStrokes=[];save();go('wash');};$('#drawNext').onclick=()=>{note('wash','「上下一白」用精鍊文字模糊天地山水的界線，呈現雪湖蒼茫、渾然一體的景象。');go('draw');};drawCleanup=()=>{ink.removeEventListener('pointerdown',pd);ink.removeEventListener('pointermove',pm);ink.removeEventListener('pointerup',pu);ink.removeEventListener('pointercancel',pu);};
}
function startDrawing(){
 $('#drawingPanel').hidden=false;setupInk();let step=Math.max(0,Math.min(3,state.drawStep||0)),layers=state.layers.map(a=>a.map(st=>st.map(p=>({...p}))));const titles=['長堤一痕','湖心亭一點','余舟一芥','舟中人兩三粒'],hints=['輕拉一道細長墨痕。慢筆較濃，快筆較細，筆鋒由你決定。','在畫面上半部點下一點，決定你稍後要去的亭子位置。','在畫面下半部，用一兩筆畫出小舟。你的筆跡會留在船上。','在舟旁點下三粒人影，讓自己也成為畫中的一部分。'];let down=false,current=null;
 const valid=()=>{const a=layers[step];if(step===0||step===2)return a.some(st=>st.length>1&&Math.hypot(st.at(-1).x-st[0].x,st.at(-1).y-st[0].y)>.015);if(step===1)return a.length===1;return a.length===3;};
 const render=()=>{paperBase();for(let s=0;s<4;s++)for(const st of layers[s]){if(s===1)dot(st[0],6);else if(s===3)dot(st[0],3);else strokeLine(st,s===0?3.2:2.8);}if(step===1||step===2){c.save();c.strokeStyle='#9ba99455';c.setLineDash([8,12]);c.beginPath();c.moveTo(30,680*.55);c.lineTo(1170,680*.55);c.stroke();c.fillStyle='#81928488';c.font='18px sans-serif';c.fillText(step===1?'在這條線上方點亭':'在這條線下方畫舟',30,680*.55+(step===1?-15:28));c.restore();}$('#drawNext').disabled=!valid();};
 const show=()=>{$('#drawTitle').textContent=titles[step];$('#drawHint').textContent=hints[step];$('#drawSteps').innerHTML=['痕','點','芥','粒'].map((t,i)=>`<span class="${i===step?'active':i<step?'done':''}">${t}</span>`).join('');$('#drawNext').textContent=step===3?'讓畫卷展開':'落筆完成';render();};
 const pd=e=>{e.preventDefault();const p=normalized(e);if(step===1&&p.y>.55){toast('亭子先落在遠景，點在虛線上方。');return;}if(step===2&&p.y<.55){toast('小舟先落在近景，畫在虛線下方。');return;}ink.setPointerCapture(e.pointerId);down=true;if(step===1){layers[1]=[[p]];current=null;}else if(step===3){if(layers[3].length>=3){toast('三粒人影已備齊，可以讓畫卷展開。');down=false;return;}layers[3].push([p]);current=null;}else{current=[p];layers[step].push(current);}render();};
 const pm=e=>{if(down&&current){const p=normalized(e);if(Math.hypot(p.x-current.at(-1).x,p.y-current.at(-1).y)>.002)current.push(p);render();}};const pu=()=>{down=false;current=null;state.layers=layers;state.drawStep=step;save();render();};ink.addEventListener('pointerdown',pd);ink.addEventListener('pointermove',pm);ink.addEventListener('pointerup',pu);ink.addEventListener('pointercancel',pu);$('#drawUndo').onclick=()=>{layers[step]=[];state.layers=layers;state.drawStep=step;save();render();};$('#drawNext').onclick=()=>{if(!valid())return;if(step<3){step++;state.layers=layers;state.drawStep=step;save();if(step===1&&!state.notes.some(n=>n.id==='sudi'))go('dikeQuiz');else show();}else{state.layers=layers;state.boatPosition=null;state.wideDone=false;save();note('fourShadows','「痕、點、芥、粒」把堤、亭、舟、人化為簡潔的視覺符號；構圖可不同，重點是微小影子與廣闊留白的關係。');go('enter');}};drawCleanup=()=>{ink.removeEventListener('pointerdown',pd);ink.removeEventListener('pointermove',pm);ink.removeEventListener('pointerup',pu);ink.removeEventListener('pointercancel',pu);};show();
}

function modal(title,body){paused=true;world.guided=false;keys.clear();joy={x:0,y:0};$('#modalTitle').textContent=title;$('#modalBody').innerHTML=body;$('#modal').hidden=false;$('#modalClose').focus();}
function closeModal(){$('#modal').hidden=true;paused=false;$('#journalBtn').focus();}
function openJournal(){modal('雪夜手札',`<p class="mini-note">張岱〈湖心亭看雪〉原文四段。你的閱讀發現會留在卷末。</p>${ORIGINAL.map((t,i)=>`<h3>第${'一二三四'[i]}段</h3><p class="original">${esc(t)}</p>`).join('')}<div class="notes"><h3>我的閱讀發現 · ${state.notes.length} 則</h3>${state.notes.length?state.notes.map(n=>`<p>${esc(n.text)}</p>`).join(''):'<p>繼續旅程，把發現收進手札。</p>'}</div><p class="mini-note">遊戲中的「心聲」與情境過場為依文意改寫；「悵惘」是有文本依據的可能解讀。結尾劉墉為致意性角色造型，非肖像復刻。</p><a class="quiet" href="./assets/original.txt" download>下載原文與注釋</a>`);}
function confirmRestart(){modal('重新啟卷',`<p>要從西湖初雪重新開始嗎？這會重置此瀏覽器中的旅程進度。你可以先關閉此視窗，收藏完成的畫。</p><button class="primary" id="confirmRestart">從頭開始新旅程</button><button class="quiet" id="cancelRestart">保留這次旅程</button>`);$('#cancelRestart').onclick=closeModal;$('#confirmRestart').onclick=()=>{closeModal();discardSave=true;try{localStorage.removeItem(KEY);}catch{}location.reload();};}
$('#staminaHUD').onclick=()=>{const status=energyStatus(state);modal('雪夜體力',gradingOverview()+'<p>體力上限5格，每次答錯扣1格。答錯後先讀提示，2秒後再試。體力歸零需休息30秒，恢復2格才可繼續作答；等待時間會存檔。重答後答對即可通關。</p><p>目前體力：'+status.stamina+'／5。</p>');};
$('#saveBtn').onclick=()=>{save();toast('已儲存目前旅程；下次可從入口續讀。');};
$('#audioBtn').onclick=()=>{soundInit();setMuted(!state.muted);};$('#journalBtn').onclick=openJournal;$('#modalClose').onclick=closeModal;$('#modal').addEventListener('click',e=>{if(e.target===$('#modal'))closeModal();});$('#helpBtn').onclick=()=>{modal('如何入畫',`<h3>閱讀與作答</h3><p>點「繼續」推進對話。題目採點選，選錯會有紅色提示並扣1格體力；2秒後可重試。體力用完需休息30秒，恢復2格再繼續。重答後答對即可通關。所有主要互動都能用滑鼠或手指完成。</p><h3>作畫</h3><p>依序暈染雪景，再畫長堤、點亭子、畫小舟、點下三粒人影。可重畫當前的一筆。亭子的位置會影響行舟的目的地。</p><h3>行舟</h3><p>電腦：W／↑ 划槳，A、D／左右鍵轉舵，S／↓ 煞船。平板：左下搖桿前推划船、左右轉舵。拖曳景物轉頭。也可點「循亭而行」，邊看景邊前往湖心亭；半程會自動停舟俯瞰並出題。返航時可點「循岸而行」。</p><h3>存檔與聲音</h3><p>旅程會自動儲存在此瀏覽器。重新開啟時可續讀；清除瀏覽資料會移除進度。建議開啟聲音，聽鳥聲漸漸消失。</p><button class="quiet" id="restartFromHelp">重新啟卷</button>`);$('#restartFromHelp').onclick=confirmRestart;};
window.addEventListener('keydown',e=>{if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName))return;if(['w','a','s','d','W','A','S','D','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)){if(world?.sailing&&!paused){e.preventDefault();keys.add(e.key.toLowerCase());if(e.key.toLowerCase()==='w'||e.key==='ArrowUp')world.guided=false;}else if(e.key===' '&&!$('#dialogue').hidden&&!$('#nextBtn').disabled&&$('#modal').hidden){e.preventDefault();$('#nextBtn').click();}}if(e.key==='Escape'&&!$('#modal').hidden)closeModal();});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{keys.clear();joy={x:0,y:0};if(world)world.guided=false;});
let viewDrag=null;$('#world').addEventListener('pointerdown',e=>{if(world?.sailing&&!paused){viewDrag={x:e.clientX,y:e.clientY,id:e.pointerId};$('#world').setPointerCapture(e.pointerId);}});$('#world').addEventListener('pointermove',e=>{if(viewDrag&&e.pointerId===viewDrag.id){world.lookYaw=Math.max(-1.6,Math.min(1.6,world.lookYaw-(e.clientX-viewDrag.x)*.004));world.lookPitch=Math.max(-.4,Math.min(.6,world.lookPitch+(e.clientY-viewDrag.y)*.003));viewDrag.x=e.clientX;viewDrag.y=e.clientY;}});$('#world').addEventListener('pointerup',()=>viewDrag=null);$('#world').addEventListener('pointercancel',()=>viewDrag=null);
const joystick=$('#joystick');let joyPointer=null;function setJoy(e){const r=joystick.getBoundingClientRect(),max=r.width*.36;joy.x=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width/2)/max));joy.y=Math.max(-1,Math.min(1,(e.clientY-r.top-r.height/2)/max));$('#joyKnob').style.transform=`translate(${joy.x*max}px,${joy.y*max}px)`;world.guided=false;$('#sailGuide').textContent=world.returning?'循岸而行':'循亭而行';}joystick.addEventListener('pointerdown',e=>{e.preventDefault();joyPointer=e.pointerId;joystick.setPointerCapture(e.pointerId);setJoy(e);});joystick.addEventListener('pointermove',e=>{if(e.pointerId===joyPointer)setJoy(e);});function resetJoy(){joyPointer=null;joy={x:0,y:0};$('#joyKnob').style.transform='';}joystick.addEventListener('pointerup',resetJoy);joystick.addEventListener('pointercancel',resetJoy);
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();resetJoy();save();bird.pause();music.pause();waterSound.pause();if(waterGain)waterGain.gain.value=0;if(windGain)windGain.gain.value=0;}else{if(waterGain)waterGain.gain.value=0;if(windGain)windGain.gain.value=state.muted?0:.035;if(birdLevel>.01)bird.play().catch(()=>{});if(musicStarted){startMusic();if(waterSound.paused)waterSound.play().catch(()=>{});}}});window.addEventListener('pagehide',()=>{music.pause();waterSound.pause();if(waterGain)waterGain.gain.value=0;save();});

async function init(){
 try{world=new SnowWorld($('#world'));$('#loading').hidden=true;$('#game').hidden=false;if(saved?.node&&handlers[saved.node])$('#resumeBtn').hidden=false;const begin=resume=>{state=resume?{...fresh(),...saved}:fresh();ensureAssessment(state);$('#titleScreen').hidden=true;$('#hud').hidden=false;soundInit();setMuted(state.muted);world.setSnow(state.node==='arrival'?.18:1);world.setNight(state.node==='arrival'?0:1);if(state.layers?.some(a=>a.length))world.applyDrawing(state.layers);if(state.boatPosition&&['wide','scale','sail'].includes(state.node))world.boat.position.set(...state.boatPosition);world.setGear(state.gear);if(['pavilion','pavilionThought','zhan','greet','invite','seat','seated','white','drink1','qiang','drink2','whyDrink','drink3','identity','guestKe','farewell','partingThought','boarding'].includes(state.node)){world.setAtPavilion();world.setView('greet',0);}else if(['landing','boatman','du','evidence','feelings','painting','ending'].includes(state.node)){world.setAtShore();world.setView('boatman',0);}go(state.node);};$('#startBtn').onclick=()=>begin(false);$('#resumeBtn').onclick=()=>begin(true);
  let last=performance.now()/1000;const tick=()=>{const now=performance.now()/1000,dt=Math.min(.05,now-last);last=now;if(!document.hidden){if(animation&&!paused)animation(now-nodeStarted);input.forward=paused?0:((keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)-joy.y);input.turn=paused?0:((keys.has('a')||keys.has('arrowleft')?1:0)-(keys.has('d')||keys.has('arrowright')?1:0)-joy.x);bird.volume=Math.max(0,Math.min(1,birdLevel));world.update(dt,now,input);updateWaterSound(now);if(wardrobeUI)wardrobeUI();if(speechUI)speechUI();refreshAssessmentUI();}requestAnimationFrame(tick);};requestAnimationFrame(tick);setInterval(()=>{if(world.sailing)save();},2500);
 }catch(error){console.error(error);$('#loading').innerHTML='<span class="seal">雪</span><p>雪景暫時無法展開</p><small>請使用支援 WebGL 的瀏覽器，開啟硬體加速後重新載入。</small><button class="quiet" onclick="location.reload()">重新載入</button>';}
}
init();
