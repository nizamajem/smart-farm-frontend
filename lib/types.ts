export type Role = 'admin' | 'user';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  lastLoginAt?: string | null;
  lastSeenAt?: string | null;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface SensorReading {
  flowIn?: number | null;
  flowOut?: number | null;
  flowOutTotal?: number | null;
  mcbPower?: number | null;
  mcbEnergy?: number | null;
  systemPower?: number | null;
  systemEnergy?: number | null;
  mcbEnergyMeter?: string | null;
  systemEnergyMeter?: string | null;
  mcbVoltage?: number | null;
  mcbCurrent?: number | null;
  deviceName?: string;
  id: number;
  deviceId: number;
  waterTemperature?: number | null;
  temperature: number | null;
  humidity: number | null;
  soilMoisture: number | null;
  lightLux: number | null;
  ph?: number | null;
  orp?: number | null;
  conductivity?: number | null;
  tds?: number | null;
  salinity?: number | null;
  specificGravity?: number | null;
  conductivityFactor?: number | null;
  source?: 'http' | 'mqtt' | 'ha';
  createdAt: string;
}

export interface AccessoryMapping { name: string; entity?: string; status?: string; depth?: string; moisture?: string; temperature?: string }
export interface TankMapping { key: 'main' | 'a' | 'b'; entity: string; mode: 'percent' | 'calibrated'; emptyValue?: number; fullValue?: number }
export interface TankStatus extends AccessoryValue { key: 'main' | 'a' | 'b'; name: string; percent: number | null }
export interface PanelAccessories { irrigationValve?: AccessoryMapping; curtain?: AccessoryMapping; tanks?: TankMapping[]; plugs: AccessoryMapping[]; valve: AccessoryMapping; level: AccessoryMapping; soils: AccessoryMapping[] }
export interface AccessoryValue { entityId: string | null; state: string | null; value: number | null; unit: string | null; updatedAt: string | null }
export interface AccessoryStatus { growingMedium?: 'hydroponic' | 'soil'; irrigationValve?: AccessoryValue & {key:string;name:string}; curtain?: AccessoryValue & {key:string;name:string}; tanks?: TankStatus[]; plugs: (AccessoryValue & {key:string;name:string})[]; valve: AccessoryValue & {key:string;name:string}; level: {name:string;status:AccessoryValue;depth:AccessoryValue}; soils: {name:string;moisture:AccessoryValue;temperature:AccessoryValue}[] }

export interface Device {
  haIrrigation?: HaIrrigationMap | null;
  haNutrients?: HaNutrientMap | null;
  growingMedium?: 'hydroponic' | 'soil';
  accessories?: PanelAccessories | null;
  id: number;
  name: string;
  location: string;
  apiKey: string;
  relayLabels: string[];
  haEntities: HaEntityMap | null;
  haRelays?: HaRelayMap | null;
  haMcbEntity?: string | null;
  haMcbSensors?: { power?: string; energy?: string; voltage?: string; current?: string; systemPower?: string; systemEnergy?: string } | null;
  ownerId: number;
  lastSeenAt: string | null;
  createdAt: string;
  online: boolean;
  latestReading: SensorReading | null;
}

export interface IrrigationConfig {
  enabled: boolean;
  timeZone: 'Asia/Jakarta' | 'Asia/Makassar' | 'Asia/Jayapura';
  sessions: {start:string;durationMinutes:number}[];
}
export type HaIrrigationMap = Partial<Record<'enabled'|'durationMinutes'|'start1'|'start2',string>>;
export interface IrrigationStatus {source?:'backend'|'home_assistant';config:IrrigationConfig;state:{message:string;state?:string;checkedAt?:string;stopPending?:boolean}}

export interface RelayCommand {
  id: number;
  relay: number;
  action: 'ON' | 'OFF';
  durationMs: number;
  status: 'pending' | 'sent' | 'done' | 'expired' | 'failed';
  transport?: 'device' | 'ha';
  createdAt: string;
  ackAt: string | null;
}

export type HaMetric = 'waterTemperature' | 'temperature2' | 'temperature3' | 'humidity2' | 'humidity3' | 'temperature' | 'humidity' | 'soilMoisture' | 'lightLux' | 'ph' | 'orp' | 'conductivity' | 'tds' | 'salinity' | 'specificGravity' | 'conductivityFactor' | 'flowIn' | 'flowOut' | 'flowOutTotal';
export type HaEntityMap = Partial<Record<HaMetric, string>>;
export type HaRelayKey = 'relay1' | 'relay2' | 'relay3' | 'relay4';
export type HaRelayMap = Partial<Record<HaRelayKey, string>>;
export type HaNutrientMap = Partial<Record<'enabled' | 'phEnabled' | 'targetPpm' | 'ppmMin' | 'ppmMax' | 'targetPh' | 'phMin' | 'phMax' | 'abRunSeconds' | 'settleSeconds' | 'phRunSeconds' | 'phSettleSeconds', string>>;
export interface HaRelayStatus {
  relay: number;
  entityId: string | null;
  state: 'on' | 'off' | 'unavailable' | 'unmapped';
  friendlyName: string | null;
  updatedAt: string | null;
}

export interface HaMcbStatus {
  system?: { power?: {value:number;updatedAt:string|null} | null; energy?: {value:number;updatedAt:string|null} | null };
  voltage?: {value:number;updatedAt:string|null} | null;
  current?: {value:number;updatedAt:string|null} | null;
  power?: { value: number; updatedAt: string | null } | null;
  energy?: { value: number; updatedAt: string | null } | null;
  entityId: string | null;
  state: 'on' | 'off' | 'unavailable' | 'unmapped';
  friendlyName: string | null;
  updatedAt: string | null;
}

