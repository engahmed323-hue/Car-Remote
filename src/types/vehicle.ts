export type NavTab = "drive" | "remote" | "alarm" | "bluetooth" | "ai";

export type AlarmSubView = "control" | "wiring" | "code";

export type ShockSensitivity = "low" | "medium" | "high";

export interface AlarmEvent {
  id: string;
  timestamp: string;
  kind: "lock" | "unlock" | "arm" | "disarm" | "alarm" | "door" | "shock" | "siren" | "window" | "system";
  message: string;
}

export interface AlarmConfig {
  pin: string;
  secretKey: string;
  blePasskey: string;
  singlePhoneLock: boolean;
  sensitivity: ShockSensitivity;
  sirenDurationSec: 15 | 30 | 60;
  autoRearm: boolean;
  autoWindowClose: boolean;
  windowCloseSec: 1 | 3 | 6 | 10;
}

export interface Esp32AlarmState {
  connectionMode: "simulation" | "ble";
  deviceName: string;
  locked: boolean;
  armed: boolean;
  alarmTriggered: boolean;
  alarmReason: string | null;
  sirenOn: boolean;
  hazardFlash: boolean;
  doorOpen: boolean;
  shockDetected: boolean;
  windowsUp: boolean;
  windowsRolling: boolean;
  batteryVolts: number;
  lastHeartbeat: string | null;
}

export type DriveSubMode = "park" | "autopilot";

export type ParkingManeuver = "parallel" | "perpendicular" | "exit";

export type GearPosition = "P" | "R" | "N" | "D";

export type ConnectionMode = "simulation" | "bluetooth";

export type FollowDistance = "close" | "medium" | "far";

export type IgnitionStage =
  | "off"
  | "checking"
  | "handshake"
  | "cranking"
  | "stabilizing"
  | "running";

export interface DtcFault {
  code: string;
  titleAr: string;
  severity: "warning" | "critical";
  subsystem: string;
  adviceAr: string;
}

export interface ObdLogEntry {
  id: string;
  timestamp: string;
  direction: "TX" | "RX" | "SYS";
  command: string;
  detail: string;
}

export interface AiParkingPlan {
  readiness: string;
  summary: string;
  maxSpeedKmh: number;
  maxSteeringDeg: number;
  steps: string[];
}

export interface VehicleTelemetry {
  connectionMode: ConnectionMode;
  adapterName: string;
  protocol: string;
  engineRunning: boolean;
  ignitionStage: IgnitionStage;
  gear: GearPosition;
  speedKmh: number;
  rpm: number;
  batteryVolts: number;
  coolantTempC: number;
  cabinTempC: number;
  outsideTempC: number;
  targetCabinTempC: number;
  acEnabled: boolean;
  defrostEnabled: boolean;
  seatMode: "off" | "cool" | "heat";
  fuelPercent: number;
  throttlePercent: number;
  steeringAngleDeg: number;
  doorsLocked: boolean;
  trunkOpen: boolean;
  hazardsOn: boolean;
  remoteTimerMinutes: 5 | 10 | 15;
  remoteRemainingSec: number;
  dtcCodes: string[];
  activeModeLabel: string;
}

export const DTC_CATALOG: DtcFault[] = [
  {
    code: "P0300",
    titleAr: "تقطيع عشوائي في إشعال الأسطوانات",
    severity: "critical",
    subsystem: "المحرك والإشعال",
    adviceAr: "افحص شمعات الاحتراق والملفات ولا يُنصح بالتشغيل عن بُعد لفترات طويلة قبل الفحص.",
  },
  {
    code: "P0171",
    titleAr: "خليط الوقود فقير (البنك الأول)",
    severity: "warning",
    subsystem: "الوقود والهواء",
    adviceAr: "تحقق من حساس الهواء (MAF) واحتمال تسريب في خراطيم السحب.",
  },
  {
    code: "P0420",
    titleAr: "كفاءة دبة البيئة أقل من الحد المطلوب",
    severity: "warning",
    subsystem: "العادم",
    adviceAr: "يوصى بفحص حساسات الأكسجين وحالة المحول الحفاز عند الصيانة القادمة.",
  },
  {
    code: "U0100",
    titleAr: "انقطاع اتصال مؤقت مع وحدة المحرك (ECM)",
    severity: "critical",
    subsystem: "شبكة CAN-bus",
    adviceAr: "تجنب تفعيل أوضاع القيادة الذاتية وتحقق من جهد البطارية وثبات وصلة OBD-II.",
  },
];

export const OBD_PID_PRESETS = [
  { cmd: "ATZ", label: "إعادة ضبط الوصلة" },
  { cmd: "ATRV", label: "قراءة جهد البطارية" },
  { cmd: "010C", label: "قراءة RPM" },
  { cmd: "010D", label: "قراءة السرعة" },
  { cmd: "0105", label: "حرارة التبريد" },
  { cmd: "012F", label: "نسبة الوقود" },
  { cmd: "0111", label: "نسبة الدعسة" },
  { cmd: "03", label: "فحص أكواد الأعطال" },
];
