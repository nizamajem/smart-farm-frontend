'use client';
import {useEffect,useRef,useState} from 'react';
import {api} from '@/lib/api';
import type {IrrigationConfig} from '@/lib/types';
const defaults:IrrigationConfig={enabled:false,timeZone:'Asia/Makassar',sessions:[{start:'07:00',durationMinutes:15},{start:'16:30',durationMinutes:15}]};
export default function IrrigationSettings({deviceId}:{deviceId:number}) {
  const [draft,setDraft]=useState(defaults),[enabled,setEnabled]=useState(false),[remote,setRemote]=useState(false);
  const [ready,setReady]=useState(false),[modeReady,setModeReady]=useState(false),[busy,setBusy]=useState(false),[modeBusy,setModeBusy]=useState(false),[message,setMessage]=useState('');
  const dirty=useRef(false),saving=useRef(false),generation=useRef(0);
  function edit(next:IrrigationConfig){dirty.current=true;setDraft(next);}
  useEffect(()=>{
    let active=true,pending=false;
    dirty.current=false;setReady(false);setModeReady(false);
    async function load(){
      if(pending||saving.current)return;pending=true;const version=generation.current;
      try {
        const data=await api.irrigationAutomation(deviceId);
        if(active&&version===generation.current){
          if(!dirty.current)setDraft(data.config);
          setEnabled(data.config.enabled);setRemote(data.source==='home_assistant');setReady(true);setModeReady(true);
          if(!dirty.current)setMessage(data.state.message);
        }
      } catch {
        if(active&&version===generation.current){setReady(false);setMessage('Parameter penyiraman belum bisa dimuat.');}
        try {const mode=await api.irrigationMode(deviceId);if(active&&version===generation.current){setRemote(true);setEnabled(mode.config.enabled);setModeReady(true);}}
        catch {if(active&&version===generation.current)setModeReady(false);}
      } finally {pending=false;}
    }
    void load();const timer=setInterval(()=>void load(),5000);
    return()=>{active=false;clearInterval(timer);++generation.current;};
  },[deviceId]);
  async function toggle(on:boolean){
    if(modeBusy)return;++generation.current;setModeBusy(true);setMessage('');
    try {
      if(remote){const result=await api.setIrrigationMode(deviceId,on);setEnabled(result.config.enabled);}
      else {const result=await api.saveIrrigationAutomation(deviceId,{...draft,enabled:on});setEnabled(result.config.enabled);setDraft(result.config);}
    }catch(e){setMessage((e as Error).message);setModeReady(false);}finally{setModeBusy(false);}
  }
  async function save(e:React.FormEvent){
    e.preventDefault();if(busy||!ready)return;saving.current=true;++generation.current;setBusy(true);setMessage('');
    try {const result=await api.saveIrrigationAutomation(deviceId,{...draft,enabled});dirty.current=false;setDraft(result.config);setEnabled(result.config.enabled);setMessage('Pengaturan penyiraman tersimpan.');}
    catch(e){setMessage((e as Error).message);}finally{saving.current=false;setBusy(false);}
  }
  return <section className="card" style={{padding:20,marginTop:16}}><h3>Penyiraman Otomatis</h3>
    <p className="muted small">{remote?'Parameter mengikuti Home Assistant. Jadwal dijalankan oleh HA.':'Jadwal backend aplikasi. Petakan helper HA di Pengaturan perangkat untuk mengikuti otomatisasi Home Assistant.'}</p>
    <label><input type="checkbox" role="switch" checked={enabled} disabled={modeBusy||!modeReady} onChange={e=>void toggle(e.target.checked)}/> Penyiraman Otomatis</label>
    <form onSubmit={save}><fieldset disabled={busy||!ready}>
      <label className="field">Durasi Penyiraman (menit)<input type="number" required min={1} max={120} step={1} value={draft.sessions[0]?.durationMinutes??''} onChange={e=>edit({...draft,sessions:[0,1].map(i=>({start:draft.sessions[i]?.start||(i?'16:30':'07:00'),durationMinutes:Number(e.target.value)}))})}/></label>
      <div className="form-grid">{[0,1].map(i=><label className="field" key={i}>Jam Penyiraman {i+1}<input type="time" required value={draft.sessions[i]?.start||''} onChange={e=>edit({...draft,sessions:[0,1].map(j=>({start:i===j?e.target.value:draft.sessions[j]?.start||'',durationMinutes:draft.sessions[0]?.durationMinutes||15}))})}/></label>)}</div>
      {!remote&&<label className="field">Zona waktu<select value={draft.timeZone} onChange={e=>edit({...draft,timeZone:e.target.value as IrrigationConfig['timeZone']})}><option value="Asia/Jakarta">WIB</option><option value="Asia/Makassar">WITA</option><option value="Asia/Jayapura">WIT</option></select></label>}
    </fieldset><p role="status">{message}</p><button type="submit" className="btn primary" disabled={busy||!ready}>{busy?'Menyimpan...':'Simpan Pengaturan'}</button></form>
  </section>;
}
