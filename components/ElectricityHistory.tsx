'use client';
import { useState } from 'react';
import { ChevronDown, Zap } from 'lucide-react';
import type { SensorReading } from '@/lib/types';

const num = (v?: number | null) => v == null ? '--' : v.toLocaleString('id-ID', {maximumFractionDigits:3});
const time = (v: string) => new Date(v).toLocaleString('id-ID', {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});

export default function ElectricityHistory({rows}: {rows: SensorReading[]}) {
  const [source, setSource] = useState<'blower' | 'system'>('blower');
  const power = source === 'blower' ? 'mcbPower' : 'systemPower';
  const energy = source === 'blower' ? 'mcbEnergy' : 'systemEnergy';
  const meter = source === 'blower' ? 'mcbEnergyMeter' : 'systemEnergyMeter';
  const groups = new Map<number, SensorReading[]>();
  for (const r of rows) if (r[power] != null || r[energy] != null) groups.set(r.deviceId, [...(groups.get(r.deviceId) || []),r]);
  return <section aria-label="Riwayat listrik"><div className="farm-electric-tabs" role="group" aria-label="Pilih meter listrik">{(['blower','system'] as const).map(s => <button type="button" className={`btn ${s===source?'primary':''}`} aria-pressed={s===source} key={s} onClick={()=>setSource(s)}>{s==='blower'?'Listrik blower':'Listrik sistem'}</button>)}</div>
    <p className="muted small">W menunjukkan daya saat dicatat. kWh menunjukkan energi yang terpakai. Kedua meter dicatat terpisah.</p>
    {!groups.size && <div className="card farm-empty"><Zap size={32}/><h3>Belum ada riwayat listrik {source==='blower'?'blower':'sistem'}</h3><p>Hubungkan sensor daya dan energi meter di pengaturan listrik, lalu tunggu pencatatan berikutnya.</p></div>}
    {[...groups].map(([id, records])=>{
      const ordered = [...records].sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt));
      const samples = ordered.filter(r=>r[energy]!=null && r[meter]);
      let usage=0, pairs=0, interrupted=false;
      for(let i=1;i<samples.length;i++) {const a=samples[i-1],b=samples[i]; if(a[meter]!==b[meter] || b[energy]!<a[energy]!) {interrupted=true;continue;} usage+=b[energy]!-a[energy]!;pairs++;}
      const latest=ordered.at(-1)!;
      const watts=ordered.flatMap(r=>r[power]==null?[]:[r[power]!]);
      return <article key={id} className="card farm-electric-card"><div className="farm-history-head"><h3>{latest.deviceName || `Panel ${id}`} · {source==='blower'?'Blower':'Sistem'}</h3><Zap size={22}/></div>
        <p className="muted small">{time(ordered[0].createdAt)} - {time(latest.createdAt)}</p>
        <div className="farm-electric-stats"><div><small>Pemakaian tercatat</small><strong>{pairs ? num(usage) : '--'} <small>kWh</small></strong></div><div><small>Daya terakhir</small><strong>{num(latest[power])} <small>W</small></strong></div><div><small>Daya tertinggi</small><strong>{watts.length?num(Math.max(...watts)):'--'} <small>W</small></strong></div><div><small>Angka meter terakhir</small><strong>{num(latest[energy])} <small>kWh</small></strong></div></div>
        <p className="muted small">Pemakaian dihitung dari selisih bacaan meter dalam data yang dimuat. {interrupted?'Ada reset/pergantian meter; pemakaian hanya mencakup bagian yang dapat dibandingkan.':pairs?'Rentang ini mengikuti waktu pencatatan yang tersedia.':'Perlu minimal dua bacaan energi dari meter yang sama.'}</p>
        <details><summary className="farm-electric-summary">Lihat detail {ordered.length} catatan <ChevronDown size={18}/></summary><div className="farm-electric-records">{[...ordered].reverse().map(r=><div className="farm-electric-record" key={r.id}><time dateTime={r.createdAt}>{time(r.createdAt)}</time><span>Daya <b>{num(r[power])} W</b></span><span>Angka meter <b>{num(r[energy])} kWh</b></span></div>)}</div></details>
      </article>;
    })}
    {!!rows.length && <p className="muted small">Gunakan “Muat data lebih lama” untuk melengkapi periode yang dipilih. Data lama sebelum pencatatan energi tersedia tetap kosong.</p>}
  </section>;
}
