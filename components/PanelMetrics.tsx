'use client';
import { useEffect, useState } from 'react';
import { AirVent, ArrowDown, ArrowUp, Droplets, Leaf, Sun, Thermometer } from 'lucide-react';
import { timeAgo } from '@/lib/format';
import { api } from '@/lib/api';
import type { Device, SensorReading } from '@/lib/types';
import TankLevelsStrip from './TankLevelsStrip';

const number = (n?: number | null) => n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: 1 });

function Trend({ rows, metric, color, label }: { rows: SensorReading[]; metric: keyof SensorReading; color: string; label: string }) {
  const values = rows.map(row => ({ value: row[metric], time: Date.parse(row.createdAt) })).filter((p): p is {value: number; time: number} => typeof p.value === 'number' && Number.isFinite(p.value) && Number.isFinite(p.time)).sort((a,b) => a.time - b.time);
  if (values.length < 2) return <small>Data terkini</small>;
  const min = Math.min(...values.map(p => p.value)), max = Math.max(...values.map(p => p.value));
  const start = values[0].time, span = values.at(-1)!.time - start;
  const points = values.map((p,i) => `${span ? (p.time - start) / span * 140 : i / (values.length - 1) * 140},${max === min ? 13 : 24 - (p.value - min) / (max - min) * 22}`).join(' ');
  return <svg className="farm-sparkline" viewBox="0 0 140 26" preserveAspectRatio="none" role="img" aria-label={`Tren ${label}`}><polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>;
}

export default function PanelMetrics({ device }: { device: Device }) {
  const [rows, setRows] = useState<SensorReading[]>([]);
  useEffect(() => {
    let mounted = true, pending = false;
    const load = async () => {
      if (pending) return; pending = true;
      try {const result=await api.readings(device.id,24);if(mounted)setRows(result);}
      catch {if(mounted)setRows([]);}
      pending = false;
    };
    load(); const timer = setInterval(load, 10000);
    return () => { mounted = false; clearInterval(timer); };
  }, [device.id]);
  const r = device.latestReading;
  const metrics = [
    { key: 'waterTemperature', label: 'Suhu Air', value: r?.waterTemperature, unit: '°C', Icon: Thermometer, color: '#258DD8' },
    { key: 'temperature', label: 'Rata-rata Suhu GH', value: r?.temperature, unit: '°C', Icon: Thermometer, color: '#E88915' },
    { key: 'humidity', label: 'Rata-rata Kelembapan Udara', value: r?.humidity, unit: '% RH', Icon: AirVent, color: '#258DD8' },
    { key: 'lightLux', label: 'Cahaya', value: r?.lightLux, unit: 'lux', Icon: Sun, color: '#C98B17' },
    { key: 'ph', label: 'pH Air', value: r?.ph, unit: 'pH', Icon: Droplets, color: '#009B8D' },
    { key: 'tds', label: 'TDS', value: r?.tds, unit: 'ppm', Icon: Leaf, color: '#4CA65A' },
    { key: 'flowOutTotal', label: device.growingMedium === 'soil' ? 'Air penyiraman' : 'Larutan terpakai', value: r?.flowOutTotal, unit: 'liter', Icon: ArrowDown, color: '#079FB4' },
    { key: 'flowOut', label: 'Debit keluar', value: r?.flowOut, unit: 'L/menit', Icon: ArrowUp, color: '#5264B8' },
  ] as const;
  const help: Record<string, string> = {
    waterTemperature: 'Suhu air terpisah dari suhu udara greenhouse.', temperature: 'Rata-rata sensor suhu GH terisi yang tersedia.', humidity: 'Kelembapan udara membantu menilai kebutuhan ventilasi.',
    lightLux: 'Pantau cahaya yang diterima sensor sepanjang hari.', ph: 'Periksa pH sebelum menambah larutan penaik atau penurun pH.',
    tds: 'Bandingkan kepekatan nutrisi dengan target tanaman dan fase tumbuh.',
    flowOutTotal: 'Total volume yang tercatat oleh sensor, bukan sisa air tandon.', flowOut: 'Periksa aliran saat pompa atau katup dibuka.',
  };
  const water = ['waterTemperature','ph','tds'];
  const group = (label:string, waterGroup:boolean) => <><h3>{label}</h3><div className="farm-metrics" style={waterGroup?{gridTemplateColumns:'repeat(3,minmax(0,1fr))'}:undefined}>
    {metrics.filter(m=>water.includes(m.key)===waterGroup).map(({key,label,value,unit,Icon,color})=><div key={key} className="farm-metric" style={{backgroundColor:`${color}0C`}}>
      <span className="farm-metric-label"><Icon size={18} style={{color}}/>{label}</span>
      <strong>{number(value)} <small>{unit}</small></strong>
      {!waterGroup&&<><small>{help[key]}</small>{value==null?<small>Belum ada data</small>:<Trend rows={rows} metric={key} color={color} label={label}/>}</>}
    </div>)}
  </div></>;
  return <section aria-label="Ringkasan kondisi kebun">
    <p className="muted small" role="status">{r?.createdAt?`Data sensor diperbarui ${timeAgo(r.createdAt)}.`:'Data sensor belum masuk. Periksa sambungan alat.'}</p>
    {group('Kondisi Air',true)}
    <TankLevelsStrip deviceId={device.id} soil={device.growingMedium==='soil'}/>
    {group('Monitoring Sensor Lainnya',false)}
  </section>;
}
