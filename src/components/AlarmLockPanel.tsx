import { useMemo, useState } from "react";
import {
  ArrowUpFromLine,
  Bluetooth,
  BluetoothConnected,
  Check,
  Copy,
  DoorOpen,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  ShieldOff,
  Siren,
  Trash2,
  Unlock,
  VolumeX,
  Waves,
  Zap,
} from "lucide-react";
import { generateBlePasskey, generateMasterSecretHex } from "../lib/esp32Ble";
import {
  ESP32_PARTS_LIST,
  ESP32_PIN_MAP,
  generateEsp32ArduinoCode,
} from "../lib/esp32Firmware";
import type { Lang, Translations } from "../lib/i18n";
import type {
  AlarmAction,
  AlarmConfig,
  AlarmEvent,
  AppTab,
  Esp32AlarmState,
  RelayVisualState,
  ShockSensitivity,
} from "../types/vehicle";
import { Esp32BenchSimulator } from "./Esp32BenchSimulator";

interface AlarmLockPanelProps {
  lang: Lang;
  t: Translations;
  activeTab: AppTab;
  alarmState: Esp32AlarmState;
  alarmConfig: AlarmConfig;
  alarmEvents: AlarmEvent[];
  relays: RelayVisualState;
  windowLevelPct: number;
  bleSupported: boolean;
  isConnecting: boolean;
  connectionError: string | null;
  demoRunning: boolean;
  demoStepLabel: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRunDemo: () => void;
  onStopDemo: () => void;
  onConnectBle: () => void;
  onDisconnectBle: () => void;
  onAlarmAction: (action: AlarmAction) => void;
  onUpdateConfig: (next: AlarmConfig) => void;
  onSimulateDoorToggle: () => void;
  onSimulateShock: () => void;
  onSimulateWindowsDown: () => void;
  onResetSensors: () => void;
  onClearEvents: () => void;
}

const WIN_PULSES: Array<1 | 3 | 6 | 10> = [1, 3, 6, 10];
const SENS_LEVELS: ShockSensitivity[] = ["low", "medium", "high"];

