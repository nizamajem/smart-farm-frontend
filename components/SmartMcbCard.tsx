'use client';

import { Zap, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import Switch from './Switch';
import AutomaticBlower from './AutomaticBlower';
import type { Device, HaMcbStatus, HaState } from '@/lib/types';

export default function SmartMcbCard({ device, settingsOnly = false, onSaved }: { device: Device; settingsOnly?: boolean; onSaved?: () => void }) {
  const { user } = useAuth();
  const [entity, setEntity] = useState(device.haMcbEntity || '');
  const [selected, setSelected] = useState(device.haMcbEntity || '');
  const [status, setStatus] = useState<HaMcbStatus | null>(null);
  const [entities, setEntities] = useState<HaState[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [automationRevision, setAutomationRevision] = useState(0);
  const [sensorEntities, setSensorEntities] = useState<HaState[]>([]);
  const [powerEntity, setPowerEntity] = useState(device.haMcbSensors?.power || '');
  const [energyEntity, setEnergyEntity] = useState(device.haMcbSensors?.energy || '');
  const [voltageEntity, setVoltageEntity] = useState(device.haMcbSensors?.voltage || '');
  const [currentEntity, setCurrentEntity] = useState(device.haMcbSensors?.current || '');
  const [systemPowerEntity, setSystemPowerEntity] = useState(device.haMcbSensors?.systemPower || '');
  const [systemEnergyEntity, setSystemEnergyEntity] = useState(device.haMcbSensors?.systemEnergy || '');
  const generation = useRef(0);
  useEffect(() => {
    setSystemPowerEntity(device.haMcbSensors?.systemPower || '');
    setSystemEnergyEntity(device.haMcbSensors?.systemEnergy || '');
    setPowerEntity(device.haMcbSensors?.power || '');
    setEnergyEntity(device.haMcbSensors?.energy || '');
    setVoltageEntity(device.haMcbSensors?.voltage || '');
    setCurrentEntity(device.haMcbSensors?.current || '');
  }, [device.id, device.haMcbSensors?.power, device.haMcbSensors?.energy, device.haMcbSensors?.voltage, device.haMcbSensors?.current, device.haMcbSensors?.systemPower, device.haMcbSensors?.systemEnergy]);
  useEffect(() => { setEntity(device.haMcbEntity || ''); setSelected(device.haMcbEntity || ''); }, [device.haMcbEntity]);
  async function refresh() {
    const request = ++generation.current;
    try { const next = await api.haMcbStatus(device.id); if (request === generation.current) { setStatus(next); setError(''); } }
    catch (e) { if (request === generation.current) { setStatus(null); setError((e as Error).message); } }
  }
  useEffect(() => {
    if (busy || settingsOnly) return;
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => { clearInterval(timer); ++generation.current; };
  }, [device.id, entity, busy, settingsOnly]);
  async function loadEntities() {
    try { const [switches, sensors] = await Promise.all([api.haRelayEntities(), api.haStates('sensor')]); setEntities(switches.filter(e => e.entity_id.startsWith('switch.'))); setSensorEntities(sensors); setError(''); }
    catch (e) { setError((e as Error).message); }
  }
  async function saveSensors() {
    setBusy(true); setError('');
    try { await api.setMcbSensors(device.id, powerEntity, energyEntity, voltageEntity, currentEntity, systemPowerEntity, systemEnergyEntity); setMessage('Sensor listrik tersimpan.'); onSaved?.(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function save() {
    setBusy(true); setError(''); setMessage('');
    try { const next = await api.setHaMcb(device.id, selected); setEntity(next.haMcbEntity || ''); setMessage('Smart MCB tersimpan.'); onSaved?.(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function command(action: 'ON' | 'OFF') {
    setBusy(true); ++generation.current; setError(''); setMessage('');
    try { setStatus(await api.commandHaMcb(device.id, action));  }
    catch (e) { setStatus(null); setError((e as Error).message); }
    finally { setBusy(false); setAutomationRevision(value => value + 1); }
  }
  const available = status?.state === 'on' || status?.state === 'off';
  const label = busy ? 'Memproses…' : !entity ? 'Belum terhubung' : status?.state === 'on' ? 'Menyala' : status?.state === 'off' ? 'Mati' : 'Tidak tersedia';
  return <section className="card smart-mcb-card" aria-label="Smart MCB Blower">
    {!settingsOnly && <><div className="farm-mcb-row"><span className="smart-mcb-icon"><Zap size={25} /></span><div><h3>Blower / Kipas GH</h3><small role="status">{busy ? 'Memproses...' : available ? status?.state === 'on' ? 'ON' : 'OFF' : 'Tidak tersedia'}</small></div><Switch label="Smart MCB" checked={status?.state === 'on'} disabled={busy || !available} onChange={on => command(on ? 'ON' : 'OFF')} />{!available && <button className="icon-btn" disabled={busy} onClick={refresh} aria-label="Perbarui status MCB"><RefreshCw size={18} /></button>}</div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8,marginTop:12}}>{([['power','Daya blower','W'],['energy','Energi total','kWh'],['voltage','Tegangan','V'],['current','Arus','A']] as const).map(([key,title,unit])=><div key={key}><small className="muted">{title}</small><div><strong>{status?.[key]?.value?.toLocaleString('id-ID', { maximumFractionDigits: 3 }) ?? '\u2014'}</strong> {unit}</div></div>)}</div>
    <div style={{borderTop:'1px solid var(--border)',marginTop:12,paddingTop:12}}><h4 style={{margin:'0 0 8px'}}>Listrik sistem</h4><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}><div><small className="muted">Daya sistem</small><div><strong>{status?.system?.power?.value?.toLocaleString('id-ID') ?? '--'}</strong> W</div></div><div><small className="muted">Energi total sistem</small><div><strong>{status?.system?.energy?.value?.toLocaleString('id-ID', {maximumFractionDigits:3}) ?? '--'}</strong> kWh</div></div></div><a href="/history?view=electricity">Lihat riwayat dan detail listrik</a></div>
    <AutomaticBlower key={device.id} deviceId={device.id} refreshKey={automationRevision}/>
    </>}
    {message && <small role="status">{message}</small>}
    {error && <small role="alert">{error}</small>}
    {settingsOnly && user?.role === 'admin' && <details className="farm-mcb-settings" onToggle={e => { if (e.currentTarget.open) loadEntities(); }}><summary>Blower / Kipas GH · Pengaturan Smart MCB</summary><div className="simple-mix-form" style={{ marginTop: 12 }}><label className="field">Blower / Kipas GH — Entity Smart MCB (ON/OFF)<select value={selected} disabled={busy} onChange={e => setSelected(e.target.value)}><option value="">Tidak dipetakan</option>{selected && !entities.some(e => e.entity_id === selected) && <option value={selected}>{selected}</option>}{entities.map(e => <option key={e.entity_id} value={e.entity_id}>{e.attributes.friendly_name || e.entity_id} · {e.entity_id}</option>)}</select></label><button className="btn" disabled={busy || selected === entity} onClick={save}>Simpan MCB</button>{(['power', 'energy', 'voltage', 'current'] as const).map(key => { const value = key === 'power' ? powerEntity : key === 'energy' ? energyEntity : key === 'voltage' ? voltageEntity : currentEntity; const options = sensorEntities.filter(e => ({power:['W','kW'],energy:['Wh','kWh'],voltage:['V','mV','kV'],current:['A','mA']}[key]).includes(e.attributes.unit_of_measurement || '')); return <label className="field" key={key}>{{power:'Daya (W/kW)',energy:'Energi total blower (Wh/kWh)',voltage:'Tegangan (V)',current:'Arus (A)'}[key]}<select value={value} disabled={busy} onChange={e => (key === 'power' ? setPowerEntity : key === 'energy' ? setEnergyEntity : key === 'voltage' ? setVoltageEntity : setCurrentEntity)(e.target.value)}><option value="">Belum dipilih</option>{value && !options.some(e => e.entity_id === value) && <option value={value}>{value}</option>}{options.map(e => <option key={e.entity_id} value={e.entity_id}>{e.attributes.friendly_name || e.entity_id}</option>)}</select></label>; })}<h4>Listrik sistem - meter terpisah</h4><p className="muted small">Pilih sensor meter sistem. Pemakaian blower dicatat dari Smart MCB blower di atas.</p>{(['systemPower', 'systemEnergy'] as const).map(key => { const value = key === 'systemPower' ? systemPowerEntity : systemEnergyEntity; const units = key === 'systemPower' ? ['W','kW'] : ['Wh','kWh']; const options = sensorEntities.filter(e => units.includes(e.attributes.unit_of_measurement || '')); return <label className="field" key={key}>{key === 'systemPower' ? 'Daya sistem (W/kW)' : 'Energi total sistem (Wh/kWh)'}<select disabled={busy} value={value} onChange={e => (key === 'systemPower' ? setSystemPowerEntity : setSystemEnergyEntity)(e.target.value)}><option value="">Belum dipilih</option>{value && !options.some(e => e.entity_id === value) && <option value={value}>{value}</option>}{options.map(e => <option key={e.entity_id} value={e.entity_id}>{e.attributes.friendly_name || e.entity_id}</option>)}</select></label>; })}<button className="btn" disabled={busy} onClick={saveSensors}>Simpan Sensor Listrik</button></div></details>}
    {!settingsOnly && !entity && user?.role !== 'admin' && <small className="muted">Minta admin menghubungkan entity Smart MCB.</small>}
  </section>;
}
