'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Device, HaNutrientMap, HaState } from '@/lib/types';

const fields: [keyof HaNutrientMap, string][] = [
  ['enabled', 'AB Mix Otomatis'], ['targetPpm', 'Min Target TDS aplikasi / Target TDS HA'],
  ['ppmMin', 'Batas minimum TDS'], ['ppmMax', 'Batas maksimum TDS'],
  ['targetPh', 'Target pH (satu nilai, opsional)'], ['phMin', 'Batas minimum pH'], ['phMax', 'Batas maksimum pH'],
  ['abRunSeconds', 'Durasi dosis A+B (detik)'], ['settleSeconds', 'Waktu pengadukan (detik)'],
];

function preset(gh: 'gh1' | 'gh2'): HaNutrientMap {
  return {
    enabled: `input_boolean.${gh}_ab_mix_otomatis`,
    targetPpm: `input_number.${gh}_target_tds`,
    abRunSeconds: `input_number.${gh}_durasi_dosis_ab`,
    settleSeconds: `input_number.${gh}_waktu_pengadukan_ab`,
  };
}

export default function HomeAssistantNutrientsCard({device, onSaved}: {device: Device; onSaved: () => void}) {
  const [map, setMap] = useState<HaNutrientMap>(device.haNutrients || {});
  const [saved, setSaved] = useState<HaNutrientMap>(device.haNutrients || {});
  const [entities, setEntities] = useState<HaState[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [advanced, setAdvanced] = useState(!!(device.haNutrients?.ppmMin || device.haNutrients?.targetPh || device.haNutrients?.phMin));
  const dirty = fields.some(([key]) => (map[key] || '') !== (saved[key] || ''));

  async function refresh() {
    setLoading(true);
    try { setEntities(await api.haStates('')); setError(''); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  async function save() {
    setBusy(true); setMessage(''); setError('');
    try {
      const next = await api.setHaNutrients(device.id, { ...map, enabled: map.enabled || '' });
      setMap(next.haNutrients || {}); setSaved(next.haNutrients || {});
      setMessage('Pemetaan disimpan. Parameter di aplikasi mengikuti Home Assistant.');
      onSaved();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="card">
    <div className="card-head"><div><h2>Otomatis AB Mix melalui Home Assistant</h2>
      <p className="muted small">Pilih kontrol yang dipakai otomatisasi HA greenhouse ini. Aplikasi membaca dan mengubah nilai yang sama; otomatisasi tetap berjalan di HA saat aplikasi ditutup.</p>
    </div><button className="btn sm" disabled={busy || loading} onClick={refresh}>Muat ulang entity</button></div>
    <p className="muted small">Pakai empat entity otomatis yang sudah ada di HA. Durasi memakai satuan detik. Pilihan GH1/GH2 mengisi formulir; tekan Simpan untuk menerapkannya ke greenhouse ini.</p>
    <div className="ha-relay-settings-actions">
      <button className="btn" disabled={busy} onClick={() => {setMap(preset('gh1'));setAdvanced(false);}}>Isi entity GH1</button>
      <button className="btn" disabled={busy} onClick={() => {setMap(preset('gh2'));setAdvanced(false);}}>Isi entity GH2</button>
      <button className="btn" disabled={busy} onClick={() => setAdvanced(v => !v)}>{advanced ? 'Tutup pilihan pH / batas' : 'Pilihan pH / batas min–maks'}</button>
    </div>
    {advanced && <p className="muted small">Pilih satu target atau sepasang batas min–maks. Pemetaan pH hanya dipakai jika otomatisasi HA sudah menggunakan helper pH tersebut.</p>}
    <div className="form-grid">{fields.filter(([key]) => advanced || ['enabled', 'targetPpm', 'abRunSeconds', 'settleSeconds'].includes(key)).map(([key, label]) => {
      const domain = key === 'enabled' ? 'input_boolean.' : 'input_number.';
      const choices = entities.filter(e => e.entity_id.startsWith(domain));
      return <label className="field" key={key}>{label}
        <select value={map[key] || ''} disabled={busy || loading} onChange={e => setMap(m => ({...m, [key]: e.target.value}))}>
          <option value="">Belum dipetakan</option>
          {map[key] && !choices.some(e => e.entity_id === map[key]) && <option value={map[key]}>{map[key]} · belum ditemukan</option>}
          {choices.map(e => <option key={e.entity_id} value={e.entity_id}>{e.attributes.friendly_name || e.entity_id} — {e.entity_id}</option>)}
        </select>
        <input aria-label={`ID entity ${label}`} value={map[key] || ''} disabled={busy} autoCapitalize="none" spellCheck={false} placeholder={`${domain}nama_parameter`} onChange={e => setMap(m => ({...m, [key]: e.target.value.trim()}))}/>
      </label>;
    })}</div>
    {error && <p className="alert error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <div className="ha-relay-settings-actions">
      <button className="btn" disabled={busy || !Object.keys(map).length} onClick={() => setMap({})}>Lepas pemetaan</button>
      <button className="btn primary" disabled={busy || !dirty} onClick={save}>{busy ? 'Menyimpan…' : 'Simpan pemetaan otomatis'}</button>
    </div>
  </section>;
}
