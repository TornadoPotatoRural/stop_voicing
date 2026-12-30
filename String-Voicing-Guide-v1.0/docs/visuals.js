import {INSTRUMENTS, noteName, spelling} from './engine.js';
export const STRING_COLORS=['#32a27c','#47a0b7','#538ed0','#9879cf'];
const stringNumerals=['IV','III','II','I'];
function canvasContext(canvas){
 const rect=canvas.getBoundingClientRect(), w=rect.width,h=rect.height,ratio=Math.min(2,window.devicePixelRatio||1);
 if(!w||!h)return null;
 if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}
 const ctx=canvas.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
 return {ctx,w,h};
}
function line(ctx,x1,y1,x2,y2,color,width=1,dash=[]){
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.setLineDash([]);
}
function label(ctx,t,x,y,color,size=12,align='center',bold=false){ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font=(bold?'600 ':'')+size+'px system-ui, sans-serif';ctx.fillText(t,x,y)}
function theme(){const s=getComputedStyle(document.documentElement);return {ink:s.getPropertyValue('--score-ink').trim(),muted:s.getPropertyValue('--muted').trim(),line:s.getPropertyValue('--line').trim(),card:s.getPropertyValue('--card').trim()}}
export function drawFinger(canvas,instrument,solution,flats,octaveOffset){
 const v=canvasContext(canvas);if(!v)return;const {ctx,w,h}=v,cfg=INSTRUMENTS[instrument],th=theme();
 const center=w/2, nutY=36, bridgeY=h-18, height=bridgeY-nutY;
 const nutW=Math.min(w*.38,112), bridgeW=Math.min(w*.57,172);
 const shoulderW=Math.min(w*.8,242), bodyY=nutY+height*.72;
 const xAt=(s,y)=>center+(s-1.5)*(nutW+(bridgeW-nutW)*(y-nutY)/height)/3;
 const nutLeft=center-nutW*.65,nutRight=center+nutW*.65,endLeft=center-bridgeW*.63,endRight=center+bridgeW*.63;
 // Draw a distinct schematic of a neck and bridge, not a product skin.
 ctx.save();ctx.beginPath();ctx.moveTo(center-shoulderW*.23,bodyY-8);ctx.bezierCurveTo(center-shoulderW*.50,bodyY-10,center-shoulderW*.47,bodyY+20,center-shoulderW*.31,bodyY+32);ctx.bezierCurveTo(center-shoulderW*.21,bodyY+42,center-shoulderW*.49,h-9,center-shoulderW*.48,h+6);ctx.lineTo(center+shoulderW*.48,h+6);ctx.bezierCurveTo(center+shoulderW*.49,h-9,center+shoulderW*.21,bodyY+42,center+shoulderW*.31,bodyY+32);ctx.bezierCurveTo(center+shoulderW*.47,bodyY+20,center+shoulderW*.50,bodyY-10,center+shoulderW*.23,bodyY-8);ctx.closePath();
 const wood=ctx.createLinearGradient(center-shoulderW/2,0,center+shoulderW/2,0);wood.addColorStop(0,'#98603c');wood.addColorStop(.5,'#cd9b65');wood.addColorStop(1,'#98603c');ctx.fillStyle=wood;ctx.fill();ctx.strokeStyle='#925c3c';ctx.lineWidth=1;ctx.stroke();ctx.restore();
 const boardEnd=nutY+height*.76;
 ctx.beginPath();ctx.moveTo(nutLeft,nutY-4);ctx.lineTo(nutRight,nutY-4);ctx.lineTo(endRight,boardEnd);ctx.quadraticCurveTo(center,boardEnd+7,endLeft,boardEnd);ctx.closePath();
 const ebony=ctx.createLinearGradient(nutLeft,0,nutRight,0);ebony.addColorStop(0,'#242b32');ebony.addColorStop(.45,'#3a4249');ebony.addColorStop(1,'#242b32');ctx.fillStyle=ebony;ctx.fill();ctx.strokeStyle='#111820';ctx.stroke();
 ctx.fillStyle='#d2c4ae';ctx.fillRect(nutLeft,nutY-3,nutRight-nutLeft,5);
 const posY=d=>nutY+height*(1-Math.pow(2,-d/12));
 // Subtle octave guide; guide lines are not frets.
 for(const d of [5,7,12,19]){
  const y=posY(d);
  if(y<boardEnd-3){const a=xAt(0,y)-8,b=xAt(3,y)+8;line(ctx,a,y,b,y,'#b7c8d13a',1,[3,4]);if(w>180)label(ctx,String(d),a-6,y,th.muted,10,'right')}
 }
 ctx.strokeStyle='#e4c390';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(center-bridgeW*.61,bridgeY+3);ctx.quadraticCurveTo(center,bridgeY-10,center+bridgeW*.61,bridgeY+3);ctx.stroke();
 for(let s=0;s<4;s++){
  const used=solution?.shape.find(a=>a.s===s);
  const c=used?STRING_COLORS[s]:'#aeb9c3';
  line(ctx,xAt(s,nutY),nutY,xAt(s,bridgeY),bridgeY,c,used?2.7:Math.max(.8,2-s*.28));
  label(ctx,cfg.strings[s],xAt(s,nutY),13,used?c:th.muted,13,'center',true);
  if(used?.d===0){ctx.strokeStyle=c;ctx.lineWidth=2;ctx.beginPath();ctx.arc(xAt(s,nutY),nutY-9,6,0,Math.PI*2);ctx.stroke()}
 }
 if(!solution)return;
 // Display stop offsets (semitones from each open string), not finger numbers.
 for(const a of solution.shape.filter(a=>a.d>0)){
  const y=posY(a.d),x=xAt(a.s,y),r=Math.max(8,Math.min(12,nutW/11));
  ctx.strokeStyle='#ffffff';ctx.lineWidth=1.2;ctx.fillStyle=STRING_COLORS[a.s];
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
  label(ctx,String(a.d),x,y,'#fff',a.d>=10?r-1:r+1,'center',true);
 }
}
const CLEFS={treble:{bottom:30,top:38,anchor:32,glyph:'\uE050'},alto:{bottom:24,top:32,anchor:28,glyph:'\uE05C'},tenor:{bottom:22,top:30,anchor:28,glyph:'\uE05C'},bass:{bottom:18,top:26,anchor:24,glyph:'\uE062'}};
export function drawStaff(canvas,notes,instrument,solution,flats,clefMode){
 const v=canvasContext(canvas);if(!v)return;const {ctx,w,h}=v,th=theme();
 const mode=clefMode==='auto'?INSTRUMENTS[instrument].clef:clefMode;
 const clef=CLEFS[mode]||null,sp=notes.map(p=>({...spelling(p,flats),p})).sort((a,b)=>a.step-b.step||a.p-b.p);
 // Fixed grand staff coordinate system, extended only when pitches exceed view.
 const minStep=Math.min(15,...sp.map(a=>a.step-1)),maxStep=Math.max(41,...sp.map(a=>a.step+1));
 const space=Math.min(15.5,(h-20)*2/(maxStep-minStep)),stepHeight=space/2;
 const centerY=h/2+( (maxStep+minStep)/2-28)*stepHeight;
 const yFor=d=>centerY-(d-28)*stepHeight;
 const left=Math.max(10,w*.045),right=w-left;
 const active=d=>mode==='all'||(clef&&d>=clef.bottom&&d<=clef.top);
 for(let d=18;d<=38;d+=2){
  if(d===28&&mode!=='alto'&&mode!=='tenor')continue;
  const y=yFor(d);ctx.globalAlpha=active(d)?1:.20;
  line(ctx,left,y,right,y,th.ink,active(d)?1.4:1);ctx.globalAlpha=1;
 }
 if(mode==='all'){// All mode displays grand staff with middle-C guide.
  // Center line already visible through All; distinguish it as a reference.
 }
 const fontSize=space*4;
 function glyph(code,x,y,opacity){ctx.globalAlpha=opacity;ctx.fillStyle=th.ink;ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font=fontSize+'px Bravura, serif';ctx.fillText(code,x,y);ctx.globalAlpha=1}
 glyph(CLEFS.treble.glyph,left+5,yFor(32),mode==='all'||mode==='treble'?1:.23);
 glyph(CLEFS.bass.glyph,left+5,yFor(24),mode==='all'||mode==='bass'?1:.23);
 glyph(CLEFS.alto.glyph,left+space*3.05,yFor(28),mode==='all'||mode==='alto'||mode==='tenor'?1:.23);
 if(mode==='tenor'){
  // Same middle-C anchor; its emphasized staff is one line lower.
 }
 const xCenter=Math.max(left+space*6,w*.56);
 if(!notes.length){label(ctx,'',xCenter,centerY,th.muted);return}
 let lastStep=-999,side=0;
 const positioned=sp.map(a=>{
  if(a.step-lastStep<=1)side=1-side;else side=0;lastStep=a.step;
  return {...a,x:xCenter+side*space*.85,y:yFor(a.step)};
 });
 for(const a of positioned){
  const actual=clef || (a.step>=28?CLEFS.treble:CLEFS.bass);
  const low=actual.bottom,high=actual.top;
  if(a.step<low-1){for(let d=low-2;d>=a.step;d-=2)line(ctx,a.x-space*.94,yFor(d),a.x+space*.94,yFor(d),th.ink,1.5)}
  if(a.step>high+1){for(let d=high+2;d<=a.step;d+=2)line(ctx,a.x-space*.94,yFor(d),a.x+space*.94,yFor(d),th.ink,1.5)}
 }
 let accEntries=[];
 for(const a of positioned.filter(a=>a.accidental).sort((a,b)=>b.step-a.step)){
  let col=0;while(accEntries.some(e=>e.col===col&&Math.abs(e.step-a.step)<5))col++;
  accEntries.push({col,step:a.step});
  glyph(a.accidental==='♯'?'\uE262':'\uE260',xCenter-space*(1.7+col*.83),a.y,1);
 }
 for(const a of positioned){
  const string=solution?.shape.find(b=>b.p===a.p);
  ctx.fillStyle=string?STRING_COLORS[string.s]:th.ink;
  ctx.beginPath();ctx.ellipse(a.x,a.y,space*.625,space*.39,-.24,0,Math.PI*2);ctx.fill();
 }
 // Fixed Middle C reference, outside the note area, never a clickable control.
 if(w>300){const markY=yFor(28);line(ctx,right-25,markY,right-17,markY,th.muted,.8);label(ctx,'C',right-10,markY,th.muted,10)}
}
