/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AiCopilotPanel } from "./components/AiCopilotPanel";
import { AlarmLockPanel } from "./components/AlarmLockPanel";
import type { RelayVisualState } from "./components/Esp32BenchSimulator";
import { AutonomousPanel } from "./components/AutonomousPanel";
import { BluetoothObdPanel } from "./components/BluetoothObdPanel";
import { RemoteStartPanel } from "./components/RemoteStartPanel";
import {
  Esp32AlarmBleSession,
  generateBlePasskey,
  generateMasterSecretHex,
} from "./lib/esp32Ble";
import {
  ObdBluetoothSession,
  parseObdResponse,
  simulateObdCommand,
} from "./lib/obdBluetooth";
import type {
  AlarmConfig,
  AlarmEvent,
  DriveSubMode,
  Esp32AlarmState,
  NavTab,
  ObdLogEntry,
  VehicleTelemetry,
} from "./types/vehicle";

const STORAGE_KEY = "masar_vehicle_prefs_v1";
const ALARM_CONFIG_KEY = "masar_alarm_config_v1";

function nowTimeStr(): string {
  const d = new Date();
  return d.toLocaleTimeString("en-GB", { hour12: false });
}

function loadSavedPrefs(): Partial<VehicleTelemetry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<VehicleTelemetry>;
    return {
      targetCabinTempC: typeof parsed.targetCabinTempC === "number" ? parsed.targetCabinTempC : 21,
      remoteTimerMinutes:
        parsed.remoteTimerMinutes === 5 || parsed.remoteTimerMinutes === 10 || parsed.remoteTimerMinutes === 15
          ? parsed.remoteTimerMinutes
          : 10,
      dtcCodes: Array.isArray(parsed.dtcCodes) ? parsed.dtcCodes : [],
    };
  } catch {
    return {};
  }
}

