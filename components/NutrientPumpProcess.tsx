'use client';
import {useEffect,useRef,useState} from 'react';
import {api} from '@/lib/api';
import type {HaRelayStatus} from '@/lib/types';

export default function NutrientPumpProcess({deviceId,automatic,message,onChanged,onRunningChanged}:{
  deviceId:number;automatic:boolean;message?:string;onChanged:()=>Promise<void>;onRunningChanged:(running:boolean)=>void;
}) {
  const [states,setStates]=useState<HaRelayStatus[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const pending=useRef(false),generation=useRef(0);
  const state=(relay:number)=>states.find(s=>s.relay===relay)?.state;
  const running=states.some(s=>s.state==='on');
  const canStart=!automatic&&!running&&state(1)==='off'&&state(2)==='off';
  useEffect(()=>onRunningChanged(running),[running,onRunningChanged]);
  async function refresh(){
    if(pending.current)return;const version=generation.current;
    try{const result=await api.haRelayStatus(deviceId);if(version===generation.current){setStates(result);setError('');}}
    catch{if(version===generation.current){setStates([]);setError('Status pompa belum terkonfirmasi. Coba perbarui.');}}
  }
  useEffect(()=>{
    void refresh();const timer=setInterval(()=>void refresh(),2000);
    return()=>{clearInterval(timer);++generation.current;};
  },[deviceId]);
  async function command(start:boolean){
    if(pending.current||start&&!canStart)return;
    pending.current=true;++generation.current;setBusy(true);setError('');
    try{
      if(start){
        const result=await api.manualRelay(deviceId,1,true);setStates(result);
        if([1,2].some(r=>result.find(s=>s.relay===r)?.state!=='on'))throw new Error();
      } else {
        const results=await Promise.allSettled([api.stopNutrientMix(deviceId),api.stopPhDose(deviceId)]);
        if(results.some(r=>r.status==='rejected'))throw new Error();
        const result=await api.haRelayStatus(deviceId);setStates(result);
        if(result.some(s=>s.state==='on'||s.entityId&&s.state!=='off'))throw new Error();
      }
    }catch{
      setStates([]);setError(start?'Mulai campur belum terkonfirmasi. Periksa pompa, lalu perbarui status.':'Pompa belum terkonfirmasi mati. Periksa pompa dan coba Hentikan lagi.');
    }finally{pending.current=false;setBusy(false);await onChanged();}
  }
  const abOn=state(1)==='on'||state(2)==='on';
  return <section style={{marginTop:20}} aria-label="Proses Pencampuran">
    <h3>Proses Pencampuran</h3>
    <p role="status">{abOn?(automatic?'Pompa A+B sedang menyala':'Pencampuran manual berjalan'):running?'Pompa pH sedang menyala':state(1)==='off'&&state(2)==='off'?'Pompa A+B mati':'Status pompa belum terkonfirmasi'}</p>
    <div className="form-grid">{['Pompa A','Pompa B','pH Up','pH Down'].map((label,i)=><div key={label}>
      <span>{label}: </span><strong>{state(i+1)==='on'?'MENYALA':state(i+1)==='off'?'MATI':'Belum terkonfirmasi'}</strong>
    </div>)}</div>
    {automatic&&message&&<p>{message}</p>}
    {!automatic&&<p className="muted small">Manual: A dan B menyala sampai Anda menekan Hentikan.</p>}
    <div className="actions-row">
      {!automatic&&<button type="button" className="btn primary" disabled={busy||!canStart} onClick={()=>void command(true)}>Mulai Campur Manual</button>}
      <button type="button" className="btn" disabled={busy} onClick={()=>void command(false)}>Hentikan Pencampuran</button>
      <button type="button" className="btn" disabled={busy} onClick={()=>void refresh()}>Perbarui status pompa</button>
    </div>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