export interface NutrientRecipe { waterLiters: number; aMl: number; bMl: number }
export type PumpChannel = 'a' | 'b' | 'phUp' | 'phDown';
export interface PumpCalibration { seconds: number; ml: number }
export interface MixPlan { liters: number; aMl: number; bMl: number; aSeconds: number | null; bSeconds: number | null; calibrationKey: string; ready: boolean; issues?: string[]; minLiters?: number | null; maxLiters?: number | null }
export interface MixRun { liters: number; aSeconds: number; bSeconds: number; aMl?: number; bMl?: number; requestId: string; status: 'running' | 'completed' | 'failed' | 'stopped'; startedAt: string; finishedAt?: string; error?: string }
export interface PhPlan { channel: 'phUp' | 'phDown'; ml: number; seconds: number | null; calibrationKey: string; ready: boolean; issues: string[] }
export interface PhDoseRun { requestId: string; channel: 'phUp' | 'phDown'; ml: number; seconds: number; status: 'running' | 'completed' | 'failed' | 'stopped'; startedAt: string; finishedAt?: string; error?: string }
export interface NutrientStatus { recipe: NutrientRecipe | null; pumps: Partial<Record<PumpChannel, PumpCalibration>>; legacyRecipe?: boolean; mix: MixRun | null; phDose?: PhDoseRun | null }

export interface HaHealth {
  status: 'ok' | 'error' | 'not_configured';
  message?: string;
  baseUrl?: string;
}

export interface HaState {
  entity_id: string;
  state: string;
  attributes: { friendly_name?: string; unit_of_measurement?: string; device_class?: string };
}

export interface HaSyncResult {
  status: 'success' | 'busy';
  devices?: number;
  inserted?: number;
  skipped?: { deviceId: number; reason: string }[];
}

export interface AppRelease {
  mandatory: boolean;
  id: number;
  version: string;
  versionCode: number | null;
  notes: string;
  size: number;
  sha256: string;
  downloads?: number;
  createdAt: string;
}

export type ActivityType = 'login' | 'login_failed' | 'app_open' | 'action';

export interface ActivityLog {
  id: number;
  type: ActivityType;
  action: string | null;
  description: string;
  deviceId: number | null;
  platform: string | null;
  appVersion: string | null;
  ip: string | null;
  createdAt: string;
}

export interface ActivityPage {
  items: ActivityLog[];
  nextBefore: number | null;
}

export interface ActivitySummary {
  user: User;
  totals: { logins: number; failedLogins30d: number; appOpens30d: number; actions30d: number };
  daily: { date: string; web: number; app: number }[];
}

export interface MqttStatus {
  enabled: boolean;
  running: boolean;
  tcpPort: number;
  wsPath: string;
  startedAt: string | null;
  connectedClients: number;
  devicesConnected: number[];
  messagesReceived: number;
  lastMessageAt: string | null;
  lastMessage: { deviceId: number; topic: string; at: string } | null;
  lastError: string | null;
  publicHost: string | null;
  publicPort: number;
  adminUsername: string | null;
  adminPassword: string | null;
}

export interface HaIntegrationStatus {
  enabled: boolean;
  configured: boolean;
  baseUrl: string | null;
  intervalSec: number;
  lastSyncAt: string | null;
  lastSyncResult: { devices: number; inserted: number; skipped: { deviceId: number; reason: string }[] } | null;
  lastSyncError: string | null;
}

export interface IntegrationsStatus {
  mqtt: MqttStatus;
  homeAssistant: HaIntegrationStatus;
}

export interface MqttCredentials {
  enabled: boolean;
  connected: boolean;
  tcp: { host: string | null; port: number };
  wsPath: string;
  username: string;
  password: string;
  clientIdHint: string;
  topics: { telemetry: string; status: string; command: string; ack: string };
  examples: { telemetry: Record<string, number>; command: Record<string, unknown>; ack: Record<string, unknown> };
}

export type LogChannel = 'system' | 'mqtt' | 'ha';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  id: number;
  ts: string;
  level: LogLevel;
  context: string;
  message: string;
  data?: unknown;
}

export type LogStats = Record<LogChannel, { count: number; errors: number }>;

export interface NutrientRange {ppmMin?:number;ppmMax?:number;phMin?:number;phMax?:number}
export interface HstStage extends NutrientRange { fromDay:number; toDay:number; targetPpm:number; targetPh:number }
export interface AutomaticConfig extends NutrientRange {fromDay?:number;toDay?:number; enabled:boolean; ppmEnabled:boolean; phEnabled:boolean; targetPpm:number; targetPh:number; ppmTolerance:number; phTolerance:number; abDoseLiters:number; abRunSeconds?:number; phDoseMl:number; settleSeconds:number; maxCycles:number; plantedOn?:string; stages?:HstStage[] }
export interface AutomaticStatus {config:AutomaticConfig|null; state:{cycles:number;message:string;paused?:boolean;requiresReview?:boolean}|null; hst:number|null; targets:({targetPpm:number;targetPh:number}&NutrientRange)|null;history?:{savedAt:string;config:AutomaticConfig;recipe?:{crop?:string}}[]}
export type BlowerConfig = {
  enabled: boolean;
  onTemperature: number;
  offTemperature: number;
  schedule?: { start: string; end: string; timeZone: string } | null;
};
export type BlowerStatus = {
  config: BlowerConfig;
  state: { message: string; temperature?: number; checkedAt?: string; state?: string };
};
