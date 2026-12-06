'use client';
import { useEffect, useState } from 'react';
import { AirVent, ArrowDown, ArrowUp, Droplets, Leaf, Sun, Thermometer, Zap } from 'lucide-react';
import { timeAgo } from '@/lib/format';
import { api } from '@/lib/api';
import type { Device, HaMcbStatus, SensorReading } from '@/lib/types';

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
  const [mcb, setMcb] = useState<HaMcbStatus | null>(null);
  const [rows, setRows] = useState<SensorReading[]>([]);
  useEffect(() => {
    let mounted = true, pending = false;
    const load = async () => {
      if (pending) return; pending = true;
      const results = await Promise.allSettled([api.haMcbStatus(device.id), api.readings(device.id, 24)]);
      if (mounted) {
        setMcb(results[0].status === 'fulfilled' ? results[0].value : null);
        setRows(results[1].status === 'fulfilled' ? results[1].value : []);
      }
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
    { key: 'power', label: 'Listrik blower', value: mcb?.power?.value, unit: 'W', Icon: Zap, color: '#EF7046' },
    { key: 'systemPower', label: 'Listrik sistem', value: mcb?.system?.power?.value, unit: 'W', Icon: Zap, color: '#5264B8' },
    { key: 'flowOutTotal', label: device.growingMedium === 'soil' ? 'Air penyiraman' : 'Larutan terpakai', value: r?.flowOutTotal, unit: 'liter', Icon: ArrowDown, color: '#079FB4' },
    { key: 'flowOut', label: 'Debit keluar', value: r?.flowOut, unit: 'L/menit', Icon: ArrowUp, color: '#5264B8' },
  ] as const;
  const help: Record<string, string> = {
    waterTemperature: 'Suhu air terpisah dari suhu udara greenhouse.', temperature: 'Rata-rata sensor suhu GH terisi yang tersedia.', humidity: 'Kelembapan udara membantu menilai kebutuhan ventilasi.',
    lightLux: 'Pantau cahaya yang diterima sensor sepanjang hari.', ph: 'Periksa pH sebelum menambah larutan penaik atau penurun pH.',
    tds: 'Bandingkan kepekatan nutrisi dengan target tanaman dan fase tumbuh.', power: 'Daya blower saat ini dari Smart MCB.', systemPower: 'Daya sistem dari meter tersendiri.',
    flowOutTotal: 'Total volume yang tercatat oleh sensor, bukan sisa air tandon.', flowOut: 'Periksa aliran saat pompa atau katup dibuka.',
  };
  return <section aria-label="Ringkasan kondisi kebun"><p className="muted small" role="status">{r?.createdAt ? `Data sensor diperbarui ${timeAgo(r.createdAt)}. Bandingkan dengan target budidaya Anda.` : 'Data sensor belum masuk. Periksa daya dan sambungan alat.'}</p><div className="farm-metrics">{metrics.filter(m=>device.growingMedium !== 'soil' || !['ph','tds','waterTemperature'].includes(m.key)).map(({key, label, value, unit, Icon, color}) => <div key={key} className="farm-metric" style={{ backgroundColor: `${color}0C` }}>
    <span className="farm-metric-label"><Icon size={18} style={{ color }} />{label}</span>
    <strong>{number(value)} <small>{unit}</small></strong>
    <small>{help[key]}</small>
    {key === 'systemPower' ? <small>Energi total: {mcb?.system?.energy?.value?.toLocaleString('id-ID', {maximumFractionDigits:3}) ?? '--'} kWh<br /><a href="/history?view=electricity">Lihat riwayat listrik</a></small> : key === 'power' ? <small>Energi total: {mcb?.energy?.value?.toLocaleString('id-ID', { maximumFractionDigits: 3 }) ?? '--'} kWh<br />{number(mcb?.voltage?.value)} V · {number(mcb?.current?.value)} A<br /><a href="/history?view=electricity">Lihat riwayat listrik</a></small> : value == null ? <small>Belum ada data</small> : <Trend rows={rows} metric={key} color={color} label={label} />}
  </div>)}</div></section>;
}
