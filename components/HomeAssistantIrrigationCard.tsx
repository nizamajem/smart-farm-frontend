'use client';
import {useEffect,useState} from 'react';
import {api} from '@/lib/api';
import type {Device,HaIrrigationMap,HaState} from '@/lib/types';

const fields = [
  ['enabled','Penyiraman Otomatis','input_boolean.'],
  ['durationMinutes','Durasi Penyiraman (menit)','input_number.'],
  ['start1','Jam Penyiraman 1','input_datetime.'],
  ['start2','Jam Penyiraman 2','input_datetime.'],
] as const;
export default function HomeAssistantIrrigationCard({device,onSaved}:{device:Device;onSaved:()=>void}) {
  const [map,setMap]=useState<HaIrrigationMap>(device.haIrrigation||{}),[saved,setSaved]=useState(device.haIrrigation||{});
  const [entities,setEntities]=useState<HaState[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const dirty=fields.some(([key])=>(map[key]||'')!==(saved[key]||''));
  async function refresh(){try{setEntities(await api.haStates(''));setError('');}catch(e){setError((e as Error).message);}}
  useEffect(()=>{void refresh();},[]);
  async function save(){
    setBusy(true);setError('');setMessage('');
    try {const next=await api.setHaIrrigation(device.id,{...map,enabled:map.enabled||''});setMap(next.haIrrigation||{});setSaved(next.haIrrigation||{});setMessage('Pemetaan penyiraman tersimpan.');onSaved();}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <section className="card" style={{marginTop:16,padding:20}}>
    <div className="card-head"><h2>Penyiraman Otomatis melalui Home Assistant</h2><button type="button" className="btn" disabled={busy} onClick={refresh}>Muat ulang entity</button></div>
    <p className="muted small">Pilih empat helper yang dipakai otomatisasi HA greenhouse ini. Durasi memakai menit; dua jam memakai helper waktu tanpa tanggal. Jadwal tetap berjalan di HA saat aplikasi ditutup.</p>
    <div className="form-grid">{fields.map(([key,label,domain])=>{
      const choices=entities.filter(e=>e.entity_id.startsWith(domain));
      return <label className="field" key={key}>{label}
        <select disabled={busy} value={map[key]||''} onChange={e=>setMap(m=>({...m,[key]:e.target.value}))}>
          <option value="">Belum dipetakan</option>
          {map[key]&&!choices.some(e=>e.entity_id===map[key])&&<option value={map[key]}>{map[key]}</option>}
          {choices.map(e=><option key={e.entity_id} value={e.entity_id}>{e.attributes.friendly_name||e.entity_id} - {e.entity_id}</option>)}
        </select>
        <input disabled={busy} aria-label={`ID entity ${label}`} value={map[key]||''} autoCapitalize="none" spellCheck={false} placeholder={`${domain}nama_parameter`} onChange={e=>setMap(m=>({...m,[key]:e.target.value.trim()}))}/>
      </label>;
    })}</div>
    {error&&<p role="alert" className="alert error">{error}</p>}{message&&<p role="status">{message}</p>}
    <div className="ha-relay-settings-actions"><button type="button" className="btn" disabled={busy||!Object.keys(map).length} onClick={()=>setMap({})}>Lepas pemetaan</button><button type="button" className="btn primary" disabled={busy||!dirty} onClick={save}>{busy?'Menyimpan...':'Simpan pemetaan penyiraman'}</button></div>
  </section>;
}
