export type AppTab = "remote" | "wiring" | "code";

export type ShockSensitivity = "low" | "medium" | "high";

export type AlarmAction =
  | "LOCK"
  | "UNLOCK"
  | "ARM"
  | "DISARM"
  | "SIREN_ON"
  | "SIREN_OFF"
  | "HAZARD"
  | "WIN_UP";

export interface AlarmEvent {
  id: string;
  timestamp: string;
  kind: "lock" | "unlock" | "arm" | "disarm" | "alarm" | "door" | "shock" | "siren" | "window" | "system";
  message: string;
}

export interface AlarmConfig {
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
}

export interface RelayVisualState {
  lockPulse: boolean;
  unlockPulse: boolean;
  siren: boolean;
  hazard: boolean;
  windowUp: boolean;
}