export function AlarmLockPanel({
  lang,
  t,
  activeTab,
  alarmState,
  alarmConfig,
  alarmEvents,
  relays,
  windowLevelPct,
  bleSupported,
  isConnecting,
  connectionError,
  demoRunning,
  demoStepLabel,
  soundEnabled,
  onToggleSound,
  onRunDemo,
  onStopDemo,
  onConnectBle,
  onDisconnectBle,
  onAlarmAction,
  onUpdateConfig,
  onSimulateDoorToggle,
  onSimulateShock,
  onSimulateWindowsDown,
  onResetSensors,
  onClearEvents,
}: AlarmLockPanelProps) {
  const [revealSecret, setRevealSecret] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const firmwareCode = useMemo(
    () => generateEsp32ArduinoCode(alarmConfig),
    [alarmConfig],
  );

  const handleCopySecret = async () => {
    try {
      await navigator.clipboard.writeText(alarmConfig.secretKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Clipboard blocked in some webviews
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(firmwareCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked in some webviews
    }
  };

  const handleDownloadIno = () => {
    const blob = new Blob([firmwareCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "marasi_esp32_alarm.ino";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (activeTab === "wiring") {
    return (
      <div className="space-y-6">
        {/* Clean inline SVG wiring schematic */}
        <section className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#101318] p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">
              {lang === "ar" ? "مخطط التوصيل" : "Wiring Diagram"}
            </h2>
            <span className="font-mono text-xs text-slate-400">12V → LM2596 → 5V</span>
          </div>

          <div className="overflow-x-auto pb-1">
            <svg
              viewBox="0 0 820 310"
              className="mx-auto h-auto min-w-[680px] w-full select-none"
              role="img"
              aria-label="ESP32 5-channel relay and window closer wiring diagram"
            >
              <rect x="0" y="0" width="820" height="310" rx="18" fill="#0B0E13" />

              {/* Power rail top */}
              <rect x="24" y="24" width="138" height="58" rx="12" fill="#131820" stroke="#f59e0b" strokeOpacity="0.45" />
              <text x="93" y="49" textAnchor="middle" fill="#fcd34d" fontSize="11" fontWeight="600">
                CAR 12V + 3A FUSE
              </text>
              <text x="93" y="67" textAnchor="middle" fill="#94a3b8" fontSize="10">
                LM2596 → 5V DC
              </text>
              <path d="M162 53 L285 53 L285 78" fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 4" />

              {/* Sensors left */}
              <rect x="24" y="122" width="150" height="62" rx="12" fill="#131820" stroke="rgba(255,255,255,0.14)" />
              <text x="99" y="148" textAnchor="middle" fill="#e2e8f0" fontSize="12" fontWeight="600">
                SW-420
              </text>
              <text x="99" y="167" textAnchor="middle" fill="#94a3b8" fontSize="10">
                Shock Sensor → DO
              </text>
              <path d="M174 153 L250 153" fill="none" stroke="#38bdf8" strokeWidth="2" />

              <rect x="24" y="206" width="150" height="62" rx="12" fill="#131820" stroke="rgba(255,255,255,0.14)" />
              <text x="99" y="232" textAnchor="middle" fill="#e2e8f0" fontSize="12" fontWeight="600">
                Door Switch
              </text>
              <text x="99" y="251" textAnchor="middle" fill="#94a3b8" fontSize="10">
                GND when open
              </text>
              <path d="M174 237 L250 237" fill="none" stroke="#38bdf8" strokeWidth="2" />

              {/* ESP32 center */}
              <rect x="250" y="78" width="166" height="196" rx="16" fill="#141a24" stroke="#10b981" strokeOpacity="0.55" strokeWidth="1.5" />
              <text x="333" y="108" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="700">
                ESP32 DevKit
              </text>
              <text x="333" y="126" textAnchor="middle" fill="#10b981" fontSize="10">
                BLE + HMAC-SHA256
              </text>

              <text x="264" y="157" fill="#7dd3fc" fontSize="10" fontFamily="monospace">G32</text>
              <text x="264" y="241" fill="#7dd3fc" fontSize="10" fontFamily="monospace">G33</text>

              {[
                { pin: "G25", y: 152, color: "#34d399", label: "LOCK" },
                { pin: "G26", y: 178, color: "#38bdf8", label: "UNLOCK" },
                { pin: "G27", y: 204, color: "#f87171", label: "SIREN" },
                { pin: "G14", y: 230, color: "#fbbf24", label: "HAZARD" },
                { pin: "G13", y: 256, color: "#22d3ee", label: "WIN UP" },
              ].map((line) => (
                <g key={line.pin}>
                  <text x="404" y={line.y + 4} textAnchor="end" fill={line.color} fontSize="10" fontFamily="monospace">
                    {line.pin}
                  </text>
                  <path
                    d={`M416 ${line.y} L492 ${line.y}`}
                    fill="none"
                    stroke={line.color}
                    strokeWidth="2"
                  />
                </g>
              ))}

              {/* Reset note */}
              <rect x="250" y="282" width="166" height="20" rx="6" fill="transparent" />
              <text x="333" y="294" textAnchor="middle" fill="#64748b" fontSize="9.5">
                Hold BOOT (G0) 5s to reset owner phone
              </text>

              {/* Relay Module */}
              <rect x="492" y="114" width="150" height="162" rx="14" fill="#131820" stroke="rgba(255,255,255,0.16)" />
              <text x="567" y="135" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="600">
                5-Ch Relay (5V)
              </text>

              {[
                { label: "CH1 · Lock Pulse", y: 152, color: "#34d399" },
                { label: "CH2 · Unlock Pulse", y: 178, color: "#38bdf8" },
                { label: "CH3 · Siren / Horn", y: 204, color: "#f87171" },
                { label: "CH4 · Hazard Lights", y: 230, color: "#fbbf24" },
                { label: "CH5 · Window Module", y: 256, color: "#22d3ee" },
              ].map((ch) => (
                <g key={ch.label}>
                  <circle cx="508" cy={ch.y} r="3.5" fill={ch.color} />
                  <text x="520" y={ch.y + 4} fill="#cbd5e1" fontSize="10">
                    {ch.label}
                  </text>
                  <path
                    d={`M642 ${ch.y} L678 ${ch.y}`}
                    fill="none"
                    stroke={ch.color}
                    strokeWidth="1.6"
                    strokeDasharray="3 3"
                  />
                </g>
              ))}

              {/* Car loads right */}
              {[
                { text: "Central Lock", y: 141, h: 48, border: "#10b981" },
                { text: "Siren / Hazards", y: 196, h: 42, border: "#f59e0b" },
                { text: "4x Window Closer", y: 245, h: 31, border: "#06b6d4" },
              ].map((box) => (
                <g key={box.text}>
                  <rect
                    x="678"
                    y={box.y}
                    width="118"
                    height={box.h}
                    rx="10"
                    fill="#131820"
                    stroke={box.border}
                    strokeOpacity="0.45"
                  />
                  <text
                    x="737"
                    y={box.y + box.h / 2 + 4}
                    textAnchor="middle"
                    fill="#e2e8f0"
                    fontSize="10.5"
                    fontWeight="500"
                  >
                    {box.text}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </section>

        {/* Pinout + BOM */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-3xl border border-white/[0.08] bg-[#101318] p-5 sm:p-6">
            <h3 className="font-display mb-4 text-sm font-semibold text-white">
              {t.pinMapTitle}
            </h3>
            <div className="divide-y divide-white/[0.06]">
              {ESP32_PIN_MAP.map((row) => (
                <div
                  key={row.gpio}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100">
                      {lang === "ar" ? row.component : row.componentEn}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {lang === "ar" ? row.trigger : row.triggerEn}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-emerald-400">
                    {row.gpio}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-white/[0.08] bg-[#101318] p-5 sm:p-6">
            <h3 className="font-display mb-4 text-sm font-semibold text-white">
              {t.partsTitle}
            </h3>
            <div className="divide-y divide-white/[0.06]">
              {ESP32_PARTS_LIST.map((item) => (
                <div
                  key={item.name}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100">
                      {lang === "ar" ? item.name : item.nameEn}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {lang === "ar" ? item.note : item.noteEn}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                    ×{item.qty}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (activeTab === "code") {
    return (
      <section className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#101318]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-4 sm:px-6">
          <div>
            <h2 className="font-display text-sm font-semibold text-white">
              marasi_esp32_alarm.ino
            </h2>
            <p className="mt-0.5 text-xs text-amber-300/80">
              {lang === "ar"
                ? "لا ترفع هذا الملف إلى مستودع عام بعد وضع مفتاحك الخاص."
                : "Do not push this file to a public repository with your personal secret key."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-4 text-xs font-medium text-slate-100 transition hover:bg-white/10"
            >
              {copiedCode ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedCode ? t.copied : t.copy}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadIno}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-semibold text-[#090B0E] transition hover:bg-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.downloadIno}</span>
            </button>
          </div>
        </div>

        <pre
          dir="ltr"
          className="max-h-[68vh] overflow-auto bg-[#0b0e13] p-5 text-left font-mono text-xs leading-relaxed text-slate-300"
        >
          <code>{firmwareCode}</code>
        </pre>
      </section>
    );
  }

  // Primary View: Digital Car Key Remote
  return (
    <div className="space-y-6">
      {/* Row 1: Studio Hero + Key Fob */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Esp32BenchSimulator
            lang={lang}
            t={t}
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
        </div>

        {/* Luxury Digital Key Fob */}
        <section className="flex flex-col justify-between gap-5 rounded-3xl border border-white/[0.08] bg-[#101318] p-5 sm:p-6 lg:col-span-5">
          {/* BLE Link Row */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  alarmState.connectionMode === "ble"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                    : "border-white/10 bg-white/[0.04] text-slate-400"
                }`}
              >
                {alarmState.connectionMode === "ble" ? (
                  <BluetoothConnected className="h-4 w-4" />
                ) : (
                  <Bluetooth className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {alarmState.connectionMode === "ble" ? t.connected : t.simulation}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-500">
                  {alarmState.connectionMode === "ble" ? alarmState.deviceName : "ESP32-BLE · AES/HMAC"}
                </p>
              </div>
            </div>

            {alarmState.connectionMode === "ble" ? (
              <button
                type="button"
                onClick={onDisconnectBle}
                className="h-10 shrink-0 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-medium text-slate-200 transition hover:border-red-500/40 hover:text-red-300"
              >
                {t.disconnect}
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectBle}
                disabled={isConnecting || !bleSupported}
                className="h-10 shrink-0 rounded-xl bg-white px-4 text-xs font-semibold text-[#090B0E] transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isConnecting ? t.connecting : t.connect}
              </button>
            )}
          </div>

          {connectionError && (
            <p className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {connectionError}
            </p>
          )}

          {/* Twin Primary Key Controls: Lock & Unlock */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onAlarmAction("LOCK")}
              className={`group flex min-h-[112px] flex-col items-center justify-center gap-2.5 rounded-2xl border transition active:scale-[0.98] ${
                alarmState.locked
                  ? "border-emerald-400/50 bg-emerald-500/12 text-emerald-300"
                  : "border-white/10 bg-[#151921] text-slate-100 hover:border-emerald-400/35 hover:bg-emerald-500/8"
              }`}
            >
              <Lock className="h-7 w-7 transition-transform group-hover:scale-105" />
              <span className="font-display text-base font-semibold">{t.lock}</span>
            </button>

            <button
              type="button"
              onClick={() => onAlarmAction("UNLOCK")}
              className={`group flex min-h-[112px] flex-col items-center justify-center gap-2.5 rounded-2xl border transition active:scale-[0.98] ${
                !alarmState.locked
                  ? "border-sky-400/50 bg-sky-500/12 text-sky-300"
                  : "border-white/10 bg-[#151921] text-slate-100 hover:border-sky-400/35 hover:bg-sky-500/8"
              }`}
            >
              <Unlock className="h-7 w-7 transition-transform group-hover:scale-105" />
              <span className="font-display text-base font-semibold">{t.unlock}</span>
            </button>
          </div>

          {/* 4-Action Secondary Key Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2">
            <button
              type="button"
              onClick={() => onAlarmAction("WIN_UP")}
              disabled={alarmState.windowsRolling}
              className={`flex h-14 items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
                alarmState.windowsRolling
                  ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-200"
                  : "border-white/[0.08] bg-[#141820] text-slate-200 hover:border-cyan-400/35 hover:text-cyan-200"
              }`}
            >
              <ArrowUpFromLine className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {alarmState.windowsRolling ? t.windowsRolling : t.windows}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onAlarmAction(alarmState.armed ? "DISARM" : "ARM")}
              className={`flex h-14 items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
                alarmState.armed
                  ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300"
                  : "border-white/[0.08] bg-[#141820] text-slate-200 hover:border-white/20"
              }`}
            >
              {alarmState.armed ? (
                <ShieldCheck className="h-4 w-4 shrink-0" />
              ) : (
                <ShieldOff className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">{alarmState.armed ? t.armed : t.arm}</span>
            </button>

            <button
              type="button"
              onClick={() => onAlarmAction(alarmState.sirenOn ? "SIREN_OFF" : "SIREN_ON")}
              className={`flex h-14 items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
                alarmState.sirenOn
                  ? "border-red-400/55 bg-red-500/20 text-red-200"
                  : "border-white/[0.08] bg-[#141820] text-slate-200 hover:border-red-400/35 hover:text-red-200"
              }`}
            >
              {alarmState.sirenOn ? (
                <VolumeX className="h-4 w-4 shrink-0" />
              ) : (
                <Siren className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">{alarmState.sirenOn ? t.silence : t.siren}</span>
            </button>

            <button
              type="button"
              onClick={() => onAlarmAction("HAZARD")}
              className={`flex h-14 items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
                alarmState.hazardFlash
                  ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                  : "border-white/[0.08] bg-[#141820] text-slate-200 hover:border-amber-400/35 hover:text-amber-200"
              }`}
            >
              <Zap className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.flash}</span>
            </button>
          </div>

          {/* Compact Sensor Simulation Row (visible when not on live hardware) */}
          {alarmState.connectionMode === "simulation" && (
            <div className="border-t border-white/[0.06] pt-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">{t.testTriggers}</span>
                <button
                  type="button"
                  onClick={onResetSensors}
                  className="flex items-center gap-1 text-[11px] text-slate-500 transition hover:text-slate-200"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t.resetSensors}</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onSimulateWindowsDown}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-2 text-[11px] text-slate-300 transition hover:bg-white/[0.07]"
                >
                  <ArrowUpFromLine className="h-3.5 w-3.5 rotate-180 text-cyan-400" />
                  <span className="truncate">{t.testWinDown}</span>
                </button>
                <button
                  type="button"
                  onClick={onSimulateDoorToggle}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] transition ${
                    alarmState.doorOpen
                      ? "border-amber-400/45 bg-amber-500/12 text-amber-200"
                      : "border-white/[0.07] bg-white/[0.02] text-slate-300 hover:bg-white/[0.07]"
                  }`}
                >
                  <DoorOpen className="h-3.5 w-3.5 text-amber-400" />
                  <span className="truncate">{t.testDoor}</span>
                </button>
                <button
                  type="button"
                  onClick={onSimulateShock}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] transition ${
                    alarmState.shockDetected
                      ? "border-red-400/45 bg-red-500/12 text-red-200"
                      : "border-white/[0.07] bg-white/[0.02] text-slate-300 hover:bg-white/[0.07]"
                  }`}
                >
                  <Waves className="h-3.5 w-3.5 text-red-400" />
                  <span className="truncate">{t.testShock}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Settings, Owner Phone Security, Activity Log */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Settings Card */}
        <section className="rounded-3xl border border-white/[0.08] bg-[#101318] p-5">
          <h3 className="font-display mb-4 text-sm font-semibold text-white">
            {t.settingsTitle}
          </h3>

          <div className="space-y-4">
            {/* Auto window close toggle */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-300">{t.autoWinClose}</span>
              <button
                type="button"
                role="switch"
                aria-checked={alarmConfig.autoWindowClose}
                onClick={() =>
                  onUpdateConfig({
                    ...alarmConfig,
                    autoWindowClose: !alarmConfig.autoWindowClose,
                  })
                }
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  alarmConfig.autoWindowClose ? "bg-emerald-500" : "bg-white/12"
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                    alarmConfig.autoWindowClose
                      ? lang === "ar"
                        ? "left-1"
                        : "right-1"
                      : lang === "ar"
                        ? "right-1"
                        : "left-1"
                  }`}
                />
              </button>
            </div>

            {/* Close pulse duration */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-slate-400">{t.winDuration}</span>
                <span className="font-mono tabular-nums text-slate-300">
                  {alarmConfig.windowCloseSec}
                  {t.secUnit}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#0b0e13] p-1">
                {WIN_PULSES.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateConfig({ ...alarmConfig, windowCloseSec: sec })}
                    className={`h-8 rounded-lg font-mono text-xs tabular-nums transition ${
                      alarmConfig.windowCloseSec === sec
                        ? "bg-white/12 text-white"
                        : "text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    {sec}
                    {t.secUnit}
                  </button>
                ))}
              </div>
            </div>

            {/* Shock sensitivity */}
            <div>
              <span className="mb-2 block text-xs text-slate-400">{t.shockSens}</span>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#0b0e13] p-1">
                {SENS_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => onUpdateConfig({ ...alarmConfig, sensitivity: level })}
                    className={`h-8 rounded-lg text-xs transition ${
                      alarmConfig.sensitivity === level
                        ? "bg-white/12 font-medium text-white"
                        : "text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    {t[level]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Owner Phone Security Card */}
        <section className="rounded-3xl border border-white/[0.08] bg-[#101318] p-5">
          <div className="mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-sm font-semibold text-white">
              {t.securityTitle}
            </h3>
          </div>

          <div className="space-y-4">
            {/* HMAC Secret Key */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-slate-400">{t.secretKey}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRevealSecret((v) => !v)}
                    aria-label="Toggle secret visibility"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    {revealSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySecret}
                    aria-label="Copy secret key"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    {copiedKey ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig({ ...alarmConfig, secretKey: generateMasterSecretHex() })
                    }
                    aria-label="Regenerate secret key"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div
                dir="ltr"
                className="truncate rounded-xl border border-white/[0.07] bg-[#0b0e13] px-3 py-2.5 font-mono text-xs text-emerald-300"
              >
                {revealSecret
                  ? alarmConfig.secretKey
                  : `${alarmConfig.secretKey.slice(0, 6)}••••••••••••••••${alarmConfig.secretKey.slice(-4)}`}
              </div>
            </div>

            {/* 6-digit BLE Passkey */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <KeyRound className="h-3.5 w-3.5" />
                  {t.passkey}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ ...alarmConfig, blePasskey: generateBlePasskey() })
                  }
                  aria-label="Regenerate passkey"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                type="text"
                dir="ltr"
                inputMode="numeric"
                maxLength={6}
                value={alarmConfig.blePasskey}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^0-9]/g, "").slice(0, 6);
                  onUpdateConfig({ ...alarmConfig, blePasskey: digits });
                }}
                className="w-full rounded-xl border border-white/[0.07] bg-[#0b0e13] px-3 py-2.5 font-mono text-sm tracking-[0.25em] text-white outline-none transition focus:border-emerald-400/50"
              />
            </div>

            {/* Single-phone MAC lock toggle */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-300">{t.ownerLock}</span>
              <button
                type="button"
                role="switch"
                aria-checked={alarmConfig.singlePhoneLock}
                onClick={() =>
                  onUpdateConfig({
                    ...alarmConfig,
                    singlePhoneLock: !alarmConfig.singlePhoneLock,
                  })
                }
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  alarmConfig.singlePhoneLock ? "bg-emerald-500" : "bg-white/12"
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                    alarmConfig.singlePhoneLock
                      ? lang === "ar"
                        ? "left-1"
                        : "right-1"
                      : lang === "ar"
                        ? "right-1"
                        : "left-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Activity Log Card */}
        <section className="flex flex-col rounded-3xl border border-white/[0.08] bg-[#101318] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">
              {t.activityLog}
            </h3>
            {alarmEvents.length > 0 && (
              <button
                type="button"
                onClick={onClearEvents}
                className="flex items-center gap-1 text-xs text-slate-500 transition hover:text-slate-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t.clear}</span>
              </button>
            )}
          </div>

          {alarmEvents.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-white/[0.08] py-8 text-xs text-slate-500">
              {t.emptyLog}
            </div>
          ) : (
            <ul className="max-h-56 space-y-2 overflow-y-auto pe-1">
              {alarmEvents.slice(0, 12).map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.04] bg-[#0c0f14] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider ${
                        ev.kind === "alarm" || ev.kind === "siren" || ev.kind === "shock"
                          ? "text-red-400"
                          : ev.kind === "lock" || ev.kind === "arm"
                            ? "text-emerald-400"
                            : ev.kind === "window"
                              ? "text-cyan-400"
                              : "text-sky-400"
                      }`}
                    >
                      {t.evLabels[ev.kind] ?? ev.kind}
                    </span>
                    <p className="truncate text-xs text-slate-200">{ev.message}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                    {ev.timestamp}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
