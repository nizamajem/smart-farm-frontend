import type {
  ActivityPage,
  ActivitySummary,
  AppRelease,
  AuthResponse,
  Device,
  HaEntityMap,
  HaRelayMap,
  HaNutrientMap,
  HaRelayStatus,
  HaMcbStatus,
  NutrientRecipe, NutrientStatus, MixPlan, PumpChannel, PumpCalibration, PhPlan,
  HaHealth,
  HaState,
  HaSyncResult,
  IntegrationsStatus,
  LogChannel,
  LogEntry,
  LogStats,
  MqttCredentials,
  RelayCommand,
  Role,
  SensorReading,
  User,
} from './types';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';
const TOKEN_KEY = 'smartfarm_token';

export const tokenStore = {
  get: () => (typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'x-client': 'web',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, `Tidak bisa terhubung ke server (${API_URL})`);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw new ApiError(res.status, msg ?? `HTTP ${res.status}`);
  }
  return body as T;
}

/** Unggah APK lewat XHR (fetch belum mendukung progres unggahan). */
function uploadRequest<T>(
  path: string,
  payload: FormData | string,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let sent = 0;
    const cleanup = () => {
      settled = true;
      clearTimeout(idle);
      signal?.removeEventListener('abort', cancel);
    };
    const fail = (error: ApiError) => {
      if (settled) return;
      cleanup();
      reject(error);
      xhr.abort();
    };
    const cancel = () => fail(new ApiError(499, 'Permintaan dibatalkan. Periksa riwayat versi sebelum mengunggah ulang.'));
    const watch = (processing = false) => {
      clearTimeout(idle);
      idle = setTimeout(() => fail(new ApiError(408, processing
        ? 'Server belum mengonfirmasi unggahan setelah 90 detik. Periksa riwayat versi sebelum mengunggah ulang.'
        : 'Unggahan tidak bergerak selama 90 detik. Periksa koneksi lalu coba lagi.')), 90_000);
    };
    xhr.open('POST', `${API_URL}${path}`);
    if (typeof payload === 'string') xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 10 * 60 * 1000;
    const token = tokenStore.get();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('x-client', 'web');
    xhr.upload.onprogress = (e) => {
      if (settled) return;
      if (e.loaded > sent) { sent = e.loaded; watch(e.lengthComputable && e.loaded >= e.total); }
      if (e.lengthComputable && e.total > 0) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.upload.onload = () => { if (!settled) { onProgress(100); watch(true); } };
    xhr.onload = () => {
      if (settled) return;
      let body: { message?: string | string[] } | null = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) {
        if (!body || typeof body !== 'object') return fail(new ApiError(502, 'Jawaban server tidak lengkap. Periksa riwayat versi sebelum mengunggah ulang.'));
        cleanup();
        return resolve(body as T);
      }
      const msg =
        xhr.status === 413
          ? 'Berkas terlalu besar untuk diunggah'
          : Array.isArray(body?.message)
            ? body.message.join(', ')
            : body?.message ?? `HTTP ${xhr.status}`;
      fail(new ApiError(xhr.status, msg));
    };
    xhr.onerror = () => fail(new ApiError(0, 'Koneksi terputus saat mengunggah. Periksa koneksi lalu coba lagi.'));
    xhr.ontimeout = () => fail(new ApiError(408, 'Batas waktu unggah 10 menit tercapai. Periksa riwayat versi sebelum mengunggah ulang.'));
    xhr.onabort = cancel;
    if (signal?.aborted) { cancel(); return; }
    signal?.addEventListener('abort', cancel, {once:true});
    watch();
    try { xhr.send(payload); } catch { fail(new ApiError(0, 'Tidak bisa mengirim bagian unggahan.')); }
  });
}

