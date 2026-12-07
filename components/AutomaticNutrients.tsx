'use client';
import {useEffect,useRef,useState} from 'react';
import {api} from '@/lib/api';
import type {AutomaticConfig,AutomaticStatus} from '@/lib/types';
import NutrientPumpProcess from './NutrientPumpProcess';
const defaults:AutomaticConfig={enabled:false,ppmEnabled:true,phEnabled:true,targetPpm:800,targetPh:6,ppmTolerance:20,phTolerance:0.1,abDoseLiters:1,abRunSeconds:1,phDoseMl:1,settleSeconds:60,maxCycles:100,ppmMin:800,ppmMax:1000,phMin:5.8,phMax:6.5,stages:[]};
export default function AutomaticNutrients({deviceId}:{deviceId:number}) {
  const [draft,setDraft]=useState(defaults),[live,setLive]=useState<AutomaticStatus|null>(null);
  const [busy,setBusy]=useState(false),[ready,setReady]=useState(false),[message,setMessage]=useState('');
  const [pumpsRunning,setPumpsRunning]=useState(false);
  const version=useRef(0),saving=useRef(false);
  useEffect(()=>{
    let active=true,pending=false,initialized=false;
    async function load(){
      if(pending||saving.current)return;pending=true;const revision=version.current;
      try{const data=await api.automaticNutrients(deviceId);if(active&&revision===version.current){setLive(data);setReady(true);if(!initialized){setDraft(data.config||defaults);initialized=true;}}}
      catch{if(active&&revision===version.current)setMessage('Status otomatis belum tersedia.');}finally{pending=false;}
    }
    load();
    const timer=setInterval(load,2000);return()=>{active=false;clearInterval(timer);};
  },[deviceId]);
  async function save(enabled:boolean){if(enabled&&!live?.config?.enabled&&pumpsRunning){setMessage('Hentikan pencampuran manual sebelum mengaktifkan otomatis.');return;}saving.current=true;++version.current;setBusy(true);setMessage('');try{const data=await api.saveAutomaticNutrients(deviceId,{...(enabled || !live?.config?.enabled ? draft : live.config),enabled,ppmEnabled:true,phEnabled:true,stages:[],plantedOn:undefined,fromDay:undefined,toDay:undefined,settleSeconds:60,maxCycles:100});setDraft(data.config||defaults);setLive(data);setMessage(enabled?'Otomatis aktif.':'Pengaturan tersimpan, otomatis nonaktif.');}catch(e){setMessage((e as Error).message);}finally{saving.current=false;setBusy(false);}}
  const fields = [
    ['ppmMin','Min Target TDS (ppm)',1,10000],
    ['ppmMax','Max Target TDS (ppm)',1,10000],
    ['phMin','Min Target pH',0.01,13.99],
    ['phMax','Max Target pH',0.01,13.99],
  ] as const;
  return <section className="card" style={{padding:16,marginBottom:16}}>
    <h3>Campur Nutrisi</h3>
    <form onSubmit={e=>{e.preventDefault();void save(!!live?.config?.enabled);}}>
      <fieldset disabled={busy||!ready}>
        <legend>Target air</legend>
        <div className="form-grid">{fields.map(([key,label,min,max])=><label className="field" key={key}>
          {label}<input type="number" required min={min} max={max} step="any" value={draft[key]??''}
            onChange={e=>setDraft({...draft,[key]:Number(e.target.value)})}/>
        </label>)}</div>
        <label className="field">Lama A+B sekali jalan (otomatis)
          <input type="number" min={1} max={60} step={1} required value={draft.abRunSeconds??1}
            onChange={e=>setDraft({...draft,abRunSeconds:Number(e.target.value)})}/>
          <span className="hint">Detik. A+B bersama; jeda 60 detik. Volume belum diukur.</span>
        </label>
        <label><input type="checkbox" role="switch" checked={!!live?.config?.enabled}
          onChange={e=>void save(e.target.checked)}/> Mode Otomatis</label>
      </fieldset>
      <p role="status">{message||live?.state?.message}</p>
      <button type="submit" className="btn primary" disabled={busy||!ready}>{busy?'Menyimpan...':'Simpan Pengaturan'}</button>
    </form>
    {live?.config?.enabled&&live.state?.requiresReview&&<button type="button" className="btn primary" disabled={busy||!ready} onClick={()=>void save(true)}>Lanjutkan Otomatis</button>}
    <NutrientPumpProcess key={deviceId} deviceId={deviceId} automatic={!!live?.config?.enabled}
      message={live?.state?.message} onRunningChanged={setPumpsRunning} onChanged={async()=>{
        ++version.current;setMessage('');
        try{setLive(await api.automaticNutrients(deviceId));}catch{setMessage('Mode terbaru belum bisa diperbarui.');}
      }}/>
  </section>;
}
