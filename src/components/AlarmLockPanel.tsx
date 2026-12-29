import { useMemo, useState } from "react";
import {
  ArrowUpToLine,
  Bell,
  BellOff,
  Bluetooth,
  BluetoothOff,
  Check,
  Copy,
  Download,
  DoorOpen,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import type {
  AlarmConfig,
  AlarmEvent,
  AlarmSubView,
  Esp32AlarmState,
  ShockSensitivity,
} from "../types/vehicle";
import {
  generateBlePasskey,
  generateMasterSecretHex,
} from "../lib/esp32Ble";
import {
  ESP32_PARTS_LIST,
  ESP32_PIN_MAP,
  generateEsp32ArduinoCode,
} from "../lib/esp32Firmware";
import { Esp32BenchSimulator, type RelayVisualState } from "./Esp32BenchSimulator";

interface AlarmLockPanelProps {
  alarmState: Esp32AlarmState;
  relays: RelayVisualState;
  windowLevelPct: number;
  demoRunning: boolean;
  demoStepLabel: string | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRunDemo: () => void;
  onStopDemo: () => void;
  config: AlarmConfig;
  events: AlarmEvent[];
  bleBusy: boolean;
  bleError: string | null;
  onConnectBle: () => void;
  onDisconnectBle: () => void;
  onSendAction: (action: "LOCK" | "UNLOCK" | "ARM" | "DISARM" | "SIREN_ON" | "SIREN_OFF" | "HAZARD" | "WIN_UP") => void;
  onUpdateConfig: (patch: Partial<AlarmConfig>) => void;
  onSimulateTrigger: (kind: "door" | "shock" | "window" | "clear") => void;
  onClearEvents: () => void;
}

const EVENT_LABELS: Record<AlarmEvent["kind"], string> = {
  lock: "قفل",
  unlock: "فتح",
  arm: "تسليح",
  disarm: "إلغاء",
  alarm: "إنذار",
  door: "باب",
  shock: "صدمة",
  siren: "سارينة",
  window: "زجاج",
  system: "نظام",
};

function WiringDiagramSvg() {
  return (
    <div dir="ltr" className="w-full overflow-x-auto bg-[#0B0E12] border border-white/[0.07] rounded-xl p-4 sm:p-6">
      <svg
        viewBox="0 0 880 390"
        className="w-full min-w-[680px] h-auto block"
        role="img"
        aria-label="مخطط توصيل ESP32"
      >
        <defs>
          <pattern id="wireGrid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="880" height="390" fill="url(#wireGrid)" rx="10" />

        <rect x="28" y="42" width="128" height="82" rx="8" fill="#151A22" stroke="#F59E0B" strokeWidth="1.5" />
        <text x="92" y="72" textAnchor="middle" fill="#F3F5F7" fontSize="13" fontWeight="600" fontFamily="IBM Plex Mono, monospace">BATTERY</text>
        <text x="92" y="94" textAnchor="middle" fill="#F59E0B" fontSize="12" fontFamily="IBM Plex Mono, monospace">+12V / GND</text>

        <rect x="190" y="56" width="84" height="36" rx="6" fill="#181D24" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
        <text x="232" y="79" textAnchor="middle" fill="#F3F5F7" fontSize="11" fontFamily="IBM Plex Mono, monospace">FUSE 3A</text>

        <line x1="156" y1="74" x2="190" y2="74" stroke="#EF4444" strokeWidth="2" />
        <line x1="156" y1="104" x2="312" y2="104" stroke="#64748B" strokeWidth="2" />

        <rect x="312" y="42" width="142" height="82" rx="8" fill="#151A22" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
        <text x="383" y="72" textAnchor="middle" fill="#F3F5F7" fontSize="13" fontWeight="600" fontFamily="IBM Plex Mono, monospace">LM2596</text>
        <text x="383" y="94" textAnchor="middle" fill="#98A2B0" fontSize="11" fontFamily="IBM Plex Mono, monospace">12V -&gt; 5V</text>
        <line x1="274" y1="74" x2="312" y2="74" stroke="#EF4444" strokeWidth="2" />
        <line x1="383" y1="124" x2="383" y2="162" stroke="#10B981" strokeWidth="2" />

        <rect x="292" y="162" width="182" height="176" rx="10" fill="#141A21" stroke="#10B981" strokeWidth="2" />
        <text x="383" y="196" textAnchor="middle" fill="#F3F5F7" fontSize="15" fontWeight="700" fontFamily="IBM Plex Mono, monospace">ESP32</text>
        <text x="383" y="216" textAnchor="middle" fill="#10B981" fontSize="11" fontFamily="IBM Plex Mono, monospace">HMAC-SHA256 BLE</text>

        <text x="306" y="256" fill="#C7D0DB" fontSize="11" fontFamily="IBM Plex Mono, monospace">GPIO 32</text>
        <text x="306" y="298" fill="#C7D0DB" fontSize="11" fontFamily="IBM Plex Mono, monospace">GPIO 33</text>

        <text x="460" y="226" textAnchor="end" fill="#C7D0DB" fontSize="11" fontFamily="IBM Plex Mono, monospace">GPIO 25</text>
        <text x="460" y="252" textAnchor="end" fill="#C7D0DB" fontSize="11" fontFamily="IBM Plex Mono, monospace">GPIO 26</text>
        <text x="460" y="278" textAnchor="end" fill="#C7D0DB" fontSize="11" fontFamily="IBM Plex Mono, monospace">GPIO 27</text>
        <text x="460" y="304" textAnchor="end" fill="#C7D0DB" fontSize="11" fontFamily="IBM Plex Mono, monospace">GPIO 14</text>
        <text x="460" y="330" textAnchor="end" fill="#38BDF8" fontSize="11" fontFamily="IBM Plex Mono, monospace">GPIO 13</text>

        <rect x="34" y="226" width="188" height="50" rx="8" fill="#181D24" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
        <text x="128" y="256" textAnchor="middle" fill="#F3F5F7" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">SW-420 SHOCK</text>
        <line x1="222" y1="252" x2="292" y2="252" stroke="#38BDF8" strokeWidth="2" />

        <rect x="34" y="288" width="188" height="50" rx="8" fill="#181D24" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
        <text x="128" y="318" textAnchor="middle" fill="#F3F5F7" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">DOOR SWITCH</text>
        <line x1="222" y1="294" x2="292" y2="294" stroke="#F59E0B" strokeWidth="2" />

        <rect x="546" y="164" width="144" height="190" rx="10" fill="#151A22" stroke="rgba(255,255,255,0.24)" strokeWidth="1.5" />
        <text x="618" y="196" textAnchor="middle" fill="#F3F5F7" fontSize="12" fontWeight="700" fontFamily="IBM Plex Mono, monospace">5-CH RELAY</text>

        <text x="560" y="226" fill="#10B981" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">IN1: LOCK</text>
        <text x="560" y="252" fill="#10B981" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">IN2: UNLOCK</text>
        <text x="560" y="278" fill="#EF4444" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">IN3: SIREN</text>
        <text x="560" y="304" fill="#F59E0B" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">IN4: HAZARD</text>
        <text x="560" y="330" fill="#38BDF8" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">IN5: WIN UP</text>

        <line x1="474" y1="222" x2="546" y2="222" stroke="#10B981" strokeWidth="2" />
        <line x1="474" y1="248" x2="546" y2="248" stroke="#10B981" strokeWidth="2" />
        <line x1="474" y1="274" x2="546" y2="274" stroke="#EF4444" strokeWidth="2" />
        <line x1="474" y1="300" x2="546" y2="300" stroke="#F59E0B" strokeWidth="2" />
        <line x1="474" y1="326" x2="546" y2="326" stroke="#38BDF8" strokeWidth="2" />

        {[
          { y: 208, label: "Central Lock", color: "#10B981" },
          { y: 242, label: "Central Unlock", color: "#10B981" },
          { y: 276, label: "Siren / Horn", color: "#EF4444" },
          { y: 310, label: "Hazard Lights", color: "#F59E0B" },
          { y: 344, label: "Window Closer", color: "#38BDF8" },
        ].map((out, i) => (
          <g key={out.label}>
            <line x1="690" y1={222 + i * 26} x2="722" y2={out.y + 10} stroke={out.color} strokeWidth="2" />
            <rect x="722" y={out.y - 4} width="134" height="26" rx="6" fill="#181D24" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
            <text x="789" y={out.y + 13} textAnchor="middle" fill="#F3F5F7" fontSize="10.5" fontWeight="500" fontFamily="IBM Plex Mono, monospace">
              {out.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function AlarmLockPanel({
  alarmState,
  relays,
  windowLevelPct,
  demoRunning,
  demoStepLabel,
  soundEnabled,
  onToggleSound,
  onRunDemo,
  onStopDemo,
  config,
  events,
  bleBusy,
  bleError,
  onConnectBle,
  onDisconnectBle,
  onSendAction,
  onUpdateConfig,
  onSimulateTrigger,
  onClearEvents,
}: AlarmLockPanelProps) {
  const [subView, setSubView] = useState<AlarmSubView>("control");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const firmwareCode = useMemo(() => generateEsp32ArduinoCode(config), [config]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(firmwareCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleCopyKey = async () => {
    try {
      await navigator.clipboard.writeText(config.secretKey);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1600);
    } catch {
      // Ignore
    }
  };

  const handleDownloadIno = () => {
    const blob = new Blob([firmwareCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "masar_esp32_alarm.ino";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-6">
      {/* Minimal Header & Sub-View Switch */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F7]">
          الإنذار والأقفال
        </h1>

        <div className="inline-flex items-center gap-1 p-1 bg-[#12161B] rounded-lg border border-white/[0.08] shrink-0">
          {[
            { id: "control" as const, label: "التحكم" },
            { id: "wiring" as const, label: "التوصيل" },
            { id: "code" as const, label: "كود ESP32" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`px-4 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === tab.id
                  ? "bg-emerald-500 text-[#07110D]"
                  : "text-[#98A2B0] hover:text-[#F3F5F7]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-view 1: Simple Key-Fob Control & Simulator */}
      {subView === "control" && (
        <div className="space-y-5">
          {alarmState.alarmTriggered && (
            <div className="bg-red-500/15 border border-red-500/50 rounded-xl px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
                <span className="text-sm font-semibold text-red-200">
                  {alarmState.alarmReason || "إنذار السيارة نشط"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSendAction("SIREN_OFF")}
                className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                إسكات
              </button>
            </div>
          )}

          {/* Main Compact Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Simulator + Key Fob */}
            <div className="lg:col-span-7 space-y-5">
              <Esp32BenchSimulator
                alarmState={alarmState}
                relays={relays}
                windowLevelPct={windowLevelPct}
                demoRunning={demoRunning}
                demoStepLabel={demoStepLabel}
                soundEnabled={soundEnabled}
                onToggleSound={onToggleSound}
                onRunDemo={onRunDemo}
                onStopDemo={onStopDemo}
              />

              {/* Primary Key-Fob Controls */}
              <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-5 space-y-4">
                {/* Connection Bar */}
                <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-white/[0.07]">
                  <span className="text-xs text-[#98A2B0] truncate">{alarmState.deviceName}</span>
                  {alarmState.connectionMode === "ble" ? (
                    <button
                      type="button"
                      onClick={onDisconnectBle}
                      className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <BluetoothOff className="w-3.5 h-3.5" />
                      <span>قطع</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={bleBusy}
                      onClick={onConnectBle}
                      className="px-3.5 py-1.5 rounded-lg bg-[#F3F5F7] hover:bg-white text-[#0B0D10] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <Bluetooth className="w-3.5 h-3.5" />
                      <span>{bleBusy ? "جاري الربط..." : "ربط ESP32"}</span>
                    </button>
                  )}
                </div>

                {bleError && (
                  <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                    {bleError}
                  </p>
                )}

                {/* Lock / Unlock */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onSendAction("LOCK")}
                    className={`py-6 rounded-xl border transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer ${
                      alarmState.locked
                        ? "bg-emerald-500/15 border-emerald-500/60 text-emerald-300"
                        : "bg-[#181D24] hover:bg-[#1F262F] border-white/[0.08] text-[#F3F5F7]"
                    }`}
                  >
                    <Lock className="w-7 h-7" />
                    <span className="font-display text-lg font-bold">قفل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSendAction("UNLOCK")}
                    className={`py-6 rounded-xl border transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer ${
                      !alarmState.locked
                        ? "bg-sky-500/15 border-sky-500/50 text-sky-200"
                        : "bg-[#181D24] hover:bg-[#1F262F] border-white/[0.08] text-[#F3F5F7]"
                    }`}
                  >
                    <Unlock className="w-7 h-7" />
                    <span className="font-display text-lg font-bold">فتح</span>
                  </button>
                </div>

                {/* Secondary Row */}
                <div className="grid grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSendAction(alarmState.armed ? "DISARM" : "ARM")}
                    className={`py-3 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                      alarmState.armed
                        ? "bg-emerald-500/12 border-emerald-500/45 text-emerald-300"
                        : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7]"
                    }`}
                  >
                    {alarmState.armed ? <ShieldCheck className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                    <span>{alarmState.armed ? "مسلّح" : "تسليح"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSendAction("WIN_UP")}
                    disabled={alarmState.windowsRolling}
                    className={`py-3 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 cursor-pointer transition-colors disabled:opacity-60 ${
                      alarmState.windowsRolling
                        ? "bg-sky-500/20 border-sky-500/50 text-sky-200"
                        : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7]"
                    }`}
                  >
                    <ArrowUpToLine className="w-4 h-4" />
                    <span>الزجاج</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSendAction(alarmState.sirenOn ? "SIREN_OFF" : "SIREN_ON")}
                    className={`py-3 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                      alarmState.sirenOn
                        ? "bg-red-500/20 border-red-500/50 text-red-200"
                        : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7]"
                    }`}
                  >
                    {alarmState.sirenOn ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    <span>السارينة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSendAction("HAZARD")}
                    className={`py-3 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                      alarmState.hazardFlash
                        ? "bg-amber-500/15 border-amber-500/45 text-amber-300"
                        : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7]"
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                    <span>فلاش</span>
                  </button>
                </div>

                {/* Compact Simulation Triggers */}
                {alarmState.connectionMode === "simulation" && (
                  <div className="pt-3 border-t border-white/[0.07] flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onSimulateTrigger("window")}
                      className="px-3 py-1.5 rounded-md bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-xs text-[#C7D0DB] flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUpToLine className="w-3.5 h-3.5 text-sky-400 rotate-180" />
                      <span>إنزال زجاج</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSimulateTrigger("door")}
                      className="px-3 py-1.5 rounded-md bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-xs text-[#C7D0DB] flex items-center gap-1.5 cursor-pointer"
                    >
                      <DoorOpen className="w-3.5 h-3.5 text-amber-400" />
                      <span>فتح باب</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSimulateTrigger("shock")}
                      className="px-3 py-1.5 rounded-md bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-xs text-[#C7D0DB] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      <span>صدمة</span>
                    </button>
                    {(alarmState.doorOpen || alarmState.shockDetected || alarmState.alarmTriggered) && (
                      <button
                        type="button"
                        onClick={() => onSimulateTrigger("clear")}
                        className="px-3 py-1.5 rounded-md bg-[#181D24] border border-white/[0.08] text-xs text-emerald-300 cursor-pointer"
                      >
                        تصفير
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Compact Settings + Security + Log */}
            <div className="lg:col-span-5 space-y-5">
              {/* Auto Window & Alarm Settings */}
              <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-5 space-y-4">
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ autoWindowClose: !config.autoWindowClose })}
                  className={`w-full py-2.5 px-3.5 rounded-lg border text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                    config.autoWindowClose
                      ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                      : "bg-[#181D24] border-white/[0.08] text-[#98A2B0]"
                  }`}
                >
                  <span>رفع الزجاج تلقائياً عند القفل</span>
                  <span>{config.autoWindowClose ? "مفعّل" : "موقوف"}</span>
                </button>

                {config.autoWindowClose && (
                  <div className="grid grid-cols-4 gap-2">
                    {([1, 3, 6, 10] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateConfig({ windowCloseSec: sec })}
                        className={`py-1.5 rounded-lg border text-xs font-mono tabular-nums cursor-pointer ${
                          config.windowCloseSec === sec
                            ? "bg-emerald-500/15 border-emerald-500/55 text-emerald-300"
                            : "bg-[#181D24] border-white/[0.08] text-[#98A2B0]"
                        }`}
                      >
                        {sec}ث
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.07]">
                  {(
                    [
                      { id: "low", label: "حساسية خفيفة" },
                      { id: "medium", label: "متوسطة" },
                      { id: "high", label: "عالية" },
                    ] as Array<{ id: ShockSensitivity; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateConfig({ sensitivity: opt.id })}
                      className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        config.sensitivity === opt.id
                          ? "bg-emerald-500/15 border-emerald-500/55 text-emerald-300"
                          : "bg-[#181D24] border-white/[0.08] text-[#98A2B0]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact Security Card (HMAC-SHA256 + Passkey + Single-Phone Lock) */}
              <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F3F5F7] flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-emerald-400" />
                    <span>حماية هاتفي فقط</span>
                  </h2>
                  <span className="font-mono text-[10px] text-emerald-400">HMAC-SHA256</span>
                </div>

                {/* Master Secret Key */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#98A2B0]">
                    <span>مفتاح التشفير</span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setShowKey((s) => !s)} className="hover:text-[#F3F5F7] cursor-pointer" aria-label="إظهار أو إخفاء">
                        {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button type="button" onClick={handleCopyKey} className="hover:text-[#F3F5F7] cursor-pointer" aria-label="نسخ المفتاح">
                        {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ secretKey: generateMasterSecretHex() })}
                        className="hover:text-[#F3F5F7] cursor-pointer"
                        aria-label="توليد مفتاح جديد"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div
                    dir="ltr"
                    className="bg-[#0B0E12] border border-white/[0.07] rounded-lg px-3 py-2 font-mono text-xs text-[#E2E7EC] truncate"
                  >
                    {showKey ? config.secretKey : "••••••••••••••••••••••••••••••••"}
                  </div>
                </div>

                {/* 6-digit BLE Passkey */}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[#98A2B0]">رمز الإقران</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      dir="ltr"
                      value={config.blePasskey}
                      onChange={(e) => onUpdateConfig({ blePasskey: e.target.value.replace(/[^0-9]/g, "") })}
                      className="w-24 text-center bg-[#0B0E12] border border-white/[0.07] rounded-md px-2 py-1 font-mono text-xs text-[#F3F5F7] focus:outline-none focus:border-emerald-500/60"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ blePasskey: generateBlePasskey() })}
                      className="p-1.5 rounded-md bg-[#181D24] border border-white/[0.08] text-[#98A2B0] hover:text-[#F3F5F7] cursor-pointer"
                      aria-label="توليد رمز جديد"
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Single Phone Lock */}
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ singlePhoneLock: !config.singlePhoneLock })}
                  className={`w-full py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                    config.singlePhoneLock
                      ? "bg-emerald-500/12 border-emerald-500/45 text-emerald-300"
                      : "bg-[#181D24] border-white/[0.08] text-[#98A2B0]"
                  }`}
                >
                  <span>قفل الشريحة على أول هاتف فقط</span>
                  <span>{config.singlePhoneLock ? "مفعّل" : "موقوف"}</span>
                </button>
              </div>

              {/* Compact Event Log */}
              <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                  <h3 className="text-sm font-semibold text-[#F3F5F7]">السجل</h3>
                  {events.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearEvents}
                      className="text-xs text-[#98A2B0] hover:text-[#F3F5F7] flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>مسح</span>
                    </button>
                  )}
                </div>

                <div className="max-h-[168px] overflow-y-auto divide-y divide-white/[0.06] text-xs">
                  {events.length === 0 ? (
                    <p className="text-[#647082] py-2">فارغ</p>
                  ) : (
                    events.map((ev) => (
                      <div key={ev.id} className="py-2 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`font-medium shrink-0 w-10 ${
                              ev.kind === "alarm" || ev.kind === "door" || ev.kind === "shock"
                                ? "text-red-400"
                                : ev.kind === "lock" || ev.kind === "arm"
                                  ? "text-emerald-400"
                                  : "text-[#98A2B0]"
                            }`}
                          >
                            {EVENT_LABELS[ev.kind]}
                          </span>
                          <span className="text-[#E2E7EC] truncate">{ev.message}</span>
                        </div>
                        <span className="font-mono text-[10px] text-[#647082] tabular-nums shrink-0">{ev.timestamp}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-view 2: Wiring Diagram & BOM */}
      {subView === "wiring" && (
        <div className="space-y-5">
          <WiringDiagramSvg />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#F3F5F7] border-b border-white/[0.07] pb-3">أطراف ESP32</h3>
              <div className="divide-y divide-white/[0.06] text-xs">
                {ESP32_PIN_MAP.map((row) => (
                  <div key={row.gpio} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#E2E7EC]">{row.component}</span>
                    <span className="font-mono text-emerald-400 shrink-0">{row.gpio}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#F3F5F7] border-b border-white/[0.07] pb-3">القطع المطلوبة</h3>
              <div className="divide-y divide-white/[0.06] text-xs">
                {ESP32_PARTS_LIST.map((part) => (
                  <div key={part.name} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#E2E7EC]">{part.name}</span>
                    <span className="font-mono text-[#98A2B0] shrink-0">× {part.qty}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-view 3: Ready-to-Flash ESP32 Firmware */}
      {subView === "code" && (
        <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
            <span className="font-mono text-xs text-emerald-400">masar_esp32_alarm.ino</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3.5 py-2 rounded-lg bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-xs font-medium text-[#F3F5F7] flex items-center gap-1.5 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? "تم النسخ" : "نسخ"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadIno}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07110D] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل .ino</span>
              </button>
            </div>
          </div>

          <pre
            dir="ltr"
            className="bg-[#090C10] border border-white/[0.07] rounded-lg p-4 overflow-x-auto max-h-[480px] text-xs font-mono leading-relaxed text-[#D8E0E8]"
          >
            <code>{firmwareCode}</code>
          </pre>
        </div>
      )}
    </section>
  );
}
