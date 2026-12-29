import { useState } from "react";
import {
  Activity,
  Car,
  DoorOpen,
  Play,
  ShieldAlert,
  ShieldCheck,
  Square,
  Unlock,
  Volume2,
  VolumeX,
} from "lucide-react";
import heroCarImg from "../assets/images/remote_car_hero_1798462072526.jpg";
import type { Lang, Translations } from "../lib/i18n";
import type { Esp32AlarmState, RelayVisualState } from "../types/vehicle";

interface Esp32BenchSimulatorProps {
  lang: Lang;
  t: Translations;
  alarmState: Esp32AlarmState;
  relays: RelayVisualState;
  windowLevelPct: number;
  demoRunning: boolean;
  demoStepLabel: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRunDemo: () => void;
  onStopDemo: () => void;
}

export function Esp32BenchSimulator({
  lang,
  t,
  alarmState,
  relays,
  windowLevelPct,
  demoRunning,
  demoStepLabel,
  soundEnabled,
  onToggleSound,
  onRunDemo,
  onStopDemo,
}: Esp32BenchSimulatorProps) {
  const [viewMode, setViewMode] = useState<"studio" | "schematic">("studio");
  const [imgFailed, setImgFailed] = useState(false);

  const statusTone = alarmState.alarmTriggered
    ? "alarm"
    : alarmState.locked && alarmState.armed
      ? "locked"
      : "unlocked";

  const statusLabel = alarmState.alarmTriggered
    ? t.alarmActive
    : alarmState.locked && alarmState.armed
      ? t.lockedState
      : t.unlockedState;

  const statusAccentText =
    statusTone === "alarm"
      ? "text-red-400"
      : statusTone === "locked"
        ? "text-emerald-400"
        : "text-sky-400";

  const statusDot =
    statusTone === "alarm"
      ? "bg-red-500 animate-ping"
      : statusTone === "locked"
        ? "bg-emerald-400"
        : "bg-sky-400";

  const borderTone = alarmState.alarmTriggered
    ? "border-red-500/45"
    : alarmState.hazardFlash
      ? "border-amber-400/45"
      : "border-white/[0.08]";

  const windows = [
    { key: "FL", label: t.winFL, start: 0 },
    { key: "FR", label: t.winFR, start: 22 },
    { key: "RL", label: t.winRL, start: 44 },
    { key: "RR", label: t.winRR, start: 66 },
  ].map((w) => {
    const pct = alarmState.windowsRolling
      ? Math.max(0, Math.min(100, Math.round(((windowLevelPct - w.start) / 34) * 100)))
      : alarmState.windowsUp
        ? 100
        : 0;
    return { ...w, pct };
  });

  const relayList = [
    { id: "lock", label: "LOCK", pin: "25", active: relays.lockPulse, tone: "bg-emerald-400", text: "text-emerald-300" },
    { id: "unlock", label: "UNLOCK", pin: "26", active: relays.unlockPulse, tone: "bg-sky-400", text: "text-sky-300" },
    { id: "siren", label: "SIREN", pin: "27", active: relays.siren, tone: "bg-red-500", text: "text-red-300" },
    { id: "hazard", label: "HAZARD", pin: "14", active: relays.hazard, tone: "bg-amber-400", text: "text-amber-300" },
    { id: "win", label: "WIN UP", pin: "13", active: relays.windowUp, tone: "bg-cyan-400", text: "text-cyan-300" },
  ];

  return (
    <div
      className={`overflow-hidden rounded-3xl border bg-[#101318] transition-colors duration-300 ${borderTone}`}
    >
      {/* Visual Hero Stage */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0b0e12] sm:aspect-[16/9]">
        {viewMode === "studio" && !imgFailed ? (
          <>
            <img
              src={heroCarImg}
              alt="Vehicle studio view"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover object-center transition-all duration-500 ${
                alarmState.alarmTriggered
                  ? "brightness-95 contrast-110 saturate-110"
                  : alarmState.locked
                    ? "brightness-90 contrast-105"
                    : "brightness-100"
              }`}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101318] via-[#090B0E]/35 to-[#090B0E]/55" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090B0E]/45 via-transparent to-[#090B0E]/45" />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#0b0e13]">
            <svg viewBox="0 0 360 190" className="h-[88%] w-auto select-none">
              <defs>
                <radialGradient id="alarmWash" cx="50%" cy="50%" r="50%">
                  <stop
                    offset="0%"
                    stopColor={
                      alarmState.alarmTriggered
                        ? "#ef4444"
                        : alarmState.hazardFlash
                          ? "#f59e0b"
                          : "#10b981"
                    }
                    stopOpacity={alarmState.alarmTriggered || alarmState.hazardFlash ? "0.24" : "0.08"}
                  />
                  <stop offset="100%" stopColor="#0b0e13" stopOpacity="0" />
                </radialGradient>
              </defs>
              <ellipse cx="180" cy="95" rx="145" ry="72" fill="url(#alarmWash)" />

              {/* Subtle shock rings */}
              {alarmState.shockDetected && (
                <>
                  <circle
                    cx="180"
                    cy="95"
                    r="58"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2"
                    opacity="0.7"
                    className="animate-ping"
                  />
                  <circle
                    cx="180"
                    cy="95"
                    r="82"
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="1.5"
                    strokeDasharray="6 6"
                    opacity="0.6"
                  />
                </>
              )}

              {/* Top-down sedan silhouette */}
              <g transform="translate(86, 48)">
                {/* Chassis */}
                <rect
                  x="0"
                  y="0"
                  width="188"
                  height="94"
                  rx="30"
                  fill="#151a22"
                  stroke={
                    alarmState.alarmTriggered
                      ? "#ef4444"
                      : alarmState.locked
                        ? "#10b981"
                        : "#38bdf8"
                  }
                  strokeWidth="2"
                />
                {/* Cabin glass */}
                <rect
                  x="44"
                  y="14"
                  width="96"
                  height="66"
                  rx="16"
                  fill="#0b1017"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="1.2"
                />
                {/* Roof */}
                <rect
                  x="68"
                  y="22"
                  width="54"
                  height="50"
                  rx="10"
                  fill="#1b222d"
                  stroke="rgba(255,255,255,0.08)"
                />
                {/* Side windows bar indicators */}
                <rect
                  x="56"
                  y="10"
                  width="32"
                  height="4"
                  rx="2"
                  fill={alarmState.windowsUp ? "#10b981" : "#38bdf8"}
                  opacity={alarmState.windowsRolling ? "0.6" : "0.95"}
                />
                <rect
                  x="96"
                  y="10"
                  width="32"
                  height="4"
                  rx="2"
                  fill={alarmState.windowsUp ? "#10b981" : "#38bdf8"}
                  opacity={alarmState.windowsRolling ? "0.6" : "0.95"}
                />
                <rect
                  x="56"
                  y="80"
                  width="32"
                  height="4"
                  rx="2"
                  fill={alarmState.windowsUp ? "#10b981" : "#38bdf8"}
                  opacity={alarmState.windowsRolling ? "0.6" : "0.95"}
                />
                <rect
                  x="96"
                  y="80"
                  width="32"
                  height="4"
                  rx="2"
                  fill={alarmState.windowsUp ? "#10b981" : "#38bdf8"}
                  opacity={alarmState.windowsRolling ? "0.6" : "0.95"}
                />

                {/* Swinging driver door when open */}
                <g
                  style={{
                    transformOrigin: "72px 0px",
                    transform: alarmState.doorOpen ? "rotate(-42deg)" : "rotate(0deg)",
                    transition: "transform 300ms ease",
                  }}
                >
                  <line
                    x1="72"
                    y1="0"
                    x2="112"
                    y2="0"
                    stroke={alarmState.doorOpen ? "#f59e0b" : "rgba(255,255,255,0.35)"}
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </g>

                {/* Hazard corner lights */}
                {[
                  [14, 10],
                  [14, 84],
                  [174, 10],
                  [174, 84],
                ].map(([cx, cy], idx) => (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r={relays.hazard ? 5.5 : 3}
                    fill={relays.hazard ? "#fbbf24" : "#2d3542"}
                    opacity={relays.hazard ? 1 : 0.6}
                  />
                ))}
              </g>
            </svg>
          </div>
        )}

        {/* Ambient hazard / alarm edge wash */}
        {(relays.hazard || alarmState.alarmTriggered) && (
          <div
            className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${
              alarmState.alarmTriggered
                ? "shadow-[inset_0_0_90px_rgba(239,68,68,0.45)]"
                : "shadow-[inset_0_0_80px_rgba(245,158,11,0.38)]"
            }`}
          />
        )}

        {/* Top overlay bar */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center gap-2">
              <span className={`inline-block h-2 w-2 rounded-full ${statusDot}`} />
              <span className={`text-xs font-semibold tracking-wide ${statusAccentText}`}>
                {statusLabel}
              </span>
            </div>
            {alarmState.alarmReason && alarmState.alarmTriggered && (
              <p className="mt-1 text-xs text-red-200/90">{alarmState.alarmReason}</p>
            )}
            {demoRunning && demoStepLabel && (
              <p className="mt-1 text-xs text-amber-300/95">{demoStepLabel}</p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex rounded-xl border border-white/10 bg-[#090B0E]/65 p-0.5 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setViewMode("studio")}
                aria-label="Studio view"
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  viewMode === "studio"
                    ? "bg-white/15 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Car className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("schematic")}
                aria-label="Schematic view"
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  viewMode === "schematic"
                    ? "bg-white/15 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label="Toggle sound"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md transition-colors ${
                soundEnabled
                  ? "border-white/15 bg-white/10 text-white"
                  : "border-white/10 bg-[#090B0E]/65 text-slate-400 hover:text-white"
              }`}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            {demoRunning ? (
              <button
                type="button"
                onClick={onStopDemo}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/20 px-3 text-xs font-medium text-amber-200 backdrop-blur-md transition hover:bg-amber-500/30"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{t.stop}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRunDemo}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-[#090B0E]/65 px-3 text-xs font-medium text-slate-200 backdrop-blur-md transition hover:bg-white/10 hover:text-white"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>{t.demo}</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom overlay live vehicle metrics */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-4 pb-4 sm:px-5 sm:pb-5">
          <div className="flex items-center gap-4 text-xs sm:gap-5">
            <div className="flex items-center gap-1.5 text-slate-200">
              <DoorOpen
                className={`h-3.5 w-3.5 ${alarmState.doorOpen ? "text-amber-400" : "text-slate-400"}`}
              />
              <span className="text-slate-400">{t.sensorDoor}:</span>
              <span className={alarmState.doorOpen ? "font-medium text-amber-300" : "text-slate-200"}>
                {alarmState.doorOpen ? t.doorOpenAlert : t.doorClosed}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-200">
              <Activity
                className={`h-3.5 w-3.5 ${
                  alarmState.shockDetected ? "text-red-400" : "text-slate-400"
                }`}
              />
              <span className="text-slate-400">{t.sensorShock}:</span>
              <span
                className={alarmState.shockDetected ? "font-medium text-red-300" : "text-slate-200"}
              >
                {alarmState.shockDetected ? t.shockAlert : t.shockCalm}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300">
            {statusTone === "alarm" ? (
              <ShieldAlert className="h-4 w-4 text-red-400" />
            ) : statusTone === "locked" ? (
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            ) : (
              <Unlock className="h-4 w-4 text-sky-400" />
            )}
            <span className="tabular-nums font-mono text-slate-200">
              {alarmState.batteryVolts.toFixed(1)}V
            </span>
          </div>
        </div>
      </div>

      {/* Power Windows + 5-Channel Relay Dock */}
      <div className="grid gap-5 border-t border-white/[0.07] p-4 sm:grid-cols-2 sm:p-5">
        {/* 4 Sequential Windows */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">{t.winStatusTitle}</span>
            <span
              className={`text-xs font-medium ${
                alarmState.windowsRolling
                  ? "text-cyan-300"
                  : alarmState.windowsUp
                    ? "text-emerald-400"
                    : "text-amber-300"
              }`}
            >
              {alarmState.windowsRolling
                ? t.winRolling
                : alarmState.windowsUp
                  ? t.winClosed
                  : t.winOpen}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {windows.map((w) => (
              <div key={w.key} className="space-y-1.5">
                <div className="relative h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      w.pct === 100
                        ? "bg-emerald-400"
                        : alarmState.windowsRolling
                          ? "bg-cyan-400"
                          : "bg-amber-400/70"
                    }`}
                    style={{ width: `${w.pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400 truncate">{lang === "ar" ? w.label : w.key}</span>
                  <span className="font-mono tabular-nums text-slate-500">{w.pct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 5-Channel Relay Strip */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">{t.relaysTitle}</span>
            <span className="font-mono text-[10px] text-slate-500">
              {alarmState.connectionMode === "ble" ? alarmState.deviceName : t.simulation}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {relayList.map((r) => (
              <div
                key={r.id}
                className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2 transition-colors ${
                  r.active
                    ? "border-white/20 bg-white/[0.06]"
                    : "border-white/[0.05] bg-[#0c0f14]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    r.active ? r.tone : "bg-white/15"
                  }`}
                />
                <span
                  className={`font-mono text-[9px] font-medium tracking-tight ${
                    r.active ? r.text : "text-slate-500"
                  }`}
                >
                  {r.label}
                </span>
                <span className="font-mono text-[9px] tabular-nums text-slate-600">G{r.pin}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
