'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { BlowerConfig, BlowerStatus } from '@/lib/types';

const defaults: BlowerConfig = {enabled: false, onTemperature: 30, offTemperature: 28, schedule: null};
const defaultSchedule = {start: '10:00', end: '14:00', timeZone: 'Asia/Makassar'};

export default function AutomaticBlower({deviceId, refreshKey}: {deviceId: number; refreshKey: number}) {
  const [draft, setDraft] = useState<BlowerConfig>(defaults);
  const [live, setLive] = useState<BlowerStatus | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const generation = useRef(0);
  const saving = useRef(false);
  useEffect(() => {
    let active = true, pending = false, initialized = false;
    setReady(false);
    async function load() {
      if (pending || saving.current) return;
      pending = true;
      const request = ++generation.current;
      try {
        const next = await api.blowerAutomation(deviceId);
        if (active && request === generation.current) {
          setLive(next); setReady(true);
          if (!initialized) { setDraft(next.config); initialized = true; }
        }
      } catch (e) { if (active && request === generation.current) setError((e as Error).message); }
      finally { pending = false; }
    }
    void load();
    const timer = setInterval(load, 10000);
    return () => { active = false; clearInterval(timer); ++generation.current; };
  }, [deviceId, refreshKey]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (draft.offTemperature >= draft.onTemperature) {
      setError('Suhu mati harus lebih rendah daripada suhu menyala.'); return;
    }
    if (draft.schedule && draft.schedule.start === draft.schedule.end) {
      setError('Jam mulai dan selesai harus berbeda.'); return;
    }
    saving.current = true;
    setBusy(true); setError(''); setMessage(''); ++generation.current;
    try {
      const next = await api.saveBlowerAutomation(deviceId, draft);
      setLive(next); setDraft(next.config);
      setMessage('Pengaturan blower tersimpan.');
    } catch (e) { setError((e as Error).message); }
    finally { saving.current = false; setBusy(false); }
  }

  return <details style={{marginTop: 16}}>
    <summary>Atur otomatis blower · {live?.config.enabled ? 'Aktif' : 'Nonaktif'}</summary>
    <p className="muted small">Blower mengikuti suhu selama rentang jam yang dipilih dan mati di luar jadwal. Tanpa rentang jam, suhu diperiksa sepanjang hari.</p>
    <p role="status">{live?.state.message}</p>
    <form onSubmit={save}>
      <fieldset disabled={!ready || busy} style={{border: 0, padding: 0}}>
        <label><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({...draft, enabled: e.target.checked})}/> Mode otomatis</label>
        <div className="form-grid" style={{marginTop: 12}}>
          <label className="field">Suhu menyala di atas (°C)<input type="number" required min="1" max="60" step="any" value={draft.onTemperature} onChange={e => setDraft({...draft, onTemperature: e.target.valueAsNumber})}/></label>
          <label className="field">Suhu mati pada atau di bawah (°C)<input type="number" required min="0" max="59" step="any" value={draft.offTemperature} onChange={e => setDraft({...draft, offTemperature: e.target.valueAsNumber})}/></label>
        </div>
        <p className="muted small">Di antara dua batas suhu, kondisi blower tetap.</p>
        <label><input type="checkbox" checked={!!draft.schedule} onChange={e => setDraft({...draft, schedule: e.target.checked ? {...defaultSchedule} : null})}/> Batasi rentang jam setiap hari</label>
        {draft.schedule && <div className="form-grid" style={{marginTop: 12}}>
          <label className="field">Jam mulai<input type="time" required value={draft.schedule.start} onChange={e => setDraft({...draft, schedule: {...draft.schedule!, start: e.target.value}})}/></label>
          <label className="field">Jam selesai<input type="time" required value={draft.schedule.end} onChange={e => setDraft({...draft, schedule: {...draft.schedule!, end: e.target.value}})}/></label>
          <label className="field">Zona waktu<select value={draft.schedule.timeZone} onChange={e => setDraft({...draft, schedule: {...draft.schedule!, timeZone: e.target.value}})}>
            <option value="Asia/Jakarta">WIB (UTC+7)</option><option value="Asia/Makassar">WITA (UTC+8)</option><option value="Asia/Jayapura">WIT (UTC+9)</option>
          </select></label>
        </div>}
        {draft.schedule && <p className="muted small">Jadwal {draft.schedule.start}–{draft.schedule.end} berlaku setiap hari. Jika jam selesai lebih awal, jadwal berlanjut melewati tengah malam.</p>}
        <button className="btn primary" type="submit">{busy ? 'Menyimpan...' : 'Simpan pengaturan blower'}</button>
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <p className="muted small">Kontrol ON/OFF manual menonaktifkan mode otomatis. Pemeriksaan berjalan setiap 10 detik.</p>
  </details>;
}
