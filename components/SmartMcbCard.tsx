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
  const generation = useRef(0);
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
    try { const switches = await api.haRelayEntities(); setEntities(switches.filter(e => e.entity_id.startsWith('switch.'))); setError(''); }
    catch (e) { setError((e as Error).message); }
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
    <AutomaticBlower key={device.id} deviceId={device.id} refreshKey={automationRevision}/>
    </>}
    {message && <small role="status">{message}</small>}
    {error && <small role="alert">{error}</small>}
    {settingsOnly && user?.role === 'admin' && <details className="farm-mcb-settings" onToggle={e => { if (e.currentTarget.open) loadEntities(); }}><summary>Blower / Kipas GH · Pengaturan Smart MCB</summary><div className="simple-mix-form" style={{ marginTop: 12 }}><label className="field">Blower / Kipas GH — Entity Smart MCB (ON/OFF)<select value={selected} disabled={busy} onChange={e => setSelected(e.target.value)}><option value="">Tidak dipetakan</option>{selected && !entities.some(e => e.entity_id === selected) && <option value={selected}>{selected}</option>}{entities.map(e => <option key={e.entity_id} value={e.entity_id}>{e.attributes.friendly_name || e.entity_id} · {e.entity_id}</option>)}</select></label><button className="btn" disabled={busy || selected === entity} onClick={save}>Simpan MCB</button></div></details>}
    {!settingsOnly && !entity && user?.role !== 'admin' && <small className="muted">Minta admin menghubungkan entity Smart MCB.</small>}
  </section>;
}
