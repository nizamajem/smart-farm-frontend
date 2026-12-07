'use client';
import {useEffect,useState} from 'react';
import {Cylinder} from 'lucide-react';
import {api} from '@/lib/api';
import type {TankStatus} from '@/lib/types';

export default function TankLevelsStrip({deviceId,soil}:{deviceId:number;soil:boolean}) {
  const [tanks,setTanks]=useState<TankStatus[]>([]);
  useEffect(()=>{
    let active=true,pending=false;
    setTanks([]);
    async function load(){
      if(pending)return;pending=true;
      try{const data=await api.accessoryStatus(deviceId);if(active)setTanks(data.tanks||[]);}
      catch{if(active)setTanks([]);}finally{pending=false;}
    }
    void load();const timer=setInterval(()=>void load(),10000);
    return()=>{active=false;clearInterval(timer);};
  },[deviceId]);
  const names=[['main','Utama'],['a','Larutan A'],['b','Larutan B']] as const;
  return <section aria-label="Level Air Tandon"><h3>Level Air Tandon</h3>
    <div className="farm-metrics" style={{gridTemplateColumns:'repeat(3,minmax(0,1fr))'}}>
      {names.filter(([key])=>!soil||key==='main').map(([key,label])=>{
        const raw=tanks.find(t=>t.key===key)?.percent;
        const percent=typeof raw==='number'&&Number.isFinite(raw)&&raw>=0&&raw<=100?raw:null;
        return <div key={key} className="farm-metric" aria-label={`Level Tandon ${label}`} style={{backgroundColor:'#258DD80C'}}>
          <span className="farm-metric-label"><Cylinder size={18} style={{color:'#258DD8',flexShrink:0}}/>{label}</span>
          <strong>{percent==null?'--':`${percent.toLocaleString('id-ID',{maximumFractionDigits:1})}%`}</strong>
        </div>;
      })}
    </div>
  </section>;
}
