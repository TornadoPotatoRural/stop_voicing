// Preview engine: user-selected SF2/SF3 through bundled SpessaSynth; no remote upload.
export class AudioPreview {
 constructor(){this.ctx=null;this.master=null;this.outputGain=null;this.synth=null;this.level=1;this.bankFile=null;this.presets=[];this.mapping={};this.timers=new Map();this.sequence=[];this.token=0;this.loading=false;this.analyser=null;this.samples=null;this.resumePromise=null;this.onStateChange=null}
 async ensure(){
  if(!this.ctx){
   const C=window.AudioContext||window.webkitAudioContext;if(!C)throw new Error('Web Audio APIが利用できません。');
   this.ctx=new C({latencyHint:'interactive'});this.master=this.ctx.createGain();this.master.gain.value=.65;
   const comp=this.ctx.createDynamicsCompressor();comp.threshold.value=-15;comp.knee.value=18;comp.ratio.value=3;this.master.connect(comp);
   this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=2048;this.samples=new Float32Array(this.analyser.fftSize);
   // Keep the old input trim/dynamics, then apply the user fader as an actual output gain.
   this.outputGain=this.ctx.createGain();this.outputGain.gain.value=this.level;
   comp.connect(this.outputGain);this.outputGain.connect(this.analyser);this.analyser.connect(this.ctx.destination);
   this.ctx.addEventListener('statechange',()=>this.onStateChange?.(this.ctx.state));
  }
  if(this.ctx.state==='running')return;
  // resume() must be requested synchronously while the user gesture is active.
  if(!this.resumePromise){
   const resume=this.ctx.resume();let timer;
   this.resumePromise=Promise.race([resume,new Promise((_,reject)=>timer=setTimeout(()=>reject(new Error('音声の開始が許可されませんでした。ブラウザの自動再生／音声設定をご確認ください。')),2500))]).finally(()=>{clearTimeout(timer);this.resumePromise=null});
  }
  await this.resumePromise;
  if(this.ctx.state!=='running')throw new Error('AudioContext: '+this.ctx.state);
 }
 getPeak(){
  if(!this.analyser||!this.samples||this.ctx.state!=='running')return 0;
  this.analyser.getFloatTimeDomainData(this.samples);let peak=0;for(const s of this.samples)peak=Math.max(peak,Math.abs(s));return peak;
 }
 setVolume(n){
  this.level=n;
  if(this.outputGain){
   const time=this.ctx.currentTime,gain=this.outputGain.gain;
   gain.cancelScheduledValues(time);
   gain.setTargetAtTime(n,time,.015);
   // Finish the mute ramp at true zero rather than an asymptotic near-zero gain.
   if(n===0)gain.setValueAtTime(0,time+.1);
  }
 }
 async load(file){
  this.loading=true;
  try{
   await this.ensure();this.stop();
   const {WorkletSynthesizer}=await import('./vendor/spessa.js');
   if(!this.workletLoaded){await this.ctx.audioWorklet.addModule(new URL('./vendor/spessasynth_processor.min.js',import.meta.url));this.workletLoaded=true}
   const next=new WorkletSynthesizer(this.ctx);
   // Connect before waiting for ready: unconnected worklets may not be processed.
   next.connect(this.master);
   try{await next.soundBankManager.addSoundBank(await file.arrayBuffer(),'main');await next.isReady;for(let attempt=0;attempt<20&&!next.presetList?.length;attempt++)await new Promise(r=>setTimeout(r,100));
    if(!next.presetList?.length)throw new Error('使用可能なプリセットが見つかりません。');
   }catch(e){try{next.disconnect(this.master)}catch{};try{next.destroy?.()}catch{};throw e}
   this.unload();this.synth=next;this.bankFile=file;
   this.presets=next.presetList.map((p,i)=>({...p,index:i}));
   return this.presets;
  }finally{this.loading=false}
 }
 unload(){this.stop();if(this.synth){try{this.synth.disconnect(this.master)}catch{};try{this.synth.destroy?.()}catch{}}this.synth=null;this.presets=[];this.bankFile=null;this.lastPatch=null}
 presetName(p){return p?.name||p?.presetName||('Program '+(p?.program??p?.programNumber??p?.index??0))}
 configure(instrument){
  if(!this.synth)return;
  const i=this.mapping[instrument]??0,p=this.presets[i]||this.presets[0];if(!p)return;
  const bankMSB=p.bankMSB??p.bankMsb??p.bank??0,bankLSB=p.bankLSB??p.bankLsb??0,program=p.program??p.programNumber??p.preset??0;
  const key=[bankMSB,bankLSB,program].join(':');
  if(this.lastPatch===key)return;
  this.stop();this.synth.controllerChange(0,0,bankMSB);this.synth.controllerChange(0,32,bankLSB);this.synth.programChange(0,program);this.lastPatch=key;
 }
 stop(){
  this.token++;for(const t of this.sequence)clearTimeout(t);this.sequence=[];
  if(this.synth){for(const [note,t] of this.timers){clearTimeout(t);try{this.synth.noteOff(0,note)}catch{}}try{this.synth.controllerChange(0,123,0)}catch{}}
  this.timers.clear();
 }
 _note(note,velocity,instrument,forceTone=false){
  if(this.synth&&!forceTone){
   // configure is performed before group playback.
   if(this.timers.has(note)){clearTimeout(this.timers.get(note));this.synth.noteOff(0,note)}
   this.synth.noteOn(0,note,velocity);
   this.timers.set(note,setTimeout(()=>{this.synth?.noteOff(0,note);this.timers.delete(note)},650));
   return;
  }
  const t=this.ctx.currentTime,f=440*Math.pow(2,(note-69)/12),a=.22*(velocity/127)**1.4;
  // Neutral damped harmonic preview, not a recorded string instrument.
  for(let k=1;k<=6;k++){
   if(f*k>this.ctx.sampleRate*.44)break;
   const osc=this.ctx.createOscillator(),gain=this.ctx.createGain();osc.type='sine';osc.frequency.value=f*k;
   gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(a/(k**1.2),t+.004);gain.gain.exponentialRampToValueAtTime(.00008,t+(.62/(1+(k-1)*.22)));
   osc.connect(gain);gain.connect(this.master);osc.start(t);osc.stop(t+.68);osc.onended=()=>{osc.disconnect();gain.disconnect()}
  }
 }
 async play(notes,{instrument='violin',velocity=127,interval=0,forceTone=false}={}){
  if(!notes.length)return;await this.ensure();
  if(!forceTone){if(this.loading)throw new Error('SoundFontを読み込み中です。');this.configure(instrument);}
  if(!interval){for(const n of notes)this._note(n,velocity,instrument,forceTone)}
  else{const token=this.token;notes.forEach((n,i)=>{if(i===0)this._note(n,velocity,instrument,forceTone);else this.sequence.push(setTimeout(()=>{if(token===this.token)this._note(n,velocity,instrument,forceTone)},interval*i))})}
 }
}
function database(){return new Promise((resolve,reject)=>{const r=indexedDB.open('string-voicing-guide-audio',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function saveBank(file){const db=await database();await new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put({blob:file,name:file.name},'main');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});db.close()}
export async function readBank(){const db=await database();const val=await new Promise((resolve,reject)=>{const r=db.transaction('files').objectStore('files').get('main');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});db.close();return val?new File([val.blob],val.name):null}
export async function clearBank(){const db=await database();await new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').delete('main');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close()}
