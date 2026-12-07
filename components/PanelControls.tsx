'use client';
import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { Device, HaRelayStatus } from '@/lib/types';
import SmartMcbCard from './SmartMcbCard';
import PanelAccessories from './PanelAccessories';
import Switch from './Switch';
import IrrigationSettings from './IrrigationSettings';
import PanelMetrics from './PanelMetrics';

export default function PanelControls({ device }: { device: Device }) {
  const [states, setStates] = useState<HaRelayStatus[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0), pending = useRef(false), operations = useRef(0);
  async function refresh() {
    if (pending.current || device.growingMedium === 'soil') return;
    const request = ++generation.current;
    try { const next = await api.haRelayStatus(device.id); if (request === generation.current) { setStates(next); setError(''); } }
    catch (e) { if (request === generation.current) { setStates([]); setError((e as Error).message); } }
  }
  useEffect(() => { refresh(); const timer = setInterval(refresh, 3000); return () => { clearInterval(timer); ++generation.current; }; }, [device.id,device.growingMedium]);
  async function change(relay: number, on: boolean) {
    if (pending.current && on) return;
    pending.current = true; ++operations.current; const version=++generation.current; setBusy(true); setError('');
    try { const next=await api.manualRelay(device.id, relay, on);if(version===generation.current)setStates(next); }
    catch (e) { if(version===generation.current){setStates([]); setError((e as Error).message);} }
    finally { --operations.current;pending.current=operations.current>0;setBusy(pending.current); }
  }
  return <section className="farm-control" aria-label="Kontrol panel">
    {device.growingMedium === 'soil' && <PanelMetrics device={device} />}
    <SmartMcbCard device={device} />
    <PanelAccessories device={device} />
    {device.growingMedium === 'soil' && <IrrigationSettings key={device.id} deviceId={device.id} />}
    {device.growingMedium !== 'soil' && <><div className="section-title"><h2>Relay</h2><button className="icon-btn" disabled={busy} aria-label="Perbarui relay" onClick={refresh}><RefreshCw size={19} /></button></div>
    {error && <div className="alert error" role="alert">{error}</div>}
    <div className="farm-control-grid">{['Larutan A', 'Larutan B', 'pH Up', 'pH Down'].map((name, i) => {
      const state = states.find(s => s.relay === i + 1)?.state;
      const available = state === 'on' || state === 'off';
      return <article className="farm-relay" key={name}><small>Relay {i + 1}</small><h3>{name}</h3><div className="farm-relay-footer"><span className="muted small">{available ? state === 'on' ? 'ON' : 'OFF' : 'Tidak tersedia'}</span><Switch label={`Relay ${i + 1} ${name}`} checked={state === 'on'} disabled={busy} onChange={on => change(i + 1, on)} /><button type="button" className="btn" onClick={()=>void change(i+1,false)}>Matikan</button></div></article>;
    })}</div></>}
  </section>;
}
