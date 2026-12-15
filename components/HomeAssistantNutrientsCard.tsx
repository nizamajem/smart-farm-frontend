'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Device, HaNutrientMap, HaState } from '@/lib/types';

const fields: [keyof HaNutrientMap, string][] = [
  ['enabled', 'AB Mix Otomatis'], ['targetPpm', 'Min Target TDS aplikasi / Target TDS HA'],
  ['ppmMin', 'Batas minimum TDS'], ['ppmMax', 'Batas maksimum TDS'],
  ['phEnabled', 'pH Otomatis (nyala / mati)'], ['phMin', 'pH Minimum'], ['phMax', 'pH Maksimum'],
  ['phRunSeconds', 'Durasi dosis pH (detik, opsional)'], ['phSettleSeconds', 'Waktu pengadukan pH (detik, opsional)'],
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
  const [advanced, setAdvanced] = useState(!!(device.haNutrients?.ppmMin || device.haNutrients?.ppmMax));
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
      const next = await api.setHaNutrients(device.id, { ...map, targetPh: '', enabled: map.enabled || '' });
      setMap(next.haNutrients || {}); setSaved(next.haNutrients || {});
      setMessage('Pemetaan disimpan. Parameter di aplikasi mengikuti Home Assistant.');
      onSaved();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="card">
    <div className="card-head"><div><h2>Otomatis AB Mix dan pH melalui Home Assistant</h2>
      <p className="muted small">Pilih kontrol yang dipakai otomatisasi HA greenhouse ini. Aplikasi membaca dan mengubah nilai yang sama; otomatisasi tetap berjalan di HA saat aplikasi ditutup.</p>
    </div><button className="btn sm" disabled={busy || loading} onClick={refresh}>Muat ulang entity</button></div>
    <p className="muted small">AB Mix dan pH memakai sakelar otomatis masing-masing di HA. Durasi memakai satuan detik. Pilihan GH1/GH2 mengisi formulir; tekan Simpan untuk menerapkannya ke greenhouse ini.</p>
    <div className="ha-relay-settings-actions">
      <button className="btn" disabled={busy} onClick={() => {setMap(m => ({...m, ...preset('gh1'), ppmMin: '', ppmMax: ''}));setAdvanced(false);}}>Isi entity GH1</button>
      <button className="btn" disabled={busy} onClick={() => {setMap(m => ({...m, ...preset('gh2'), ppmMin: '', ppmMax: ''}));setAdvanced(false);}}>Isi entity GH2</button>
      <button className="btn" disabled={busy} onClick={() => setAdvanced(v => !v)}>{advanced ? 'Tutup batas TDS' : 'Pilihan batas TDS min-maks'}</button>
    </div>
    <p className="muted small">Khusus pH, petakan pH Otomatis serta pH Minimum dan Maksimum sesuai entity di HA. pH di bawah minimum memicu pH Up; di atas maksimum memicu pH Down sesuai otomatisasi HA.</p>
    {(['ab', 'ph'] as const).map(group => <div key={group}><h3>{group === 'ph' ? 'Kontrol pH' : 'Kontrol AB Mix'}</h3><div className="form-grid">{fields.filter(([key]) => group === 'ph' ? key.startsWith('ph') : !key.startsWith('ph') && (advanced || !['ppmMin', 'ppmMax'].includes(key))).map(([key, label]) => {
      const domain = ['enabled', 'phEnabled'].includes(key) ? 'input_boolean.' : 'input_number.';
      const choices = entities.filter(e => e.entity_id.startsWith(domain));
      return <label className="field" key={key}>{label}
        <select value={map[key] || ''} disabled={busy || loading} onChange={e => setMap(m => ({...m, [key]: e.target.value}))}>
          <option value="">Belum dipetakan</option>
          {map[key] && !choices.some(e => e.entity_id === map[key]) && <option value={map[key]}>{map[key]} · belum ditemukan</option>}
          {choices.map(e => <option key={e.entity_id} value={e.entity_id}>{e.attributes.friendly_name || e.entity_id} — {e.entity_id}</option>)}
        </select>
        <input aria-label={`ID entity ${label}`} value={map[key] || ''} disabled={busy} autoCapitalize="none" spellCheck={false} placeholder={`${domain}nama_parameter`} onChange={e => setMap(m => ({...m, [key]: e.target.value.trim()}))}/>
      </label>;
    })}</div></div>)}
    {error && <p className="alert error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <div className="ha-relay-settings-actions">
      <button className="btn" disabled={busy || !Object.keys(map).length} onClick={() => setMap({})}>Lepas pemetaan</button>
      <button className="btn primary" disabled={busy || !dirty} onClick={save}>{busy ? 'Menyimpan…' : 'Simpan pemetaan otomatis'}</button>
    </div>
  </section>;
}
