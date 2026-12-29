import { useCallback, useEffect, useRef, useState } from "react";
import { AlarmLockPanel } from "./components/AlarmLockPanel";
import {
  Esp32AlarmBleSession,
  generateBlePasskey,
  generateMasterSecretHex,
  isBleSupportedOnDevice,
  type Esp32NotificationPayload,
} from "./lib/esp32Ble";
import { I18N, type Lang } from "./lib/i18n";
import type {
  AlarmAction,
  AlarmConfig,
  AlarmEvent,
  AppTab,
  Esp32AlarmState,
  RelayVisualState,
} from "./types/vehicle";

const LANG_KEY = "masar_lang_v1";
const CONFIG_KEY = "masar_alarm_config_v1";

function loadInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "ar") return saved;
  } catch {
    // Ignore storage errors
  }
  return "ar";
}

function loadInitialConfig(): AlarmConfig {
  const defaults: AlarmConfig = {
    secretKey: generateMasterSecretHex(),
    blePasskey: generateBlePasskey(),
    singlePhoneLock: true,
    sensitivity: "medium",
    sirenDurationSec: 30,
    autoRearm: true,
    autoWindowClose: true,
    windowCloseSec: 6,
  };
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AlarmConfig>;
    return {
      secretKey:
        typeof parsed.secretKey === "string" && parsed.secretKey.length === 32
          ? parsed.secretKey
          : defaults.secretKey,
      blePasskey:
        typeof parsed.blePasskey === "string" && /^\d{6}$/.test(parsed.blePasskey)
          ? parsed.blePasskey
          : defaults.blePasskey,
      singlePhoneLock:
        typeof parsed.singlePhoneLock === "boolean"
          ? parsed.singlePhoneLock
          : defaults.singlePhoneLock,
      sensitivity:
        parsed.sensitivity === "low" ||
        parsed.sensitivity === "medium" ||
        parsed.sensitivity === "high"
          ? parsed.sensitivity
          : defaults.sensitivity,
      sirenDurationSec:
        parsed.sirenDurationSec === 15 ||
        parsed.sirenDurationSec === 30 ||
        parsed.sirenDurationSec === 60
          ? parsed.sirenDurationSec
          : defaults.sirenDurationSec,
      autoRearm:
        typeof parsed.autoRearm === "boolean"
          ? parsed.autoRearm
          : defaults.autoRearm,
      autoWindowClose:
        typeof parsed.autoWindowClose === "boolean"
          ? parsed.autoWindowClose
          : defaults.autoWindowClose,
      windowCloseSec:
        parsed.windowCloseSec === 1 ||
        parsed.windowCloseSec === 3 ||
        parsed.windowCloseSec === 6 ||
        parsed.windowCloseSec === 10
          ? parsed.windowCloseSec
          : defaults.windowCloseSec,
    };
  } catch {
    return defaults;
  }
}

