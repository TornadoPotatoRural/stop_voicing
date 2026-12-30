// Conservative, single-player pizzicato model. A structural impossibility is
// distinct from an unverified fingering. Pitch numbers use MIDI convention.
export const INSTRUMENTS={
 violin:{name:'Violin',tuning:[55,62,69,76],strings:['G','D','A','E'],span:6,comfort:5,clef:'treble',low:48,high:95,offsets:[0,2,3,5],gaps:[3,2,2]},
 viola:{name:'Viola',tuning:[48,55,62,69],strings:['C','G','D','A'],span:5,comfort:4,clef:'alto',low:48,high:95,offsets:[0,2,3,5],gaps:[3,2,2]},
 cello:{name:'Cello',tuning:[36,43,50,57],strings:['C','G','D','A'],span:4,comfort:3,clef:'bass',low:36,high:83,offsets:[0,1,2,3],gaps:[2,1,1]}
};
export const NAMES_SHARP=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export const NAMES_FLAT=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
export function noteName(n,flats=false,octaveOffset=0){return (flats?NAMES_FLAT:NAMES_SHARP)[n%12]+(Math.floor(n/12)-1+octaveOffset)}
export function spelling(n,flats=false){
 const name=(flats?NAMES_FLAT:NAMES_SHARP)[n%12], octave=Math.floor(n/12)-1;
 return {name,step:7*octave+'CDEFGAB'.indexOf(name[0]),accidental:name.slice(1)};
}
const uniq=a=>[...new Set(a)];
export function fingerCandidates(stops,cfg,instrument,shape){
 if(!stops.length)return [{fingers:{},cost:0,anchor:0,span:0,repeated:false}];
 const groups=uniq(stops.map(a=>a.d)).sort((a,b)=>a-b).map(d=>({d,items:stops.filter(a=>a.d===d).sort((a,b)=>a.s-b.s)}));
 const span=groups.at(-1).d-groups[0].d;
 if(span>cfg.span || groups.at(-1).d>12)return [];
 let repeats=0;
 for(let g of groups){
  if(g.items.length===1)continue;
  repeats++;
  const lo=g.items[0].s,hi=g.items.at(-1).s;
  const barGap=hi-lo!==g.items.length-1;
  const crossesLower=shape.some(a=>a.s>=lo&&a.s<=hi&&a.d<g.d);
  if(crossesLower)return [];
  // Cello can bar a larger span at its lowest stopped location.
  if(instrument==='cello'){
   if((g.items.length>2||barGap)&&g!==groups[0])return [];
  }else if(g.items.length!==2||barGap)return [];
 }
 if(repeats>1)return [];
 const out=[];
 function walk(i,assigned){
  if(i===groups.length){
   if(instrument==='cello'&&groups.some((g,j)=>g.items.length>2&&assigned[j]!==1))return;
   const anchors=groups.map((g,j)=>g.d-cfg.offsets[assigned[j]-1]);
   const anchor=anchors.reduce((a,b)=>a+b,0)/anchors.length;
   // Normal neck positions. 1 or 2 semitones from nut is favored.
   if(anchor<-.5)return;
   const distortion=anchors.reduce((a,b)=>a+(b-anchor)**2,0);
   const fingers={};groups.forEach((g,j)=>g.items.forEach(a=>fingers[a.s]=assigned[j]));
   const cost=distortion*1.7+Math.abs(anchor-2)*.7+(assigned[0]===1?0:.55)+repeats*1.4;
   out.push({fingers,cost,anchor,span,repeated:!!repeats});
   return;
  }
  const last=assigned.at(-1)||0;
  for(let f=last+1;f<=4;f++){
   if(4-f<groups.length-i-1)continue;
   if(i){
    let max=0;for(let k=last;k<f;k++)max+=cfg.gaps[k-1];
    const delta=groups[i].d-groups[i-1].d;
    if(delta>max)continue;
   }
   walk(i+1,[...assigned,f]);
  }
 }
 walk(0,[]);return out.sort((a,b)=>a.cost-b.cost);
}
export function solve(notes,instrument='violin',onlyBest=false){
 const cfg=INSTRUMENTS[instrument], pitches=[...notes].sort((a,b)=>a-b);
 if(!pitches.length)return {level:'empty',reason:'音を選択してください',solutions:[],structural:true};
 if(pitches.length>4)return {level:'impossible',reason:'4本の弦に対して5音以上が選択されています。',solutions:[],structural:false};
 if(pitches.some(n=>!Number.isInteger(n)||n<0||n>127))return {level:'impossible',reason:'MIDI音域外の音です。',solutions:[],structural:false};
 const valid=[], uncertain=[];
 let structural=false;
 function explore(i,arr){
  if(i!==pitches.length){
   for(let s=0;s<4;s++){
    const d=pitches[i]-cfg.tuning[s];
    if(d>=0&&!arr.some(a=>a.s===s))explore(i+1,[...arr,{s,d,p:pitches[i]}]);
   }
   return;
  }
  structural=true;
  const shape=arr.slice().sort((a,b)=>a.s-b.s);
  const stops=shape.filter(a=>a.d>0),opens=shape.length-stops.length;
  const min=stops.length?Math.min(...stops.map(a=>a.d)):0;
  const max=stops.length?Math.max(...stops.map(a=>a.d)):0,span=max-min;
  const skipped=shape.at(-1).s-shape[0].s!==shape.length-1;
  const innerOpen=shape.some((a,j)=>a.d===0&&j>0&&j<shape.length-1&&shape[0].d>0&&shape.at(-1).d>0);
  const reasons=[];
  if(max>7)reasons.push('高いポジション');
  if(span>cfg.comfort)reasons.push('広い押弦スパン');
  if(skipped)reasons.push('非隣接弦');
  if(innerOpen)reasons.push('内側の開放弦');
  if(stops.length>=3)reasons.push('3本以上の押弦');
  const fingerings=fingerCandidates(stops,cfg,instrument,shape);
  const cost=stops.length*3.8+max*.50+span*.70+(skipped?5:0)+(innerOpen?2:0);
  if(!fingerings.length){
   const why=span>cfg.span?'標準スパンを超えています。':max>12?'高いポジションの運指は未検証です。':'標準運指に合う指の配置が見つかりません。';
   uncertain.push({shape:shape.map(a=>({...a,finger:a.d===0?0:null})),opens,span,min,max,level:'difficult',reason:why,score:100+cost,verified:false});
   return;
  }
  for(const f of fingerings){
   const warning=[...reasons];if(f.repeated)warning.push('セーハ');if(f.cost>4)warning.push('伸張・変則運指');
   const level=skipped&&shape.length>=3?'difficult':warning.length?'playable':'easy';
   const score=(level==='easy'?0:level==='playable'?50:100)+cost+f.cost;
   valid.push({shape:shape.map(a=>({...a,finger:a.d===0?0:f.fingers[a.s]})),opens,span,min,max,level,reason:warning.length?warning.join('・'):'標準的な押弦配置',score,verified:level!=='difficult',anchor:f.anchor});
  }
 }
 explore(0,[]);
 if(!structural)return {level:'impossible',reason:'選択音を異なる弦に割り当てられません。',solutions:[],structural:false};
 const all=[...valid,...uncertain].sort((a,b)=>a.score-b.score);
 const solutions=all.slice(0,onlyBest?1:120);
 return {level:solutions[0]?.level||'difficult',reason:solutions[0]?.reason||'運指未検証',solutions,structural:true};
}
export const LEVELS={empty:{name:'Ready',color:'#8b94a0'},easy:{name:'Easy',color:'#258b6a'},playable:{name:'Playable',color:'#aa851e'},difficult:{name:'Difficult',color:'#cd762e'},impossible:{name:'Impossible',color:'#b94d5b'}};