export default function App() {
  const saved = loadSavedPrefs();
  const [activeTab, setActiveTab] = useState<NavTab>("alarm");
  const [driveSubMode, setDriveSubMode] = useState<DriveSubMode>("park");
  const [maneuverActive, setManeuverActive] = useState(false);
  const [emergencySignal, setEmergencySignal] = useState(0);

  const [telemetry, setTelemetry] = useState<VehicleTelemetry>({
    connectionMode: "simulation",
    adapterName: "ELM327 BLE (محاكي تفاعلي)",
    protocol: "ISO 15765-4 CAN",
    engineRunning: false,
    ignitionStage: "off",
    gear: "P",
    speedKmh: 0,
    rpm: 0,
    batteryVolts: 12.6,
    coolantTempC: 42,
    cabinTempC: 31.5,
    outsideTempC: 34,
    targetCabinTempC: saved.targetCabinTempC ?? 21,
    acEnabled: true,
    defrostEnabled: false,
    seatMode: "off",
    fuelPercent: 74,
    throttlePercent: 0,
    steeringAngleDeg: 0,
    doorsLocked: true,
    trunkOpen: false,
    hazardsOn: false,
    remoteTimerMinutes: saved.remoteTimerMinutes ?? 10,
    remoteRemainingSec: (saved.remoteTimerMinutes ?? 10) * 60,
    dtcCodes: saved.dtcCodes ?? [],
    activeModeLabel: "الاستعداد",
  });

  const [logs, setLogs] = useState<ObdLogEntry[]>([
    {
      id: "init-1",
      timestamp: nowTimeStr(),
      direction: "SYS",
      command: "BOOT",
      detail: "جاهز للربط بوصلة OBD-II بلوتوث أو العمل بوضع المحاكاة التفاعلي.",
    },
  ]);
  const [btBusy, setBtBusy] = useState(false);
  const [btError, setBtError] = useState<string | null>(null);

  const btSessionRef = useRef<ObdBluetoothSession | null>(null);
  const esp32SessionRef = useRef<Esp32AlarmBleSession | null>(null);
  const startTimersRef = useRef<number[]>([]);
  const windowTimerRef = useRef<number | null>(null);
  const hazardTimerRef = useRef<number | null>(null);

  const [alarmConfig, setAlarmConfig] = useState<AlarmConfig>(() => {
    try {
      const raw = localStorage.getItem(ALARM_CONFIG_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Partial<AlarmConfig>;
        return {
          pin: typeof p.pin === "string" && p.pin.length >= 4 ? p.pin : "1234",
          secretKey: typeof p.secretKey === "string" && p.secretKey.length === 32 ? p.secretKey : generateMasterSecretHex(),
          blePasskey: typeof p.blePasskey === "string" && p.blePasskey.length === 6 ? p.blePasskey : generateBlePasskey(),
          singlePhoneLock: p.singlePhoneLock !== false,
          sensitivity: p.sensitivity === "low" || p.sensitivity === "high" ? p.sensitivity : "medium",
          sirenDurationSec: p.sirenDurationSec === 15 || p.sirenDurationSec === 60 ? p.sirenDurationSec : 30,
          autoRearm: p.autoRearm !== false,
          autoWindowClose: p.autoWindowClose !== false,
          windowCloseSec: p.windowCloseSec === 1 || p.windowCloseSec === 6 || p.windowCloseSec === 10 ? p.windowCloseSec : 3,
        };
      }
    } catch {
      // Ignore storage error
    }
    return {
      pin: "1234",
      secretKey: generateMasterSecretHex(),
      blePasskey: generateBlePasskey(),
      singlePhoneLock: true,
      sensitivity: "medium",
      sirenDurationSec: 30,
      autoRearm: true,
      autoWindowClose: true,
      windowCloseSec: 3,
    };
  });

  const [alarmState, setAlarmState] = useState<Esp32AlarmState>({
    connectionMode: "simulation",
    deviceName: "Masar-ESP32-Alarm (محاكي)",
    locked: true,
    armed: true,
    alarmTriggered: false,
    alarmReason: null,
    sirenOn: false,
    hazardFlash: false,
    doorOpen: false,
    shockDetected: false,
    windowsUp: true,
    windowsRolling: false,
    batteryVolts: 12.6,
    lastHeartbeat: null,
  });

  const [alarmEvents, setAlarmEvents] = useState<AlarmEvent[]>([
    {
      id: "ev-init",
      timestamp: nowTimeStr(),
      kind: "system",
      message: "نظام الإنذار والأقفال ورفع الزجاج جاهز (محاكاة / ESP32 BLE).",
    },
  ]);
  const [espBleBusy, setEspBleBusy] = useState(false);
  const [espBleError, setEspBleError] = useState<string | null>(null);
  const [windowLevelPct, setWindowLevelPct] = useState(100);
  const [relays, setRelays] = useState<RelayVisualState>({
    lockPulse: false,
    unlockPulse: false,
    siren: false,
    hazard: false,
    windowUp: false,
  });
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoStepLabel, setDemoStepLabel] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const demoTimersRef = useRef<number[]>([]);
  const winAnimRef = useRef<number | null>(null);
  const relayPulseRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playTone = useCallback(
    (freq: number, durationSec: number, type: OscillatorType = "sine", repeat = 1) => {
      if (!soundEnabled || typeof window === "undefined") return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = audioCtxRef.current ?? new AudioCtx();
        audioCtxRef.current = ctx;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});

        for (let r = 0; r < repeat; r++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, ctx.currentTime + r * (durationSec + 0.08));
          gain.gain.setValueAtTime(0.06, ctx.currentTime + r * (durationSec + 0.08));
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + r * (durationSec + 0.08) + durationSec);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + r * (durationSec + 0.08));
          osc.stop(ctx.currentTime + r * (durationSec + 0.08) + durationSec);
        }
      } catch {
        // Ignore audio errors
      }
    },
    [soundEnabled],
  );

  const pulseRelay = useCallback((key: "lockPulse" | "unlockPulse", ms = 550) => {
    setRelays((prev) => ({ ...prev, [key]: true }));
    const id = window.setTimeout(() => {
      setRelays((prev) => ({ ...prev, [key]: false }));
    }, ms);
    relayPulseRef.current.push(id);
  }, []);

  const pushAlarmEvent = useCallback((kind: AlarmEvent["kind"], message: string) => {
    setAlarmEvents((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowTimeStr(),
        kind,
        message,
      },
      ...prev.slice(0, 39),
    ]);
  }, []);

  const pushLog = useCallback((direction: "TX" | "RX" | "SYS", command: string, detail: string) => {
    setLogs((prev) => [
      ...prev.slice(-49),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: nowTimeStr(),
        direction,
        command,
        detail,
      },
    ]);
  }, []);

  const handleTelemetryPatch = useCallback((patch: Partial<VehicleTelemetry>) => {
    setTelemetry((prev) => ({ ...prev, ...patch }));
  }, []);

  // Persist user preferences to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          targetCabinTempC: telemetry.targetCabinTempC,
          remoteTimerMinutes: telemetry.remoteTimerMinutes,
          dtcCodes: telemetry.dtcCodes,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [telemetry.targetCabinTempC, telemetry.remoteTimerMinutes, telemetry.dtcCodes]);

  // Persist alarm config
  useEffect(() => {
    try {
      localStorage.setItem(ALARM_CONFIG_KEY, JSON.stringify(alarmConfig));
    } catch {
      // Ignore storage error
    }
  }, [alarmConfig]);

  // Cleanup ignition & alarm timers on unmount
  useEffect(() => {
    return () => {
      startTimersRef.current.forEach((id) => window.clearTimeout(id));
      demoTimersRef.current.forEach((id) => window.clearTimeout(id));
      relayPulseRef.current.forEach((id) => window.clearTimeout(id));
      if (windowTimerRef.current) window.clearTimeout(windowTimerRef.current);
      if (winAnimRef.current) window.clearInterval(winAnimRef.current);
      if (hazardTimerRef.current) window.clearTimeout(hazardTimerRef.current);
      btSessionRef.current?.disconnect();
      esp32SessionRef.current?.disconnect();
    };
  }, []);

  // Live simulation loop for engine idle, coolant warming, cabin AC, battery voltage & countdown timer
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setTelemetry((prev) => {
        if (prev.connectionMode === "bluetooth") return prev;

        let nextRemaining = prev.remoteRemainingSec;
        let nextRunning = prev.engineRunning;
        let nextStage = prev.ignitionStage;
        let nextRpm = prev.rpm;
        let nextCoolant = prev.coolantTempC;
        let nextCabin = prev.cabinTempC;
        let nextVolts = prev.batteryVolts;
        let nextFuel = prev.fuelPercent;

        if (prev.engineRunning) {
          if (prev.gear === "P" && prev.speedKmh === 0) {
            nextRemaining = Math.max(0, prev.remoteRemainingSec - 1);
            nextRpm = 760 + Math.round(Math.sin(Date.now() / 600) * 18);
            if (nextRemaining === 0) {
              nextRunning = false;
              nextStage = "off";
              nextRpm = 0;
            }
          }
          // Warm coolant gently toward 89C
          nextCoolant = Math.min(89, prev.coolantTempC + 0.18);
          // Alternator charges battery
          nextVolts = Math.min(14.1, prev.batteryVolts + 0.08);
          // Tiny fuel burn when idling
          nextFuel = Math.max(5, prev.fuelPercent - 0.002);
          // Climate control adjusts cabin temperature toward target
          if (prev.acEnabled) {
            const diff = prev.targetCabinTempC - prev.cabinTempC;
            nextCabin = prev.cabinTempC + Math.sign(diff) * Math.min(Math.abs(diff), 0.14);
          }
        } else {
          nextCoolant = Math.max(28, prev.coolantTempC - 0.03);
          nextVolts = Math.max(12.5, Math.min(12.6, prev.batteryVolts > 12.6 ? prev.batteryVolts - 0.04 : prev.batteryVolts));
          const ambDiff = prev.outsideTempC - prev.cabinTempC;
          nextCabin = prev.cabinTempC + Math.sign(ambDiff) * Math.min(Math.abs(ambDiff), 0.02);
        }

        return {
          ...prev,
          engineRunning: nextRunning,
          ignitionStage: nextStage,
          rpm: nextRpm,
          coolantTempC: nextCoolant,
          cabinTempC: nextCabin,
          batteryVolts: nextVolts,
          fuelPercent: nextFuel,
          remoteRemainingSec: nextRemaining,
        };
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, []);

  // Real Web Bluetooth polling when connected
  useEffect(() => {
    if (telemetry.connectionMode !== "bluetooth") return;
    let cancelled = false;
    const pollPids = ["010C", "010D", "0105", "ATRV"];
    let cursor = 0;

    const timer = window.setInterval(async () => {
      if (cancelled || !btSessionRef.current?.isConnected) return;
      const cmd = pollPids[cursor % pollPids.length];
      cursor += 1;
      try {
        const raw = await btSessionRef.current.sendCommand(cmd, 1800);
        const parsed = parseObdResponse(cmd, raw);
        setTelemetry((prev) => ({
          ...prev,
          rpm: parsed.rpm ?? prev.rpm,
          engineRunning: parsed.rpm !== undefined ? parsed.rpm > 300 : prev.engineRunning,
          speedKmh: parsed.speedKmh ?? prev.speedKmh,
          coolantTempC: parsed.coolantTempC ?? prev.coolantTempC,
          batteryVolts: parsed.batteryVolts ?? prev.batteryVolts,
        }));
      } catch {
        // Keep polling gracefully on transient BLE timeouts
      }
    }, 2200);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [telemetry.connectionMode]);

  const handleStartEngine = () => {
    startTimersRef.current.forEach((id) => window.clearTimeout(id));
    startTimersRef.current = [];

    pushLog("SYS", "REMOTE_START", "بدء تسلسل التشغيل عن بُعد...");
    setTelemetry((prev) => ({
      ...prev,
      ignitionStage: "checking",
      activeModeLabel: "تشغيل عن بُعد — فحص الأمان",
    }));

    const t1 = window.setTimeout(() => {
      setTelemetry((prev) => ({ ...prev, ignitionStage: "handshake" }));
    }, 650);

    const t2 = window.setTimeout(() => {
      setTelemetry((prev) => ({
        ...prev,
        ignitionStage: "cranking",
        rpm: 420,
        batteryVolts: 11.9,
      }));
    }, 1450);

    const t3 = window.setTimeout(() => {
      setTelemetry((prev) => ({
        ...prev,
        ignitionStage: "stabilizing",
        rpm: 1380,
        batteryVolts: 13.7,
      }));
    }, 2350);

    const t4 = window.setTimeout(() => {
      setTelemetry((prev) => ({
        ...prev,
        engineRunning: true,
        ignitionStage: "running",
        rpm: 780,
        batteryVolts: 14.0,
        remoteRemainingSec: prev.remoteTimerMinutes * 60,
        activeModeLabel: "المحرك يعمل عن بُعد",
      }));
      pushLog("SYS", "ENGINE_ON", "تم تشغيل المحرك عن بُعد وتفعيل التكييف التلقائي.");
    }, 3150);

    startTimersRef.current = [t1, t2, t3, t4];
  };

  const handleStopEngine = () => {
    startTimersRef.current.forEach((id) => window.clearTimeout(id));
    startTimersRef.current = [];
    setTelemetry((prev) => ({
      ...prev,
      engineRunning: false,
      ignitionStage: "off",
      rpm: 0,
      speedKmh: 0,
      gear: "P",
      throttlePercent: 0,
      batteryVolts: 12.6,
      activeModeLabel: "الاستعداد",
    }));
    pushLog("SYS", "ENGINE_OFF", "تم إيقاف المحرك عن بُعد.");
  };

  const handleConnectBluetooth = async () => {
    setBtBusy(true);
    setBtError(null);
    try {
      const session = new ObdBluetoothSession();
      const deviceName = await session.connect(() => {
        setTelemetry((prev) => ({
          ...prev,
          connectionMode: "simulation",
          adapterName: "ELM327 BLE (محاكي تفاعلي)",
        }));
        pushLog("SYS", "DISCONNECT", "انقطع اتصال البلوتوث — تم الرجوع لوضع المحاكاة.");
      });

      btSessionRef.current = session;
      setTelemetry((prev) => ({
        ...prev,
        connectionMode: "bluetooth",
        adapterName: deviceName,
        protocol: "BLE GATT UART",
      }));
      pushLog("SYS", "CONNECTED", `تم الاتصال بوصلة ${deviceName}`);

      // Initialize ELM327 handshake
      for (const initCmd of ["ATZ", "ATE0", "ATSP0", "ATRV"]) {
        pushLog("TX", initCmd, "تهيئة الوصلة");
        const raw = await session.sendCommand(initCmd, 2200);
        const parsed = parseObdResponse(initCmd, raw);
        pushLog("RX", raw || "OK", parsed.meaningAr);
        if (parsed.batteryVolts !== undefined) {
          setTelemetry((prev) => ({ ...prev, batteryVolts: parsed.batteryVolts ?? prev.batteryVolts }));
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "تعذر الاتصال بوصلة البلوتوث.";
      setBtError(message);
      pushLog("SYS", "BT_ERR", message);
    } finally {
      setBtBusy(false);
    }
  };

  const handleDisconnectBluetooth = () => {
    btSessionRef.current?.disconnect();
    btSessionRef.current = null;
    setTelemetry((prev) => ({
      ...prev,
      connectionMode: "simulation",
      adapterName: "ELM327 BLE (محاكي تفاعلي)",
      protocol: "ISO 15765-4 CAN",
    }));
    pushLog("SYS", "DISCONNECT", "تم قطع الاتصال يدوياً والعودة لوضع المحاكاة.");
  };

  const handleSendCommand = async (rawCmd: string) => {
    const cmd = rawCmd.trim().toUpperCase();
    if (!cmd) return;

    pushLog("TX", cmd, "إرسال أمر");
    if (telemetry.connectionMode === "bluetooth" && btSessionRef.current?.isConnected) {
      try {
        const res = await btSessionRef.current.sendCommand(cmd);
        const parsed = parseObdResponse(cmd, res);
        pushLog("RX", res, parsed.meaningAr);
        setTelemetry((prev) => ({
          ...prev,
          rpm: parsed.rpm ?? prev.rpm,
          speedKmh: parsed.speedKmh ?? prev.speedKmh,
          coolantTempC: parsed.coolantTempC ?? prev.coolantTempC,
          fuelPercent: parsed.fuelPercent ?? prev.fuelPercent,
          throttlePercent: parsed.throttlePercent ?? prev.throttlePercent,
          batteryVolts: parsed.batteryVolts ?? prev.batteryVolts,
          dtcCodes: parsed.dtcCodes ?? prev.dtcCodes,
        }));
      } catch (err: unknown) {
        pushLog("SYS", "ERR", err instanceof Error ? err.message : "انتهى وقت الاستجابة");
      }
      return;
    }

    // Interactive simulation response
    const simRaw = simulateObdCommand(cmd, telemetry);
    const parsed = parseObdResponse(cmd, simRaw);
    pushLog("RX", simRaw, parsed.meaningAr);
  };

  const handleToggleSimulatedFault = (code: string) => {
    setTelemetry((prev) => {
      const exists = prev.dtcCodes.includes(code);
      const nextCodes = exists ? prev.dtcCodes.filter((c) => c !== code) : [...prev.dtcCodes, code];
      return { ...prev, dtcCodes: nextCodes };
    });
  };

  const handleConnectEsp32 = async () => {
    setEspBleBusy(true);
    setEspBleError(null);
    try {
      const session = new Esp32AlarmBleSession();
      const name = await session.connect({
        onNotify: (payload) => {
          if (payload.authError) {
            const lockoutMsg = payload.lockedOutSec && payload.lockedOutSec > 0
              ? `تم حظر المحاولات مؤقتاً (${payload.lockedOutSec}ث) بسبب توقيع غير صحيح.`
              : "تم رفض الأمر: مفتاح التشفير غير مطابق للملف المرفوع على ESP32.";
            setEspBleError(lockoutMsg);
            pushAlarmEvent("system", lockoutMsg);
            return;
          }
          setAlarmState((prev) => ({
            ...prev,
            locked: payload.locked ?? prev.locked,
            armed: payload.armed ?? prev.armed,
            alarmTriggered: payload.alarm ?? prev.alarmTriggered,
            alarmReason: payload.reason ?? prev.alarmReason,
            sirenOn: payload.siren ?? prev.sirenOn,
            hazardFlash: payload.hazard ?? prev.hazardFlash,
            doorOpen: payload.doorOpen ?? prev.doorOpen,
            shockDetected: payload.shock ?? prev.shockDetected,
            windowsUp: payload.windowsUp ?? prev.windowsUp,
            windowsRolling: payload.windowsRolling ?? prev.windowsRolling,
            batteryVolts: payload.batt ?? prev.batteryVolts,
            lastHeartbeat: nowTimeStr(),
          }));
          if (payload.locked !== undefined) {
            setTelemetry((prev) => ({ ...prev, doorsLocked: payload.locked ?? prev.doorsLocked }));
          }
        },
        onDisconnect: () => {
          setAlarmState((prev) => ({
            ...prev,
            connectionMode: "simulation",
            deviceName: "Masar-ESP32-Alarm (محاكي)",
          }));
          pushAlarmEvent("system", "انقطع اتصال بلوتوث ESP32.");
        },
      });
      esp32SessionRef.current = session;
      setAlarmState((prev) => ({
        ...prev,
        connectionMode: "ble",
        deviceName: name,
      }));
      pushAlarmEvent("system", `تم الربط بنجاح بوحدة ${name}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "تعذر الاتصال بوحدة ESP32.";
      setEspBleError(msg);
    } finally {
      setEspBleBusy(false);
    }
  };

  const handleDisconnectEsp32 = () => {
    esp32SessionRef.current?.disconnect();
    esp32SessionRef.current = null;
    setAlarmState((prev) => ({
      ...prev,
      connectionMode: "simulation",
      deviceName: "Masar-ESP32-Alarm (محاكي)",
    }));
    pushAlarmEvent("system", "تم قطع الاتصال والعودة لوضع المحاكاة.");
  };

  const stopDemoScenario = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
    setDemoRunning(false);
    setDemoStepLabel(null);
  }, []);

  const triggerSimWindowRollUp = useCallback(() => {
    if (windowTimerRef.current) window.clearTimeout(windowTimerRef.current);
    if (winAnimRef.current) window.clearInterval(winAnimRef.current);

    setAlarmState((prev) => ({ ...prev, windowsRolling: true }));
    setRelays((prev) => ({ ...prev, windowUp: true }));
    pushAlarmEvent("window", `تفعيل وحدة رفع الزجاج (${alarmConfig.windowCloseSec}ث)...`);

    const stepMs = 70;
    const totalMs = Math.min(2800, Math.max(1200, alarmConfig.windowCloseSec * 520));
    const steps = Math.max(1, Math.round(totalMs / stepMs));
    let tick = 0;

    setWindowLevelPct((startVal) => {
      const origin = startVal >= 98 ? 90 : startVal;
      winAnimRef.current = window.setInterval(() => {
        tick += 1;
        const pct = Math.min(100, origin + ((100 - origin) * tick) / steps);
        setWindowLevelPct(pct);
        if (tick >= steps) {
          if (winAnimRef.current) window.clearInterval(winAnimRef.current);
          winAnimRef.current = null;
          setAlarmState((prev) => ({ ...prev, windowsRolling: false, windowsUp: true }));
          setRelays((prev) => ({ ...prev, windowUp: false }));
          pushAlarmEvent("window", "تم رفع جميع زجاج الأبواب وإغلاقها بأمان.");
        }
      }, stepMs);
      return origin;
    });
  }, [alarmConfig.windowCloseSec, pushAlarmEvent]);

  const handleAlarmAction = async (
    action: "LOCK" | "UNLOCK" | "ARM" | "DISARM" | "SIREN_ON" | "SIREN_OFF" | "HAZARD" | "WIN_UP",
  ) => {
    if (alarmState.connectionMode === "ble" && esp32SessionRef.current?.isConnected) {
      try {
        setEspBleError(null);
        await esp32SessionRef.current.sendSignedCommand(alarmConfig.secretKey, action);
        pushAlarmEvent("system", `أمر مشفر (${action})`);
      } catch (err: unknown) {
        setEspBleError(err instanceof Error ? err.message : "فشل إرسال الأمر.");
      }
      return;
    }

    // Simulation mode
    if (action === "LOCK") {
      pulseRelay("lockPulse", 550);
      playTone(1320, 0.08, "triangle", 1);
      if (hazardTimerRef.current) window.clearTimeout(hazardTimerRef.current);
      setRelays((prev) => ({ ...prev, hazard: true, siren: false }));
      setAlarmState((prev) => ({
        ...prev,
        locked: true,
        armed: true,
        hazardFlash: true,
        alarmTriggered: false,
        alarmReason: null,
        sirenOn: false,
      }));
      hazardTimerRef.current = window.setTimeout(() => {
        setAlarmState((prev) => ({ ...prev, hazardFlash: false }));
        setRelays((prev) => ({ ...prev, hazard: false }));
      }, 950);
      setTelemetry((prev) => ({ ...prev, doorsLocked: true }));
      pushAlarmEvent("lock", "قفل السنتر لوك وتسليح نظام الإنذار (GPIO 25).");
      if (alarmConfig.autoWindowClose) {
        triggerSimWindowRollUp();
      }
    } else if (action === "UNLOCK") {
      pulseRelay("unlockPulse", 550);
      playTone(980, 0.08, "triangle", 2);
      if (hazardTimerRef.current) window.clearTimeout(hazardTimerRef.current);
      setRelays((prev) => ({ ...prev, hazard: true, siren: false }));
      setAlarmState((prev) => ({
        ...prev,
        locked: false,
        armed: false,
        hazardFlash: true,
        alarmTriggered: false,
        alarmReason: null,
        sirenOn: false,
        doorOpen: false,
        shockDetected: false,
      }));
      hazardTimerRef.current = window.setTimeout(() => {
        setAlarmState((prev) => ({ ...prev, hazardFlash: false }));
        setRelays((prev) => ({ ...prev, hazard: false }));
      }, 1300);
      setTelemetry((prev) => ({ ...prev, doorsLocked: false }));
      pushAlarmEvent("unlock", "فتح السنتر لوك وإلغاء تسليح الإنذار (GPIO 26).");
    } else if (action === "ARM") {
      playTone(1480, 0.07, "sine", 1);
      setAlarmState((prev) => ({ ...prev, armed: true, alarmTriggered: false, alarmReason: null }));
      pushAlarmEvent("arm", "تم تسليح الإنذار بوضع صامت.");
    } else if (action === "DISARM") {
      playTone(760, 0.07, "sine", 1);
      setRelays((prev) => ({ ...prev, siren: false, hazard: false }));
      setAlarmState((prev) => ({ ...prev, armed: false, alarmTriggered: false, sirenOn: false, hazardFlash: false, alarmReason: null }));
      pushAlarmEvent("disarm", "تم إلغاء تسليح الإنذار.");
    } else if (action === "SIREN_ON") {
      playTone(880, 0.22, "sawtooth", 3);
      setRelays((prev) => ({ ...prev, siren: true, hazard: true }));
      setAlarmState((prev) => ({
        ...prev,
        sirenOn: true,
        hazardFlash: true,
        alarmTriggered: true,
        alarmReason: "تشغيل السارينة يدوياً من التطبيق",
      }));
      pushAlarmEvent("siren", "تشغيل السارينة يدوياً (GPIO 27).");
    } else if (action === "SIREN_OFF") {
      setRelays((prev) => ({ ...prev, siren: false, hazard: false }));
      setAlarmState((prev) => ({ ...prev, sirenOn: false, alarmTriggered: false, alarmReason: null, hazardFlash: false, shockDetected: false }));
      pushAlarmEvent("siren", "تم إسكات السارينة وإيقاف الإنذار.");
    } else if (action === "HAZARD") {
      if (hazardTimerRef.current) window.clearTimeout(hazardTimerRef.current);
      setRelays((prev) => ({ ...prev, hazard: true }));
      setAlarmState((prev) => ({ ...prev, hazardFlash: true }));
      setTelemetry((prev) => ({ ...prev, hazardsOn: true }));
      pushAlarmEvent("system", "تشغيل وميض الإشارات للبحث عن السيارة (GPIO 14).");
      hazardTimerRef.current = window.setTimeout(() => {
        setAlarmState((prev) => ({ ...prev, hazardFlash: false }));
        setRelays((prev) => ({ ...prev, hazard: false }));
        setTelemetry((prev) => ({ ...prev, hazardsOn: false }));
      }, 3500);
    } else if (action === "WIN_UP") {
      triggerSimWindowRollUp();
    }
  };

  const runDemoScenario = () => {
    stopDemoScenario();
    setDemoRunning(true);
    setDemoStepLabel("الخطوة 1/4: فتح الأبواب وإنزال زجاج الأبواب للمحاكاة...");
    setWindowLevelPct(20);
    setAlarmState((prev) => ({
      ...prev,
      locked: false,
      armed: false,
      windowsUp: false,
      doorOpen: false,
      shockDetected: false,
      alarmTriggered: false,
      sirenOn: false,
      alarmReason: null,
    }));
    pulseRelay("unlockPulse", 550);
    pushAlarmEvent("unlock", "بدء التجربة: فتح الأبواب وإنزال الزجاج إلى 20%.");

    const t1 = window.setTimeout(() => {
      setDemoStepLabel("الخطوة 2/4: قفل السنتر لوك + تسليح الإنذار + رفع الزجاج تلقائياً...");
      pulseRelay("lockPulse", 550);
      playTone(1320, 0.08, "triangle", 1);
      setRelays((prev) => ({ ...prev, hazard: true }));
      setAlarmState((prev) => ({ ...prev, locked: true, armed: true, hazardFlash: true }));
      triggerSimWindowRollUp();
      pushAlarmEvent("lock", "قفل السنتر لوك وتفعيل وحدة رفع الزجاج تلقائياً.");
      const hz = window.setTimeout(() => {
        setAlarmState((prev) => ({ ...prev, hazardFlash: false }));
        setRelays((prev) => ({ ...prev, hazard: false }));
      }, 1000);
      demoTimersRef.current.push(hz);
    }, 1800);

    const t2 = window.setTimeout(() => {
      setDemoStepLabel("الخطوة 3/4: محاكاة اهتزاز/صدمة قوية أثناء التسليح...");
      playTone(880, 0.2, "sawtooth", 3);
      setRelays((prev) => ({ ...prev, siren: true, hazard: true }));
      setAlarmState((prev) => ({
        ...prev,
        shockDetected: true,
        alarmTriggered: true,
        sirenOn: true,
        hazardFlash: true,
        alarmReason: "محاكاة صدمة قوية على حساس SW-420",
      }));
      pushAlarmEvent("alarm", "إنذار: رصد صدمة قوية وتشغيل السارينة والفلاشر!");
    }, 5200);

    const t3 = window.setTimeout(() => {
      setDemoStepLabel("الخطوة 4/4: إسكات الإنذار وتثبيت السيارة مقفلة ومرفوعة الزجاج");
      setRelays((prev) => ({ ...prev, siren: false, hazard: false }));
      setAlarmState((prev) => ({
        ...prev,
        shockDetected: false,
        alarmTriggered: false,
        sirenOn: false,
        hazardFlash: false,
        alarmReason: null,
      }));
      pushAlarmEvent("system", "اكتملت التجربة بنجاح — السيارة مقفلة وآمنة.");
      setDemoRunning(false);
    }, 8400);

    demoTimersRef.current = [t1, t2, t3];
  };

  const handleUpdateAlarmConfig = (patch: Partial<AlarmConfig>) => {
    setAlarmConfig((prev) => {
      const next = { ...prev, ...patch };
      if (alarmState.connectionMode === "ble" && esp32SessionRef.current?.isConnected && !patch.secretKey && !patch.blePasskey) {
        const cfgPayload = `CFG:${next.sensitivity}:${next.sirenDurationSec}:${next.autoRearm ? 1 : 0}:${next.autoWindowClose ? 1 : 0}:${next.windowCloseSec}`;
        esp32SessionRef.current.sendSignedCommand(next.secretKey, cfgPayload).catch(() => {});
      }
      return next;
    });
  };

  const handleSimulateAlarmTrigger = (kind: "door" | "shock" | "window" | "clear") => {
    if (kind === "window") {
      if (winAnimRef.current) window.clearInterval(winAnimRef.current);
      setWindowLevelPct(18);
      setAlarmState((prev) => ({ ...prev, windowsUp: false, windowsRolling: false }));
      pushAlarmEvent("window", "محاكاة: تم إنزال زجاج الأبواب (مفتوح).");
      return;
    }
    if (kind === "clear") {
      setRelays((prev) => ({ ...prev, siren: false, hazard: false }));
      setAlarmState((prev) => ({
        ...prev,
        doorOpen: false,
        shockDetected: false,
        alarmTriggered: false,
        alarmReason: null,
        sirenOn: false,
        hazardFlash: false,
      }));
      pushAlarmEvent("system", "تم تصفير حالة الحساسات.");
      return;
    }
    if (kind === "door") {
      if (alarmState.armed) {
        playTone(880, 0.22, "sawtooth", 3);
        setRelays((prev) => ({ ...prev, siren: true, hazard: true }));
      }
      setAlarmState((prev) => {
        const shouldAlarm = prev.armed;
        return {
          ...prev,
          doorOpen: true,
          alarmTriggered: shouldAlarm || prev.alarmTriggered,
          sirenOn: shouldAlarm || prev.sirenOn,
          hazardFlash: shouldAlarm || prev.hazardFlash,
          alarmReason: shouldAlarm ? "رصد فتح باب أثناء تسليح الإنذار" : prev.alarmReason,
        };
      });
      pushAlarmEvent(alarmState.armed ? "alarm" : "door", alarmState.armed ? "إنذار: تم فتح باب والنظام مسلّح!" : "محاكاة: تم فتح باب السيارة.");
    } else if (kind === "shock") {
      if (alarmState.armed) {
        playTone(880, 0.22, "sawtooth", 3);
        setRelays((prev) => ({ ...prev, siren: true, hazard: true }));
      }
      setAlarmState((prev) => {
        const shouldAlarm = prev.armed;
        return {
          ...prev,
          shockDetected: true,
          alarmTriggered: shouldAlarm || prev.alarmTriggered,
          sirenOn: shouldAlarm || prev.sirenOn,
          hazardFlash: shouldAlarm || prev.hazardFlash,
          alarmReason: shouldAlarm ? "رصد صدمة أو اهتزاز قوي (SW-420)" : prev.alarmReason,
        };
      });
      pushAlarmEvent(alarmState.armed ? "alarm" : "shock", alarmState.armed ? "إنذار: تم رصد اهتزاز/صدمة قوية!" : "محاكاة: استشعار اهتزاز.");
    }
  };

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: "drive", label: "القيادة والركن" },
    { id: "remote", label: "التشغيل عن بُعد" },
    { id: "alarm", label: "الإنذار والأقفال" },
    { id: "bluetooth", label: "وصلة البلوتوث" },
    { id: "ai", label: "مساعد الذكاء" },
  ];

  return (
    <div className="min-h-screen bg-[#0B0D10] text-[#F3F5F7] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#0B0D10]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("drive")}
            className="font-display text-xl font-bold tracking-tight text-[#F3F5F7] whitespace-nowrap shrink-0 cursor-pointer"
          >
            مسار
          </button>

          {/* Zone 2: 4 single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === item.id
                    ? "text-[#F3F5F7] border-emerald-500"
                    : "text-[#98A2B0] hover:text-[#F3F5F7] border-transparent"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {maneuverActive ? (
              <button
                type="button"
                onClick={() => setEmergencySignal((n) => n + 1)}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                إيقاف طوارئ
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("bluetooth")}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  telemetry.connectionMode === "bluetooth"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-[#F3F5F7] hover:bg-white text-[#0B0D10]"
                }`}
              >
                {telemetry.connectionMode === "bluetooth" ? "متصل بـ OBD-II" : "ربط البلوتوث"}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Secondary Single-Line Nav Strip */}
        <nav className="flex md:hidden items-center justify-between px-4 py-2 border-t border-white/[0.06] overflow-x-auto gap-4">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                activeTab === item.id ? "text-emerald-400" : "text-[#98A2B0]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-5 sm:px-8 py-8 sm:py-10">
        {activeTab === "drive" && (
          <AutonomousPanel
            telemetry={telemetry}
            subMode={driveSubMode}
            onSubModeChange={setDriveSubMode}
            onTelemetryPatch={handleTelemetryPatch}
            onActiveManeuverChange={setManeuverActive}
            emergencySignal={emergencySignal}
          />
        )}

        {activeTab === "remote" && (
          <RemoteStartPanel
            telemetry={telemetry}
            onStartEngine={handleStartEngine}
            onStopEngine={handleStopEngine}
            onTelemetryPatch={handleTelemetryPatch}
          />
        )}

        {activeTab === "alarm" && (
          <AlarmLockPanel
            alarmState={alarmState}
            relays={relays}
            windowLevelPct={windowLevelPct}
            demoRunning={demoRunning}
            demoStepLabel={demoStepLabel}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((s) => !s)}
            onRunDemo={runDemoScenario}
            onStopDemo={stopDemoScenario}
            config={alarmConfig}
            events={alarmEvents}
            bleBusy={espBleBusy}
            bleError={espBleError}
            onConnectBle={handleConnectEsp32}
            onDisconnectBle={handleDisconnectEsp32}
            onSendAction={handleAlarmAction}
            onUpdateConfig={handleUpdateAlarmConfig}
            onSimulateTrigger={handleSimulateAlarmTrigger}
            onClearEvents={() => setAlarmEvents([])}
          />
        )}

        {activeTab === "bluetooth" && (
          <BluetoothObdPanel
            telemetry={telemetry}
            logs={logs}
            btBusy={btBusy}
            btError={btError}
            onConnectBluetooth={handleConnectBluetooth}
            onDisconnectBluetooth={handleDisconnectBluetooth}
            onSendCommand={handleSendCommand}
            onClearLogs={() => setLogs([])}
            onToggleSimulatedFault={handleToggleSimulatedFault}
            onClearAllFaults={() => setTelemetry((prev) => ({ ...prev, dtcCodes: [] }))}
          />
        )}

        {activeTab === "ai" && <AiCopilotPanel telemetry={telemetry} />}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.07] mt-auto">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#647082]">
          <span>مسار — واجهة قيادة وركن ذاتي وتشغيل عن بُعد عبر OBD-II</span>
          <span>ملاحظة: أوضاع القيادة والركن والتشغيل داخل المتصفح تعمل كمحاكاة تفاعلية آمنة</span>
        </div>
      </footer>
    </div>
  );
}