export function App() {
  const [lang, setLang] = useState<Lang>(loadInitialLang);
  const [activeTab, setActiveTab] = useState<AppTab>("remote");
  const [alarmConfig, setAlarmConfig] = useState<AlarmConfig>(loadInitialConfig);
  const [alarmEvents, setAlarmEvents] = useState<AlarmEvent[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoStepLabel, setDemoStepLabel] = useState("");
  const [windowLevelPct, setWindowLevelPct] = useState(100);

  const [alarmState, setAlarmState] = useState<Esp32AlarmState>({
    connectionMode: "simulation",
    deviceName: "Masar-ESP32-Alarm",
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
  });

  const [relays, setRelays] = useState<RelayVisualState>({
    lockPulse: false,
    unlockPulse: false,
    siren: false,
    hazard: false,
    windowUp: false,
  });

  const t = I18N[lang];
  const bleSupported = isBleSupportedOnDevice();

  const bleSessionRef = useRef<Esp32AlarmBleSession>(new Esp32AlarmBleSession());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const hazardTimerRef = useRef<number | null>(null);
  const windowTimerRef = useRef<number | null>(null);
  const demoTimersRef = useRef<number[]>([]);
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = lang === "ar" ? "مسار — مفتاح السيارة الذكي" : "Masar — Smart Car Key";
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(alarmConfig));
    } catch {
      // Ignore storage errors
    }
  }, [alarmConfig]);

  const playTone = useCallback(
    (type: "lock" | "unlock" | "alarm" | "window") => {
      if (!soundEnabled) return;
      try {
        const AudioCtor =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtor();
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") void ctx.resume();

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (type === "lock") {
          osc.frequency.setValueAtTime(1180, now);
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          osc.start(now);
          osc.stop(now + 0.12);
        } else if (type === "unlock") {
          osc.frequency.setValueAtTime(880, now);
          osc.frequency.setValueAtTime(1240, now + 0.08);
          gain.gain.setValueAtTime(0.055, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.22);
        } else if (type === "window") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.linearRampToValueAtTime(760, now + 0.22);
          gain.gain.setValueAtTime(0.04, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
          osc.start(now);
          osc.stop(now + 0.25);
        } else {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(720, now);
          osc.frequency.linearRampToValueAtTime(1160, now + 0.18);
          osc.frequency.linearRampToValueAtTime(680, now + 0.36);
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
          osc.start(now);
          osc.stop(now + 0.42);
        }
      } catch {
        // Ignore audio errors
      }
    },
    [soundEnabled],
  );

  const pushEvent = useCallback((kind: AlarmEvent["kind"], arMsg: string, enMsg: string) => {
    const timestamp = new Date().toLocaleTimeString(
      langRef.current === "ar" ? "ar-EG" : "en-US",
      { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false },
    );
    setAlarmEvents((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp,
        kind,
        message: langRef.current === "ar" ? arMsg : enMsg,
      },
      ...prev.slice(0, 39),
    ]);
  }, []);

  const flashHazards = useCallback((durationMs: number) => {
    if (hazardTimerRef.current) window.clearInterval(hazardTimerRef.current);
    setAlarmState((s) => ({ ...s, hazardFlash: true }));
    setRelays((r) => ({ ...r, hazard: true }));

    let elapsed = 0;
    let on = true;
    hazardTimerRef.current = window.setInterval(() => {
      elapsed += 380;
      on = !on;
      if (elapsed >= durationMs) {
        if (hazardTimerRef.current) window.clearInterval(hazardTimerRef.current);
        hazardTimerRef.current = null;
        setRelays((r) => ({ ...r, hazard: false }));
        setAlarmState((s) => ({ ...s, hazardFlash: false }));
      } else {
        setRelays((r) => ({ ...r, hazard: on }));
      }
    }, 380);
  }, []);

  const runWindowRollSimulation = useCallback(
    (durationSec: number) => {
      if (windowTimerRef.current) window.clearInterval(windowTimerRef.current);
      playTone("window");
      setWindowLevelPct(0);
      setAlarmState((s) => ({ ...s, windowsRolling: true, windowsUp: false }));
      setRelays((r) => ({ ...r, windowUp: true }));
      pushEvent("window", "جاري رفع الزجاج تلقائياً", "Closing all 4 power windows");

      const totalMs = Math.max(1200, Math.min(durationSec * 1000, 3600));
      const stepMs = 80;
      let elapsed = 0;

      windowTimerRef.current = window.setInterval(() => {
        elapsed += stepMs;
        const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
        setWindowLevelPct(pct);
        if (pct >= 100) {
          if (windowTimerRef.current) window.clearInterval(windowTimerRef.current);
          windowTimerRef.current = null;
          setAlarmState((s) => ({ ...s, windowsRolling: false, windowsUp: true }));
          setRelays((r) => ({ ...r, windowUp: false }));
          pushEvent("window", "تم إغلاق الزجاج بالكامل", "All windows closed");
        }
      }, stepMs);
    },
    [playTone, pushEvent],
  );

  const handleBleNotification = useCallback(
    (payload: Esp32NotificationPayload) => {
      if (payload.authError) {
        const msg =
          payload.lockedOutSec && payload.lockedOutSec > 0
            ? langRef.current === "ar"
              ? `تم قفل البلوتوث مؤقتاً (${payload.lockedOutSec} ث) بسبب محاولات خاطئة`
              : `BLE locked out (${payload.lockedOutSec}s) after failed attempts`
            : langRef.current === "ar"
              ? "مفتاح التشفير غير مطابق لوحدة ESP32"
              : "HMAC secret mismatch with ESP32 unit";
        setConnectionError(msg);
        pushEvent("alarm", "رُفض أمر غير موثّق", "Rejected unauthorized BLE command");
        return;
      }

      setConnectionError(null);
      setAlarmState((prev) => ({
        ...prev,
        locked: payload.locked ?? prev.locked,
        armed: payload.armed ?? prev.armed,
        alarmTriggered: payload.alarm ?? prev.alarmTriggered,
        alarmReason: payload.reason || (payload.alarm ? prev.alarmReason : null),
        sirenOn: payload.siren ?? prev.sirenOn,
        hazardFlash: payload.hazard ?? prev.hazardFlash,
        doorOpen: payload.doorOpen ?? prev.doorOpen,
        shockDetected: payload.shock ?? prev.shockDetected,
        windowsUp: payload.windowsUp ?? prev.windowsUp,
        windowsRolling: payload.windowsRolling ?? prev.windowsRolling,
        batteryVolts: payload.batt ?? prev.batteryVolts,
      }));
      setRelays((prev) => ({
        ...prev,
        siren: payload.siren ?? prev.siren,
        hazard: payload.hazard ?? prev.hazard,
        windowUp: payload.windowsRolling ?? prev.windowUp,
      }));
      if (payload.windowsUp && !payload.windowsRolling) {
        setWindowLevelPct(100);
      }
    },
    [pushEvent],
  );

  const handleConnectBle = async () => {
    setIsConnecting(true);
    setConnectionError(null);
    try {
      const name = await bleSessionRef.current.connect({
        onNotify: (payload) => handleBleNotification(payload),
        onDisconnect: () => {
          setAlarmState((s) => ({ ...s, connectionMode: "simulation" }));
          pushEvent("system", "تم فصل البلوتوث", "ESP32 disconnected");
        },
      });
      setAlarmState((s) => ({
        ...s,
        connectionMode: "ble",
        deviceName: name,
      }));
      pushEvent("system", `تم الربط مع ${name}`, `Connected to ${name}`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : langRef.current === "ar"
            ? "تعذر الاتصال بوحدة ESP32"
            : "Unable to connect to ESP32";
      setConnectionError(message);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectBle = () => {
    bleSessionRef.current.disconnect();
    setAlarmState((s) => ({ ...s, connectionMode: "simulation" }));
    pushEvent("system", "تم قطع الاتصال", "Disconnected from ESP32");
  };

  const handleAlarmAction = useCallback(
    (action: AlarmAction) => {
      if (alarmState.connectionMode === "ble") {
        void bleSessionRef.current
          .sendSignedCommand(alarmConfig.secretKey, action)
          .catch((err) => {
            setConnectionError(
              err instanceof Error
                ? err.message
                : langRef.current === "ar"
                  ? "فشل إرسال الأمر"
                  : "Command failed",
            );
          });
        return;
      }

      if (action === "LOCK") {
        playTone("lock");
        setAlarmState((s) => ({
          ...s,
          locked: true,
          armed: true,
          alarmTriggered: false,
          alarmReason: null,
          sirenOn: false,
        }));
        setRelays((r) => ({ ...r, lockPulse: true, siren: false }));
        window.setTimeout(() => setRelays((r) => ({ ...r, lockPulse: false })), 450);
        flashHazards(950);
        pushEvent("lock", "تم قفل الأبواب وتسليح الإنذار", "Doors locked & alarm armed");
        if (alarmConfig.autoWindowClose) {
          runWindowRollSimulation(alarmConfig.windowCloseSec);
        }
      } else if (action === "UNLOCK") {
        playTone("unlock");
        setAlarmState((s) => ({
          ...s,
          locked: false,
          armed: false,
          alarmTriggered: false,
          alarmReason: null,
          sirenOn: false,
        }));
        setRelays((r) => ({ ...r, unlockPulse: true, siren: false }));
        window.setTimeout(() => setRelays((r) => ({ ...r, unlockPulse: false })), 450);
        flashHazards(1350);
        pushEvent("unlock", "تم فتح الأبواب", "Doors unlocked");
      } else if (action === "WIN_UP") {
        runWindowRollSimulation(alarmConfig.windowCloseSec);
      } else if (action === "ARM") {
        setAlarmState((s) => ({ ...s, armed: true, alarmTriggered: false, alarmReason: null }));
        pushEvent("arm", "تم تسليح الإنذار", "Alarm armed");
      } else if (action === "DISARM") {
        setAlarmState((s) => ({
          ...s,
          armed: false,
          alarmTriggered: false,
          alarmReason: null,
          sirenOn: false,
        }));
        setRelays((r) => ({ ...r, siren: false }));
        pushEvent("disarm", "تم إلغاء التسليح", "Alarm disarmed");
      } else if (action === "SIREN_ON") {
        playTone("alarm");
        setAlarmState((s) => ({
          ...s,
          alarmTriggered: true,
          sirenOn: true,
          alarmReason:
            langRef.current === "ar" ? "تشغيل السارينة يدوياً" : "Manual siren trigger",
        }));
        setRelays((r) => ({ ...r, siren: true }));
        flashHazards(4000);
        pushEvent("siren", "تشغيل السارينة", "Siren activated");
      } else if (action === "SIREN_OFF") {
        setAlarmState((s) => ({
          ...s,
          alarmTriggered: false,
          sirenOn: false,
          alarmReason: null,
        }));
        setRelays((r) => ({ ...r, siren: false }));
        pushEvent("siren", "إسكات السارينة", "Siren silenced");
      } else if (action === "HAZARD") {
        flashHazards(3200);
        pushEvent("system", "تشغيل الفلاش", "Hazard flash triggered");
      }
    },
    [alarmConfig, alarmState.connectionMode, flashHazards, playTone, pushEvent, runWindowRollSimulation],
  );

  const handleUpdateConfig = useCallback(
    (next: AlarmConfig) => {
      setAlarmConfig(next);
      if (alarmState.connectionMode === "ble") {
        const cfgPayload = `CFG:${next.sensitivity}:${next.sirenDurationSec}:${next.autoRearm ? 1 : 0}:${next.autoWindowClose ? 1 : 0}:${next.windowCloseSec}`;
        void bleSessionRef.current.sendSignedCommand(next.secretKey, cfgPayload).catch(() => {});
      }
    },
    [alarmState.connectionMode],
  );

  const handleSimulateWindowsDown = () => {
    setWindowLevelPct(0);
    setAlarmState((s) => ({ ...s, windowsUp: false, windowsRolling: false }));
    pushEvent("window", "تم إنزال الزجاج للتجربة", "Windows lowered for test");
  };

  const handleSimulateDoorToggle = () => {
    setAlarmState((prev) => {
      const nextOpen = !prev.doorOpen;
      if (nextOpen && prev.armed) {
        playTone("alarm");
        flashHazards(4500);
        setRelays((r) => ({ ...r, siren: true }));
        pushEvent("alarm", "إنذار: فتح باب أثناء التسليح", "Alarm: door opened while armed");
        return {
          ...prev,
          doorOpen: true,
          alarmTriggered: true,
          sirenOn: true,
          alarmReason: langRef.current === "ar" ? "باب مفتوح أثناء التسليح" : "Door opened while armed",
        };
      }
      pushEvent(
        "door",
        nextOpen ? "فتح باب السائق" : "إغلاق باب السائق",
        nextOpen ? "Driver door opened" : "Driver door closed",
      );
      return { ...prev, doorOpen: nextOpen };
    });
  };

  const handleSimulateShock = () => {
    setAlarmState((prev) => {
      if (prev.armed) {
        playTone("alarm");
        flashHazards(4200);
        setRelays((r) => ({ ...r, siren: true }));
        pushEvent("shock", "إنذار: صدمة مرصودة", "Alarm: shock detected");
        return {
          ...prev,
          shockDetected: true,
          alarmTriggered: true,
          sirenOn: true,
          alarmReason: langRef.current === "ar" ? "صدمة أو اهتزاز قوي" : "Impact or shock detected",
        };
      }
      pushEvent("shock", "رصد اهتزاز خفيف", "Shock sensor triggered");
      return { ...prev, shockDetected: true };
    });
    window.setTimeout(() => {
      setAlarmState((s) => ({ ...s, shockDetected: false }));
    }, 1800);
  };

  const handleResetSensors = () => {
    setAlarmState((s) => ({
      ...s,
      doorOpen: false,
      shockDetected: false,
      alarmTriggered: false,
      alarmReason: null,
      sirenOn: false,
      windowsUp: true,
      windowsRolling: false,
    }));
    setWindowLevelPct(100);
    setRelays((r) => ({ ...r, siren: false, windowUp: false }));
    pushEvent("system", "تم تصفير الحساسات", "Sensors reset");
  };

  const clearDemoTimers = () => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  };

  const handleStopDemo = () => {
    clearDemoTimers();
    setDemoRunning(false);
    setDemoStepLabel("");
  };

  const handleRunDemo = () => {
    if (alarmState.connectionMode === "ble") return;
    clearDemoTimers();
    setDemoRunning(true);

    const schedule = (ms: number, fn: () => void) => {
      const id = window.setTimeout(fn, ms);
      demoTimersRef.current.push(id);
    };

    setDemoStepLabel(lang === "ar" ? "1/4 فتح الأبواب وإنزال الزجاج" : "1/4 Unlock & lower windows");
    handleAlarmAction("UNLOCK");
    handleSimulateWindowsDown();

    schedule(1800, () => {
      setDemoStepLabel(
        lang === "ar" ? "2/4 قفل السيارة ورفع الزجاج تلقائياً" : "2/4 Lock & auto-close windows",
      );
      handleAlarmAction("LOCK");
    });

    schedule(5200, () => {
      setDemoStepLabel(lang === "ar" ? "3/4 محاكاة صدمة أثناء التسليح" : "3/4 Shock trigger test");
      handleSimulateShock();
    });

    schedule(7800, () => {
      setDemoStepLabel(lang === "ar" ? "4/4 إسكات السارينة وتأمين السيارة" : "4/4 Silence & re-secure");
      handleAlarmAction("SIREN_OFF");
    });

    schedule(9000, () => {
      setDemoRunning(false);
      setDemoStepLabel("");
    });
  };

  useEffect(() => {
    return () => {
      clearDemoTimers();
      if (hazardTimerRef.current) window.clearInterval(hazardTimerRef.current);
      if (windowTimerRef.current) window.clearInterval(windowTimerRef.current);
    };
  }, []);

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: "remote", label: t.navRemote },
    { id: "wiring", label: t.navWiring },
    { id: "code", label: t.navCode },
  ];

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F3F5F7]">
      {/* Minimal 3-Zone Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#090B0E]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          {/* Zone 1: Brand Mark */}
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04]">
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L4 6v6c0 5 3.5 9.5 8 10 4.5-.5 8-5 8-10V6l-8-4z" />
                <circle cx="12" cy="11" r="2" />
              </svg>
            </div>
            <span className="font-display text-base font-semibold tracking-tight text-white">
              {t.brand}
            </span>
          </div>

          {/* Zone 2: 3 Single-Line Tabs */}
          <nav
            aria-label="Primary"
            className="flex items-center gap-1 rounded-xl border border-white/[0.07] bg-[#101318] p-1"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition sm:px-4 ${
                  activeTab === item.id
                    ? "bg-white/12 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Language Toggle (AR / EN) */}
          <div
            role="group"
            aria-label="Language"
            className="flex shrink-0 items-center rounded-xl border border-white/[0.08] bg-[#101318] p-1"
          >
            <button
              type="button"
              onClick={() => setLang("ar")}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                lang === "ar" ? "bg-white text-[#090B0E]" : "text-slate-400 hover:text-white"
              }`}
            >
              ع
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                lang === "en" ? "bg-white text-[#090B0E]" : "text-slate-400 hover:text-white"
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 pb-12 sm:px-6 sm:py-8">
        <AlarmLockPanel
          lang={lang}
          t={t}
          activeTab={activeTab}
          alarmState={alarmState}
          alarmConfig={alarmConfig}
          alarmEvents={alarmEvents}
          relays={relays}
          windowLevelPct={windowLevelPct}
          bleSupported={bleSupported}
          isConnecting={isConnecting}
          connectionError={connectionError}
          demoRunning={demoRunning}
          demoStepLabel={demoStepLabel}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((v) => !v)}
          onRunDemo={handleRunDemo}
          onStopDemo={handleStopDemo}
          onConnectBle={handleConnectBle}
          onDisconnectBle={handleDisconnectBle}
          onAlarmAction={handleAlarmAction}
          onUpdateConfig={handleUpdateConfig}
          onSimulateDoorToggle={handleSimulateDoorToggle}
          onSimulateShock={handleSimulateShock}
          onSimulateWindowsDown={handleSimulateWindowsDown}
          onResetSensors={handleResetSensors}
          onClearEvents={() => setAlarmEvents([])}
        />
      </main>
    </div>
  );
}

export default App;
