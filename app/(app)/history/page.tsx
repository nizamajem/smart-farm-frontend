'use client';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Mascot from '@/components/Mascot';
import { api } from '@/lib/api';
import type { Device, SensorReading } from '@/lib/types';

const number = (n?: number | null) => n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('id-ID', {maximumFractionDigits: 2});
const dateText = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const clock = (date: Date) => `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
const hourLabel = (date: Date) => `${String(date.getHours()).padStart(2,'0')}:00–${String(date.getHours()).padStart(2,'0')}:59`;

function QuarterDetails({group}: {group: SensorReading[]}) {
  const hour = new Date(group[0].createdAt); hour.setMinutes(0,0,0);
  return <div className="farm-history-detail"><p className="muted small">Bacaan terakhir setiap 15 menit. Tanda — berarti belum ada data.</p>{[0,15,30,45].map(minute => {
    const slot = new Date(hour); slot.setMinutes(minute);
    const row = group.find(r => Math.floor(new Date(r.createdAt).getMinutes()/15)*15 === minute);
    const values: [string, number | null | undefined, string][] = row ? [
      ['pH air',row.ph,''],['Nutrisi (TDS)',row.tds,'ppm'],
      ['Suhu air',row.waterTemperature,'°C'],['Suhu udara',row.temperature,'°C'],
      ['Kelembapan udara',row.humidity,'%'],['Kelembapan tanah',row.soilMoisture,'%'],
      ['Cahaya',row.lightLux,'lux'],['EC air',row.conductivity,'µS/cm'],
      ['Aliran air masuk',row.flowIn,'L/menit'],['Aliran air keluar',row.flowOut,'L/menit'],
      ['Total meter air',row.flowOutTotal,'liter'],
    ] : [];
    return <div className="farm-history-quarter" key={minute}><strong>{clock(slot)}</strong>{row ? <><small>Terbaca pukul {clock(new Date(row.createdAt))}</small><dl>{values.filter(([,v],i)=>i<2 || v!=null).map(([label,value,unit])=><div key={label}><dt>{label}</dt><dd>{number(value)} {unit}</dd></div>)}</dl></> : <p className="muted">— Belum ada bacaan</p>}</div>;
  })}</div>;
}

export default function HistoryPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [selected, setSelected] = useState('');
  const [period, setPeriod] = useState('today');
  const [date, setDate] = useState(() => dateText(new Date()));
  const [rows, setRows] = useState<SensorReading[]>([]);
  const [busy, setBusy] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const range = useRef({from:'',to:''});
  const generation = useRef(0);
  const pending = useRef(false);
  useEffect(() => { let active = true; api.devices().then(next => {if (active) setDevices(next);}).catch(() => {}); return () => {active = false;}; }, []);
  async function fetchRows(more = false) {
    if (more && pending.current) return;
    const version = ++generation.current; pending.current = true; setBusy(true); setError('');
    if (!more) {
      setRows([]); setHasMore(false);
      const now = new Date();
      const start = period === 'date' ? new Date(`${date}T00:00:00`) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - (period === 'week' ? 6 : 0));
      const end = period === 'date' ? new Date(start.getFullYear(), start.getMonth(), start.getDate()+1) : now;
      range.current = {from:start.toISOString(),to:new Date(Math.min(end.getTime(),now.getTime())).toISOString()};
    }
    try {
      const next = await api.readingHistory(range.current.from,range.current.to,more ? rows.length : 0,selected ? Number(selected) : undefined);
      if (version === generation.current) {setRows(more ? [...rows,...next] : next);setHasMore(next.length === 200);}
    } catch (e) { if (version === generation.current) setError((e as Error).message); }
    finally { if (version === generation.current) {pending.current = false;setBusy(false);} }
  }
  useEffect(() => { fetchRows(); return () => {++generation.current;}; }, [selected,period,date]);
  const groups = new Map<string, SensorReading[]>();
  for (const row of [...rows].sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    const time = new Date(row.createdAt);
    const key = `${row.deviceId}:${dateText(time)}:${time.getHours()}`;
    const group = groups.get(key) ?? []; group.push(row); groups.set(key,group);
  }
  return <>
    <section className="farm-hero"><div><span className="farm-eyebrow">CATATAN KEBUNMU</span><h1>Riwayat semua panel</h1><p>Pantau kondisi air dan sensor dari waktu ke waktu.</p></div><Mascot scene="water" eager /></section>
    <section className="card farm-history-filters" aria-label="Filter riwayat">
      <label className="field">Panel<select value={selected} onChange={e => setSelected(e.target.value)}><option value="">Semua panel</option>{devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label className="field">Periode<select value={period} onChange={e => setPeriod(e.target.value)}><option value="today">Hari ini</option><option value="week">7 hari</option><option value="date">Pilih tanggal</option></select></label>
      {period === 'date' ? <label className="field">Tanggal<input type="date" value={date} max={dateText(new Date())} required onChange={e => { if (e.target.value) setDate(e.target.value); }} /></label> : <button className="btn" onClick={() => fetchRows()} disabled={busy}><RefreshCw size={18} />Perbarui</button>}
    </section>
    {error && <div className="alert error" role="alert">{error}<button className="btn" disabled={busy} onClick={() => fetchRows()}>Coba lagi</button></div>}
    {!busy && !error && !rows.length && <div className="card farm-empty"><Mascot scene="water" /><h2>Belum ada pembacaan</h2><span className="muted">Coba periode lain.</span></div>}
    {busy && !rows.length && <div className="card muted" role="status">Memuat riwayat...</div>}
    {!!rows.length && <><div className="section-title"><h2>Ringkasan per jam</h2><span className="muted small">Ketuk untuk rincian 15 menit</span></div><div className="farm-history-grid">{[...groups.entries()].map(([key, group]) => {
      const latest = group[0], deviceName = latest.deviceName ?? devices.find(d => d.id === latest.deviceId)?.name ?? `Panel ${latest.deviceId}`;
      return <details className="farm-history-card" key={key}>
        <summary><div className="farm-history-head"><strong>{deviceName}</strong><time dateTime={latest.createdAt}>{new Date(latest.createdAt).toLocaleDateString('id-ID',{day:'numeric',month:'short'})} / {hourLabel(new Date(latest.createdAt))}</time></div>
          <div className="farm-history-values"><div><span>pH Air</span><strong>{number(latest.ph)}</strong></div><div><span>TDS</span><strong>{number(latest.tds)} <small>ppm</small></strong></div><ChevronDown size={20} /></div>
        </summary>
        <QuarterDetails group={group} />
      </details>;
    })}</div></>}
    {hasMore && <button className="btn" disabled={busy} style={{marginTop:20}} onClick={() => fetchRows(true)}>{busy ? 'Memuat...' : 'Muat data lebih lama'}</button>}
  </>;
}