/** Send small replay-safe parts so a failed transfer does not restart a 63 MB APK. */
async function uploadRelease(
  data: { file: File; notes: string; mandatory: boolean },
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<AppRelease> {
  const json = (body: object) => JSON.stringify(body);
  let session: {id: string; chunkSize: number};
  try {
    session = await uploadRequest('/app-releases/uploads', json({name:data.file.name,size:data.file.size,notes:data.notes,mandatory:data.mandatory}), () => {}, signal);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) throw new ApiError(404, 'Backend belum mendukung unggahan bertahap. Perbarui backend bersama web.');
    throw e;
  }
  if (typeof session.id !== 'string' || !Number.isInteger(session.chunkSize) || session.chunkSize < 1 || session.chunkSize > 4*1024*1024) throw new ApiError(502, 'Sesi unggah dari server tidak valid.');
  const base = `/app-releases/uploads/${encodeURIComponent(session.id)}`;
  async function retry<T>(send: () => Promise<T>): Promise<T> {
    for (let attempt=0;;attempt++) {
      try { return await send(); } catch (e) {
        if (signal?.aborted || !(e instanceof ApiError) || ![0,408,409,429,500,502,503,504].includes(e.status) || attempt >= 2) throw e;
        await new Promise<void>((resolve,reject) => {
          const cancel = () => { clearTimeout(timer); reject(new ApiError(499,'Unggahan dibatalkan.')); };
          const timer = setTimeout(() => {signal?.removeEventListener('abort',cancel);resolve();}, (attempt+1)*1000);
          if (signal?.aborted) cancel(); else signal?.addEventListener('abort',cancel,{once:true});
        });
      }
    }
  }
  try {
    for (let offset=0;offset<data.file.size;offset+=session.chunkSize) {
      const end = Math.min(offset+session.chunkSize,data.file.size);
      const response = await retry(() => {
        const form = new FormData(); form.append('file',data.file.slice(offset,end),'part.bin');
        return uploadRequest<{received:number}>(`${base}/chunks?offset=${offset}`,form,part=>onProgress(Math.min(99,Math.floor((offset+(end-offset)*part/100)/data.file.size*100))),signal);
      });
      if (response.received !== end) throw new ApiError(502,'Server belum menyimpan bagian APK dengan lengkap.');
      onProgress(Math.min(99,Math.floor(end/data.file.size*100)));
    }
    onProgress(100);
    const release = await retry(() => uploadRequest<AppRelease>(`${base}/finish`,json({}),()=>{},signal));
    if (!release.id || !release.version) throw new ApiError(502,'Jawaban server tidak lengkap. Periksa riwayat versi sebelum mengunggah ulang.');
    return release;
  } finally {
    // Best effort cleanup; never repeat publication when a response is lost.
    void request(`${base}`,{method:'DELETE'}).catch(()=>{});
  }
}

