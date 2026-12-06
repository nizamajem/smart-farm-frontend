'use client';
import {useEffect,useRef,useState} from 'react';
import {api} from '@/lib/api';
import type {IrrigationConfig} from '@/lib/types';

const defaults:IrrigationConfig={enabled:false,timeZone:'Asia/Makassar',sessions:[
  {start:'07:00',durationMinutes:15},{start:'16:50',durationMinutes:15},
]};
export default function IrrigationSettings({deviceId}:{deviceId:number}) {
  const [draft,setDraft]=useState(defaults),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const dirty=useRef(false),saving=useRef(false),generation=useRef(0);
  function edit(next:IrrigationConfig){dirty.current=true;setDraft(next);}
  useEffect(()=>{
    let active=true,pending=false,initialized=false;
    dirty.current=false;
    setReady(false);
    async function load(){
      if(pending||saving.current)return;pending=true;const version=generation.current;
      try {
        const data=await api.irrigationAutomation(deviceId);
        if(active&&version===generation.current){
          if(!dirty.current)setDraft(data.config);
          setReady(true);initialized=true;
          if(!dirty.current)setMessage(data.state.message);
        }
      } catch {if(active&&!initialized)setMessage('Jadwal belum bisa dimuat. Mencoba lagi...');}
      finally{pending=false;}
    }
    void load();const timer=setInterval(()=>void load(),10000);
    return()=>{active=false;clearInterval(timer);++generation.current;};
  },[deviceId]);
  async function save(event:React.FormEvent) {
    event.preventDefault();if(busy||!ready)return;saving.current=true;++generation.current;setBusy(true);setMessage('');
    try {const result=await api.saveIrrigationAutomation(deviceId,draft);dirty.current=false;setDraft(result.config);setMessage(result.state.message);}
    catch(error){setMessage((error as Error).message);}finally{saving.current=false;setBusy(false);}
  }
  return <section className="card" style={{padding:20,marginTop:16}}><h3>Jadwal Penyiraman</h3>
    <form onSubmit={save}>
      <fieldset disabled={busy||!ready}>
        <label><input type="checkbox" role="switch" checked={draft.enabled} onChange={e=>edit({...draft,enabled:e.target.checked})}/> Penyiraman otomatis</label>
        <p className="muted small">Pompa utama mengikuti jadwal setiap hari.</p>
        <label className="field">Zona waktu<select value={draft.timeZone} onChange={e=>edit({...draft,timeZone:e.target.value as IrrigationConfig['timeZone']})}>
          <option value="Asia/Jakarta">WIB</option><option value="Asia/Makassar">WITA</option><option value="Asia/Jayapura">WIT</option>
        </select></label>
        {draft.sessions.map((s,i)=><div className="form-grid" key={i}>
          <label className="field">Jam mulai {i+1}<input type="time" required value={s.start} onChange={e=>edit({...draft,sessions:draft.sessions.map((v,j)=>i===j?{...v,start:e.target.value}:v)})}/></label>
          <label className="field">Durasi {i+1} (menit)<input type="number" required min={1} max={120} step={1} value={s.durationMinutes} onChange={e=>edit({...draft,sessions:draft.sessions.map((v,j)=>i===j?{...v,durationMinutes:Number(e.target.value)}:v)})}/></label>
          {draft.sessions.length>1&&<button type="button" className="btn" onClick={()=>edit({...draft,sessions:draft.sessions.filter((_,j)=>j!==i)})}>Hapus jadwal {i+1}</button>}
        </div>)}
        {draft.sessions.length<8&&<button type="button" className="btn" onClick={()=>edit({...draft,sessions:[...draft.sessions,{start:'12:00',durationMinutes:15}]})}>Tambah jadwal</button>}
      </fieldset>
      <p role="status">{message}</p>
      <button type="submit" className="btn primary" disabled={busy||!ready}>{busy?'Menyimpan...':'Simpan Jadwal'}</button>
    </form>
  </section>;
}
