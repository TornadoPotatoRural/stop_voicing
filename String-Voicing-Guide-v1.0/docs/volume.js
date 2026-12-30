// Gain is stored in dB; the lower fader endpoint is an explicit mute.
export const MIN_VOLUME_DB=-70,MAX_VOLUME_DB=6,DEFAULT_VOLUME_DB=0;
export function normalizeVolumeDb(db){
 if(typeof db!=='number'||!Number.isFinite(db))return DEFAULT_VOLUME_DB;
 return Math.max(MIN_VOLUME_DB,Math.min(MAX_VOLUME_DB,Math.round(db*10)/10));
}
export function dbToGain(db){
 const value=normalizeVolumeDb(db);
 return value===MIN_VOLUME_DB?0:10**(value/20);
}
export function restoreVolumeDb(saved){
 if(typeof saved?.volumeDb==='number')return normalizeVolumeDb(saved.volumeDb);
 // Migrate the previous linear 0–100% setting without resetting existing users.
 if(typeof saved?.volume==='number'&&Number.isFinite(saved.volume)){
  if(saved.volume<=0)return MIN_VOLUME_DB;
  return normalizeVolumeDb(20*Math.log10(saved.volume/100));
 }
 return DEFAULT_VOLUME_DB;
}
export function volumeText(db,unit='db'){
 const value=normalizeVolumeDb(db);
 if(unit==='percent'){
  const percent=dbToGain(value)*100;
  return (percent===0?'0':percent<1?String(Number(percent.toFixed(2))):String(Math.round(percent)))+'%';
 }
 return value===MIN_VOLUME_DB?'−∞ dB':(value>0?'+':'')+value.toFixed(1)+' dB';
}