export const api = {
  setHaIrrigation: (id:number,map:import('./types').HaIrrigationMap) => request<Device>(`/home-assistant/devices/${id}/irrigation`,{method:'PUT',body:JSON.stringify(map)}),
  irrigationMode: (id:number) => request<{config:{enabled:boolean}}>(`/devices/${id}/irrigation/mode`),
  setIrrigationMode: (id:number,enabled:boolean) => request<{config:{enabled:boolean}}>(`/devices/${id}/irrigation/mode`,{method:'PUT',body:JSON.stringify({enabled})}),
  irrigationAutomation: (id:number) => request<import('./types').IrrigationStatus>(`/devices/${id}/irrigation`),
  saveIrrigationAutomation: (id:number,config:import('./types').IrrigationConfig) => request<import('./types').IrrigationStatus>(`/devices/${id}/irrigation`,{method:'PUT',body:JSON.stringify(config)}),
  blowerAutomation: (id: number) => request<import('./types').BlowerStatus>(`/devices/${id}/blower`),
  saveBlowerAutomation: (id: number, config: import('./types').BlowerConfig) => request<import('./types').BlowerStatus>(`/devices/${id}/blower`, {method: 'PUT', body: JSON.stringify(config)}),
  automaticNutrients: (id:number) => request<import('./types').AutomaticStatus>(`/devices/${id}/nutrients/automatic`),
  saveAutomaticNutrients: (id:number,config:import('./types').AutomaticConfig) => request<import('./types').AutomaticStatus>(`/devices/${id}/nutrients/automatic`,{method:'PUT',body:JSON.stringify(config)}),
  accessoryStatus: (id:number) => request<import('./types').AccessoryStatus>(`/devices/${id}/accessories`),
  saveAccessories: (id:number, config:import('./types').PanelAccessories) => request<import('./types').PanelAccessories>(`/devices/${id}/accessories`, {method:'PATCH',body:JSON.stringify(config)}),
  commandAccessory: (id:number,key:string,action:'ON'|'OFF') => request<import('./types').AccessoryStatus>(`/devices/${id}/accessories/command`, {method:'POST',body:JSON.stringify({key,action})}),
  nutrientStatus: (id: number) => request<NutrientStatus>(`/devices/${id}/nutrients`),
  phDosePlan: (id: number, channel: 'phUp' | 'phDown', ml: number) => request<PhPlan>(`/devices/${id}/nutrients/ph/plan`, { method: 'POST', body: JSON.stringify({ channel, ml }) }),
  startPhDose: (id: number, plan: PhPlan, requestId: string) => request<NutrientStatus>(`/devices/${id}/nutrients/ph/dose`, { method: 'POST', body: JSON.stringify({ channel: plan.channel, ml: plan.ml, calibrationKey: plan.calibrationKey, requestId }) }),
  stopPhDose: (id: number) => request<NutrientStatus>(`/devices/${id}/nutrients/ph/stop`, { method: 'POST' }),
  saveDosingPump: (id: number, channel: PumpChannel, calibration: PumpCalibration) => request<NutrientStatus>(`/devices/${id}/nutrients/pumps/${channel}`, { method: 'PUT', body: JSON.stringify(calibration) }),
  importDosingPump: (id: number, channel: PumpChannel, calibration: PumpCalibration) => request<NutrientStatus>(`/devices/${id}/nutrients/pumps/${channel}/import`, { method: 'POST', body: JSON.stringify(calibration) }),
  saveNutrientRecipe: (id: number, recipe: NutrientRecipe) => request<NutrientStatus>(`/devices/${id}/nutrients/recipe`, { method: 'PUT', body: JSON.stringify(recipe) }),
  nutrientPlan: (id: number, liters: number) => request<MixPlan>(`/devices/${id}/nutrients/plan`, { method: 'POST', body: JSON.stringify({ liters }) }),
  startNutrientMix: (id: number, plan: MixPlan, requestId: string) => request<NutrientStatus>(`/devices/${id}/nutrients/mix`, { method: 'POST', body: JSON.stringify({ liters: plan.liters, calibrationKey: plan.calibrationKey, requestId, newWater: true }) }),
  stopNutrientMix: (id: number) => request<NutrientStatus>(`/devices/${id}/nutrients/stop`, { method: 'POST' }),
  setMcbSensors: (id: number, power: string, energy: string, voltage?: string, current?: string, systemPower?: string, systemEnergy?: string) => request<Device>(`/home-assistant/devices/${id}/mcb/sensors`, { method: 'PUT', body: JSON.stringify({ power, energy, voltage, current, systemPower, systemEnergy }) }),
  haMcbStatus: (id: number) => request<HaMcbStatus>(`/home-assistant/devices/${id}/mcb`),
  setHaMcb: (id: number, entityId: string) => request<Device>(`/home-assistant/devices/${id}/mcb`, { method: 'PUT', body: JSON.stringify({ entityId }) }),
  commandHaMcb: (id: number, action: 'ON' | 'OFF') => request<HaMcbStatus>(`/home-assistant/devices/${id}/mcb/command`, { method: 'POST', body: JSON.stringify({ action }) }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request<User>('/auth/me'),

  users: () => request<User[]>('/users'),
  createUser: (data: { name: string; email: string; password: string; role: Role }) =>
    request<User>('/users', { method: 'POST', body: JSON.stringify(data) }),
  deleteUser: (id: number) => request<{ ok: true }>(`/users/${id}`, { method: 'DELETE' }),

  haHealth: () => request<HaHealth>('/home-assistant/health'),
  haStates: (domain = 'sensor') => request<HaState[]>(`/home-assistant/states?domain=${domain}`),
  haRelayEntities: () => request<HaState[]>('/home-assistant/relay-entities'),
  setHaNutrients: (deviceId: number, map: HaNutrientMap) => request<Device>(`/home-assistant/devices/${deviceId}/nutrients`, { method: 'PUT', body: JSON.stringify(map) }),
  haRelayStatus: (deviceId: number) => request<HaRelayStatus[]>(`/home-assistant/devices/${deviceId}/relays`),
  manualRelay: (id: number, relay: number, on: boolean) => request<HaRelayStatus[]>(`/home-assistant/devices/${id}/relays/manual`, { method: 'POST', body: JSON.stringify({ relay, action: on ? 'ON' : 'OFF' }) }),
  readingHistory: (from: string, to: string, offset = 0, deviceId?: number) => request<SensorReading[]>(`/devices/${deviceId == null ? 'readings/history' : `${deviceId}/readings`}?${new URLSearchParams({ from, to, offset: String(offset), limit: '200', intervalMinutes: '15' })}`),
  setHaRelays: (deviceId: number, map: HaRelayMap) => request<Device>(`/home-assistant/devices/${deviceId}/relays`, { method: 'PUT', body: JSON.stringify(map) }),
  haSync: () => request<HaSyncResult>('/home-assistant/sync', { method: 'POST' }),
  setHaEntities: (deviceId: number, map: HaEntityMap) =>
    request<Device>(`/home-assistant/devices/${deviceId}`, { method: 'PUT', body: JSON.stringify(map) }),

  logStats: () => request<LogStats>('/logs'),
  logs: (channel: LogChannel, after = 0) => request<LogEntry[]>(`/logs/${channel}?after=${after}&limit=2000`),
  clearLogs: (channel: LogChannel) => request<{ ok: true }>(`/logs/${channel}`, { method: 'DELETE' }),

  integrations: () => request<IntegrationsStatus>('/integrations'),
  setIntegration: (name: 'mqtt' | 'home-assistant', enabled: boolean) =>
    request<IntegrationsStatus>(`/integrations/${name}`, { method: 'PUT', body: JSON.stringify({ enabled }) }),
  mqttCredentials: (deviceId: number) => request<MqttCredentials>(`/devices/${deviceId}/mqtt`),

  appOpen: () => request<{ ok: boolean }>('/activity/app-open', { method: 'POST' }),
  activity: (userId: number, type?: string, before?: number) => {
    const q = new URLSearchParams({ limit: '30' });
    if (type) q.set('type', type);
    if (before) q.set('before', String(before));
    return request<ActivityPage>(`/users/${userId}/activity?${q}`);
  },
  activitySummary: (userId: number) => request<ActivitySummary>(`/users/${userId}/activity/summary`),

  latestRelease: () => request<{ release: AppRelease | null }>('/app-releases/latest'),
  releases: () => request<AppRelease[]>('/app-releases'),
  deleteRelease: (id: number) => request<{ ok: true }>(`/app-releases/${id}`, { method: 'DELETE' }),
  releaseDownloadUrl: (id?: number) => `${API_URL}/app-releases/${id ?? 'latest'}/download`,
  uploadRelease,

  devices: () => request<Device[]>('/devices'),
  device: (id: number) => request<Device>(`/devices/${id}`),
  createDevice: (name: string, location: string, relayLabels?: string[]) =>
    request<Device>('/devices', { method: 'POST', body: JSON.stringify({ name, location, relayLabels }) }),
  updateDevice: (id: number, name: string, location: string) =>
    request<Device>(`/devices/${id}`, { method: 'PATCH', body: JSON.stringify({ name, location }) }),
  setGrowingMedium: (id: number, growingMedium: 'hydroponic' | 'soil') =>
    request<Device>(`/devices/${id}/growing-medium`, {method:'PATCH',body:JSON.stringify({growingMedium})}),
  deleteDevice: (id: number) => request<{ ok: true }>(`/devices/${id}`, { method: 'DELETE' }),
  readings: (id: number, limit = 48) => request<SensorReading[]>(`/devices/${id}/readings?limit=${limit}`),
  commands: (id: number) => request<RelayCommand[]>(`/devices/${id}/commands`),
  sendCommand: (id: number, relay: number, action: 'ON' | 'OFF', durationMs?: number) =>
    request<RelayCommand>(`/devices/${id}/commands`, {
      method: 'POST',
      body: JSON.stringify({ relay, action, durationMs }),
    }),
};
