import {INSTRUMENTS,solve,LEVELS,noteName} from './engine.js';
import {drawFinger,drawStaff,STRING_COLORS} from './visuals.js';
import {AudioPreview,saveBank,readBank,clearBank} from './audio.js';
import {DEFAULT_VOLUME_DB,normalizeVolumeDb,restoreVolumeDb,dbToGain,volumeText} from './volume.js';
const $=id=>document.getElementById(id);
const defaults={instrument:'violin',flats:false,octave:0,clef:'auto',volumeDb:DEFAULT_VOLUME_DB,volumeUnit:'db',velocity:127,strum:20,audition:true,midiMode:'latch',device:'',theme:'light',playMode:'sim',mapping:{}};
let prefs={...defaults};let persisted;
try{persisted=JSON.parse(localStorage.getItem('svg-prefs-v1')||'null');if(persisted)prefs={...prefs,...persisted}}catch{}
if(!INSTRUMENTS[prefs.instrument])prefs.instrument='violin';
prefs.volumeDb=restoreVolumeDb(persisted);delete prefs.volume;
prefs.volumeUnit=prefs.volumeUnit==='percent'?'percent':'db';
const audio=new AudioPreview();audio.setVolume(dbToGain(prefs.volumeDb));audio.mapping=prefs.mapping||{};
let manual=Array.isArray(persisted?.notes)?persisted.notes.filter(n=>Number.isInteger(n)&&n>=0&&n<=127):[55,62,71];
let held=new Map(),history=[],future=[],candidateIndex=0,result,solution,guideCache=new Map(),rangeShift=0,midiAccess=null,noticeTimer=null,savedBank=null,loadPromise=null;
function store(){try{localStorage.setItem('svg-prefs-v1',JSON.stringify({...prefs,notes:manual,mapping:audio.mapping}))}catch{}}
function flash(message){$('notice').textContent=message;$('notice').classList.add('visible');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').classList.remove('visible'),4400)}
const pitches=()=>[...new Set([...manual,...(prefs.midiMode==='hold'?[...held.values()]:[])])].sort((a,b)=>a-b);
const name=n=>noteName(n,prefs.flats,prefs.octave);
function setManual(next,{remember=true}={}){
 next=[...new Set(next)].sort((a,b)=>a-b);if(JSON.stringify(next)===JSON.stringify(manual))return;
 if(remember){history.push([...manual]);if(history.length>80)history.shift();future=[]}
 manual=next;candidateIndex=0;store();render();
}
function toggle(n,velocity=prefs.velocity){
 const next=manual.includes(n)?manual.filter(p=>p!==n):[...manual,n];
 if(prefs.audition)preview([n],velocity);
 setManual(next);
}
function undo(){if(!history.length)return;future.push([...manual]);manual=history.pop();candidateIndex=0;store();render()}
function redo(){if(!future.length)return;history.push([...manual]);manual=future.pop();candidateIndex=0;store();render()}
function clear(){held.clear();setManual([]);candidateIndex=0;audio.stop();render()}
function setInstrument(inst){if(inst===prefs.instrument)return;prefs.instrument=inst;candidateIndex=0;rangeShift=0;audio.stop();store();render()}
function selectShape(delta){if(!result.solutions.length)return;candidateIndex=(candidateIndex+delta+result.solutions.length)%result.solutions.length;render(false)}
let bankReadPromise, meterFrame=0, meterPeak=0, meterUntil=0, meterTitle='';
function updateAudioState(){
 $('audioState').textContent='Audio: '+(audio.ctx?.state||'not started');
}
audio.onStateChange=updateAudioState;
function setAudioMessage(message){$('audioMessage').textContent=message;updateAudioState()}
function meter(title,duration=1200){
 meterTitle=title;meterPeak=0;meterUntil=performance.now()+duration;
 cancelAnimationFrame(meterFrame);
 const tick=()=>{
  meterPeak=Math.max(meterPeak,audio.getPeak());
  const db=meterPeak>0?20*Math.log10(meterPeak):-Infinity;
  $('audioMeter').value=Math.max(0,Math.min(60,db+60));
  $('audioPeak').textContent=Number.isFinite(db)?db.toFixed(1)+' dBFS':'−∞ dBFS';
  if(performance.now()<meterUntil){meterFrame=requestAnimationFrame(tick);return}
  setAudioMessage(meterTitle+(meterPeak>.0001?' · 信号出力あり':dbToGain(prefs.volumeDb)===0?' · ミュート中':' · 信号なし（音量・プリセット・音声許可をご確認ください）'));
 };
 setAudioMessage(title+' · Playing…');meterFrame=requestAnimationFrame(tick);
}
async function ensureSavedBank(){
 if(bankReadPromise)await bankReadPromise;
 if(loadPromise)return loadPromise;
 if(!savedBank||audio.synth)return;
 loadPromise=audio.load(savedBank).then(()=>updateBankUI()).finally(()=>loadPromise=null);
 return loadPromise;
}
async function preview(ns,velocity=prefs.velocity,interval=0,options={}){
 const instrument=prefs.instrument,forceTone=!!options.forceTone;
 try{
  await audio.ensure();
  if(!forceTone)await ensureSavedBank();
  if(options.requireSF&&!audio.synth)throw new Error('SoundFontを設定してください。');
  const label=forceTone||!audio.synth?'Test tone':audio.presetName(audio.presets[audio.mapping[instrument]??0]);
  meter(label,Math.max(1200,interval*(ns.length-1)+1000));
  await audio.play(ns,{instrument,velocity,interval,forceTone});
 }catch(e){
  cancelAnimationFrame(meterFrame);setAudioMessage('試聴できません：'+e.message);
  flash('試聴できません：'+e.message);
 }
}
function testPreview(forceTone){
 const n={violin:69,viola:55,cello:50}[prefs.instrument];
 audio.stop();preview([n],prefs.velocity,0,{forceTone,requireSF:!forceTone});
}
function playChord(){
 const ps=pitches();if(!ps.length)return;
 // Strum follows physical string order when a solution exists.
 const order=solution?.shape.map(a=>a.p)||ps;
 audio.stop();preview(prefs.playMode==='strum'?order:ps,prefs.velocity,prefs.playMode==='strum'?prefs.strum:0);
}
function render(recalculate=true){
 const cfg=INSTRUMENTS[prefs.instrument],ns=pitches();
 if(recalculate||!result){result=solve(ns,prefs.instrument);guideCache.clear()}
 candidateIndex=Math.max(0,Math.min(candidateIndex,result.solutions.length-1));solution=result.solutions[candidateIndex]||null;
 for(const b of document.querySelectorAll('[data-inst]')){const active=b.dataset.inst===prefs.instrument;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))}
 $('clef').value=prefs.clef;$('accidental').textContent=prefs.flats?'♭':'♯';$('accidental').title='音名の異名同音表記を切り替え';
 $('playMode').value=prefs.playMode;
 $('noteCount').textContent=ns.length+' / 4 notes';$('noteCount').style.color=ns.length>4?'var(--impossible)':'';
 $('fretMeta').textContent=cfg.name;
 $('openStat').textContent=solution?solution.opens+' / 4':'—';
 $('spanStat').textContent=solution?solution.span+' st':'—';
 $('posStat').textContent=solution?(solution.max?('+'+solution.min+(solution.max!==solution.min?'–'+solution.max:'')+' st'):'Open'):'—';
 const level=solution?.level||result.level;
 $('resultBadge').className='result-badge '+level;$('resultBadge').textContent=LEVELS[level].name;
 $('resultReason').textContent=solution?.reason||result.reason;
 if(solution&&!solution.verified)$('resultReason').textContent+='（運指要確認）';
 $('candidate').textContent=solution?(candidateIndex+1)+' / '+result.solutions.length:'— / —';
 $('prev').disabled=result.solutions.length<2;$('next').disabled=result.solutions.length<2;$('play').disabled=!ns.length;$('undo').disabled=!history.length;$('redo').disabled=!future.length;$('clear').disabled=!ns.length;
 $('finger').setAttribute('aria-label',solution?solution.shape.map(a=>cfg.strings[a.s]+'線 '+name(a.p)+' 押弦位置 '+a.d).join('、'):'運指候補なし');
 $('staff').setAttribute('aria-label',ns.length?ns.map(name).join('、'):'選択音なし');
 const chips=$('noteChips');chips.replaceChildren();for(const n of ns){const chip=document.createElement('span');chip.className='note-chip';const a=solution?.shape.find(a=>a.p===n);if(a){const dot=document.createElement('i');dot.style.background=STRING_COLORS[a.s];chip.append(dot)}chip.append(document.createTextNode(name(n)));chips.append(chip)}
 if(!ns.length){const x=document.createElement('span');x.className='muted';x.textContent='—';chips.append(x)}
 const sc=$('stringCards');sc.replaceChildren();
 for(let s=0;s<4;s++){
  const a=solution?.shape.find(v=>v.s===s),card=document.createElement('div');card.className='string-card';
  const title=document.createElement('span');title.className='string-title';title.textContent=['IV','III','II','I'][s]+' · '+cfg.strings[s];
  const strong=document.createElement('strong');strong.textContent=a?name(a.p):'—';if(a)strong.style.color=STRING_COLORS[s];
  const small=document.createElement('small');small.textContent=!a?'Unused':a.d===0?'Open · 0':'+'+a.d+' st';
  card.append(title,strong,small);sc.append(card)
 }
 drawCanvases();renderKeyboard();
}
function drawCanvases(){
 drawFinger($('finger'),prefs.instrument,solution,prefs.flats,prefs.octave);
 drawStaff($('staff'),pitches(),prefs.instrument,solution,prefs.flats,prefs.clef)
}
function keyRange(){
 const cfg=INSTRUMENTS[prefs.instrument];let low=Math.max(0,cfg.low+rangeShift*12),high=Math.min(127,cfg.high+rangeShift*12);
 if(rangeShift===0){const ps=pitches();if(ps.length){low=Math.max(0,Math.min(low,Math.floor(ps[0]/12)*12));high=Math.min(127,Math.max(high,Math.floor(ps.at(-1)/12)*12+11))}}
 return {low,high};
}
const blackPC=new Set([1,3,6,8,10]);
function guideFor(n,ns){if(ns.includes(n))return {level:'selected',reason:'選択済み。クリックで解除します。'};if(!guideCache.has(n))guideCache.set(n,solve([...ns,n],prefs.instrument,true));return guideCache.get(n)}
function renderKeyboard(){
 const ns=pitches(),{low,high}=keyRange();const container=$('keyboard');
 $('keyRange').textContent=name(low)+'–'+name(high);
 $('octDown').disabled=low<=0;$('octUp').disabled=high>=127;
 const notes=Array.from({length:high-low+1},(_,i)=>low+i),whites=notes.filter(n=>!blackPC.has(n%12));
 container.style.minWidth=Math.max(480,whites.length*19)+'px';
 const whiteIndex=new Map(whites.map((n,i)=>[n,i])), unit=100/whites.length, fragment=document.createDocumentFragment();
 const focused=document.activeElement?.dataset?.pitch;
 for(const n of notes){
  const black=blackPC.has(n%12);const button=document.createElement('button');button.className='key '+(black?'black':'white');button.dataset.pitch=n;
  const g=guideFor(n,ns),level=g.level==='empty'?'easy':g.level;button.classList.add(level);
  const color=level==='selected'?'#4088b2':LEVELS[level]?.color||'#8b94a0';button.style.setProperty('--key-color',color);
  if(black){
   const prev=whites.filter(p=>p<n).length;button.style.left=(prev*unit-unit*.32)+'%';button.style.width=(unit*.64)+'%';
  }else{button.style.left=(whiteIndex.get(n)*unit)+'%';button.style.width=unit+'%'}
  button.type='button';button.setAttribute('aria-label',name(n)+' '+(level==='selected'?'Selected':LEVELS[level]?.name||level));button.setAttribute('aria-pressed',String(ns.includes(n)));
  button.title=name(n)+' — '+(level==='selected'?'Selected':LEVELS[level]?.name||level)+': '+g.reason;
  const bar=document.createElement('span');bar.className='guide-bar';button.append(bar);
  const nameEl=document.createElement('span');nameEl.className='key-name';nameEl.textContent=black?(ns.includes(n)?name(n):''):n%12===0||ns.includes(n)?name(n):name(n).replace(/-?\d+$/,'');button.append(nameEl);
  button.addEventListener('click',()=>toggle(n));
  button.addEventListener('pointerenter',()=>$('hoverHint').textContent=name(n)+' · '+(LEVELS[level]?.name||'Selected')+' · '+g.reason);
  button.addEventListener('pointerleave',()=>$('hoverHint').textContent='クリックで追加・解除。MIDI入力にも対応。');
  fragment.append(button);
 }
 container.replaceChildren(fragment);if(focused!==undefined)container.querySelector('[data-pitch="'+focused+'"]')?.focus({preventScroll:true});
}
function applyTheme(){const t=prefs.theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):prefs.theme;document.documentElement.dataset.theme=t;requestAnimationFrame(drawCanvases)}
function updateVolumeDisplay(){
 $('volume').value=prefs.volumeDb;
 $('volumeUnit').value=prefs.volumeUnit;
 const text=volumeText(prefs.volumeDb,prefs.volumeUnit);
 $('volumeValue').textContent=text;
 $('volume').setAttribute('aria-valuetext',text);
}
function setVolumeDb(value){
 prefs.volumeDb=normalizeVolumeDb(value);audio.setVolume(dbToGain(prefs.volumeDb));updateVolumeDisplay();store();
}
function updateSettings(){
 for(const k of ['velocity','strum','midiMode','octave','theme'])$(k).value=prefs[k];
 updateVolumeDisplay();
 $('audition').checked=prefs.audition;
 $('velocityValue').textContent=prefs.velocity;$('strumValue').textContent=prefs.strum+' ms';$('midiDevice').value=prefs.device;
}
function autoMap(presets,instrument){
 const nameMatch=presets.findIndex(p=>!p.isDrum&&/pizz/i.test(p.name)&&new RegExp(instrument,'i').test(p.name));if(nameMatch>=0)return nameMatch;
 const pizz=presets.findIndex(p=>!p.isDrum&&/pizz/i.test(p.name));if(pizz>=0)return pizz;
 const gm=presets.findIndex(p=>p.program===45&&!p.isDrum);if(gm>=0)return gm;
 const match=presets.findIndex(p=>!p.isDrum&&new RegExp(instrument,'i').test(p.name));if(match>=0)return match;
 return Math.max(0,presets.findIndex(p=>!p.isDrum));
}
function updateBankUI(){
 const ready=!!audio.synth,has=ready||!!savedBank;
 $('soundDot').className='status-dot'+(ready?' on':has?' warn':'');
 $('soundLabel').textContent=ready?'SF2 Ready':has?'SF2 Saved':'Preview tone';
 $('sfFileStatus').textContent=ready?(audio.bankFile.name+' · '+audio.presets.length+' presets'):savedBank?(savedBank.name+' · 次の試聴時に読み込み'):'SF2 / SF3 を選択、またはドロップ';
 $('removeSf').disabled=!has;
 $('testSf').disabled=!has;
 $('presetRows').replaceChildren();
 if(ready)for(const [k,cfg] of Object.entries(INSTRUMENTS)){
  const row=document.createElement('label');row.className='setting-row';
  const label=document.createElement('span');label.textContent=cfg.name;const select=document.createElement('select');select.setAttribute('aria-label',cfg.name+' preset');
  for(const p of audio.presets){const option=document.createElement('option');option.value=p.index;option.textContent=audio.presetName(p)+' ('+p.bankMSB+':'+p.bankLSB+':'+p.program+')';select.append(option)}
  let i=audio.mapping[k];if(!Number.isInteger(i)||i>=audio.presets.length||i<0)i=autoMap(audio.presets,k);audio.mapping[k]=i;select.value=i;
  select.onchange=()=>{audio.mapping[k]=Number(select.value);audio.lastPatch=null;store()};row.append(label,select);$('presetRows').append(row)
 }
 store();
}
async function importBank(file){
 if(!file)return;if(!/\.(sf2|sf3)$/i.test(file.name)){flash('SF2またはSF3ファイルを選択してください。');return}
 $('sfFileStatus').textContent='Loading '+file.name+'…';$('soundLabel').textContent='Loading…';$('sfFile').disabled=true;
 try{
  if(loadPromise)await loadPromise.catch(()=>{});
  loadPromise=audio.load(file);
  await loadPromise;savedBank=file;audio.mapping={};updateBankUI();
  try{await saveBank(file);flash('SoundFontを登録しました。')}catch{flash('SF2は再生できますが、ブラウザに保存できませんでした。')}
 }catch(e){flash('SoundFont読み込み失敗：'+e.message);updateBankUI()}
 finally{loadPromise=null;$('sfFile').disabled=false;$('sfFile').value=''}
}
async function removeBank(){audio.unload();savedBank=null;audio.mapping={};try{await clearBank()}catch{}updateBankUI();flash('SoundFontを解除しました。')}
function syncMidiInputs(){
 if(!midiAccess)return;const ports=[...midiAccess.inputs.values()].filter(p=>p.state==='connected');
 const select=$('midiDevice');select.replaceChildren();const all=document.createElement('option');all.value='';all.textContent='All devices';select.append(all);
 for(const p of ports){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.name||p.manufacturer||p.id;select.append(opt)}
 if(!ports.some(p=>p.id===prefs.device))prefs.device='';select.value=prefs.device;
 for(const p of midiAccess.inputs.values())p.onmidimessage=null;
 for(const p of ports)if(!prefs.device||p.id===prefs.device)p.onmidimessage=e=>onMidi(p,e);
 const count=ports.length;
 $('midiDot').className='status-dot'+(count?' on':' warn');$('midiLabel').textContent=count?'MIDI · '+count:'MIDI · No device';
 $('midiStatus').textContent=count?count+' device(s) available':'MIDIデバイスが見つかりません。';$('midiHelp').textContent=count?'':'接続済みの機器を認識しない場合、一度USB接続を確認してください。';
}
function onMidi(port,e){
 const [status,n,v]=e.data;if(!status)return;const type=status&0xf0,channel=status&15,source=port.id+':'+channel+':'+n;
 if(type===0x90&&v>0){
  if(prefs.midiMode==='latch')toggle(n,v);
  else{if(prefs.audition)preview([n],v);held.set(source,n);candidateIndex=0;render()}
 }else if(type===0x80||(type===0x90&&v===0)){
  if(prefs.midiMode==='hold'){held.delete(source);candidateIndex=0;render()}
 }else if(type===0xb0&&(n===120||n===123)){for(const k of [...held.keys()])if(k.startsWith(port.id+':'+channel+':'))held.delete(k);render()}
}
let midiConnecting=false;
function showMidiError(message,detail=''){
 $('midiDot').className='status-dot warn';$('midiLabel').textContent='MIDI · Retry';
 $('midiStatus').textContent=message;$('midiHelp').textContent=detail;
 flash(message);
 if(!$('settings').open)$('settings').showModal();
}
async function connectMidi(){
 if(midiConnecting)return;
 if(midiAccess){syncMidiInputs();if(!$('settings').open)$('settings').showModal();return}
 if(!navigator.requestMIDIAccess){
  showMidiError('Web MIDIが利用できません。','Chrome / Edgeでサイトを直接開いてください。');return;
 }
 midiConnecting=true;$('midiStatus').textContent='接続許可を確認中…';$('midiHelp').textContent='';$('connectInSettings').disabled=true;
 try{
  // Request MIDI permission directly from the click, independently from Web Audio.
  const request=navigator.requestMIDIAccess({sysex:false});
  if(prefs.audition)audio.ensure().catch(e=>setAudioMessage('音声：'+e.message));
  midiAccess=await request;
  midiAccess.onstatechange=()=>{held.clear();syncMidiInputs();render()};
  syncMidiInputs();flash('MIDIアクセスを有効にしました。');
 }catch(e){
  const embedded=window.top!==window.self;
  const detail=/site permission add-on/i.test(e.message)
   ?'Firefox系ブラウザのサイト権限が必要です。ブラウザのMIDI許可ダイアログを確認してください。表示されない場合はChrome / Edgeで直接開いて再接続してください。'
   :embedded?'埋め込み画面ではMIDIが制限されることがあります。別タブでサイトを直接開いて、MIDIアクセスを許可してください。'
   :'ブラウザのサイト設定でMIDIアクセスを許可してください。Chrome / Edgeでもお試しいただけます。';
  showMidiError('MIDIアクセス不可：'+e.message,detail);
 }finally{midiConnecting=false;$('connectInSettings').disabled=false}
}
document.querySelectorAll('[data-inst]').forEach(b=>b.onclick=()=>setInstrument(b.dataset.inst));
$('clef').onchange=e=>{prefs.clef=e.target.value;store();drawCanvases()};
$('accidental').onclick=()=>{prefs.flats=!prefs.flats;store();render(false)};
$('clear').onclick=clear;$('undo').onclick=undo;$('redo').onclick=redo;$('prev').onclick=()=>selectShape(-1);$('next').onclick=()=>selectShape(1);$('play').onclick=playChord;
$('playMode').onchange=e=>{prefs.playMode=e.target.value;store()};
$('octDown').onclick=()=>{rangeShift--;renderKeyboard()};$('octUp').onclick=()=>{rangeShift++;renderKeyboard()};
$('settingsButton').onclick=()=>{$('settings').showModal()};$('soundButton').onclick=()=>{$('settings').showModal()};$('closeSettings').onclick=()=>$('settings').close();
$('midiButton').onclick=connectMidi;$('connectInSettings').onclick=()=>{if(!midiAccess)connectMidi();else syncMidiInputs()};
$('midiDevice').onchange=e=>{prefs.device=e.target.value;held.clear();syncMidiInputs();store();render()};
$('midiMode').onchange=e=>{prefs.midiMode=e.target.value;held.clear();store();render()};
$('volume').oninput=e=>setVolumeDb(Number(e.target.value));
$('volume').ondblclick=()=>setVolumeDb(DEFAULT_VOLUME_DB);
$('volumeUnit').onchange=e=>{prefs.volumeUnit=e.target.value==='percent'?'percent':'db';updateVolumeDisplay();store()};
for(const k of ['velocity','strum'])$(k).oninput=e=>{prefs[k]=Number(e.target.value);$(k+'Value').textContent=prefs[k]+(k==='strum'?' ms':'');store()};
$('audition').onchange=e=>{prefs.audition=e.target.checked;store()};
$('octave').onchange=e=>{prefs.octave=Number(e.target.value);store();render(false)};
$('theme').onchange=e=>{prefs.theme=e.target.value;store();applyTheme()};
$('testTone').onclick=()=>testPreview(true);$('testSf').onclick=()=>testPreview(false);
$('sfFile').onchange=e=>importBank(e.target.files[0]);$('removeSf').onclick=removeBank;
const dz=$('dropzone');for(const ev of ['dragenter','dragover'])dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('drag')});
for(const ev of ['dragleave','drop'])dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('drag');if(ev==='drop')importBank(e.dataTransfer.files[0])});
window.addEventListener('keydown',e=>{
 if($('settings').open||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
 if(e.code==='Space'&&!e.repeat){e.preventDefault();playChord()}
 if(e.key==='Escape'){e.preventDefault();clear()}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo()}
});
const observer=new ResizeObserver(()=>drawCanvases());observer.observe($('finger'));observer.observe($('staff'));
document.fonts.load('48px Bravura').then(drawCanvases).catch(()=>{});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(prefs.theme==='system')applyTheme()});
updateSettings();applyTheme();render();updateBankUI();
bankReadPromise=readBank().then(f=>{if(f&&!savedBank){savedBank=f;updateBankUI()}}).catch(()=>{});
updateAudioState();
