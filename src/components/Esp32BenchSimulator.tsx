import { useEffect, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";
import type { Esp32AlarmState } from "../types/vehicle";

export interface RelayVisualState {
  lockPulse: boolean;
  unlockPulse: boolean;
  siren: boolean;
  hazard: boolean;
  windowUp: boolean;
}

interface Esp32BenchSimulatorProps {
  alarmState: Esp32AlarmState;
  relays: RelayVisualState;
  windowLevelPct: number;
  demoRunning: boolean;
  demoStepLabel: string | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRunDemo: () => void;
  onStopDemo: () => void;
}

export function Esp32BenchSimulator({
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
  const [blinkOn, setBlinkOn] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setBlinkOn((b) => !b);
    }, 420);
    return () => window.clearInterval(id);
  }, []);

  const showHazard = (alarmState.hazardFlash || relays.hazard || alarmState.alarmTriggered) && blinkOn;
  const armedLedOn = alarmState.armed && blinkOn;

  const winLevels = [
    Math.min(100, Math.max(0, windowLevelPct * 1.15)),
    Math.min(100, Math.max(0, windowLevelPct * 1.08)),
    Math.min(100, Math.max(0, windowLevelPct * 0.96)),
    Math.min(100, Math.max(0, windowLevelPct)),
  ];

  const relayChips = [
    { label: "LOCK", pin: "25", active: relays.lockPulse, dot: "bg-emerald-400" },
    { label: "UNLOCK", pin: "26", active: relays.unlockPulse, dot: "bg-sky-400" },
    { label: "SIREN", pin: "27", active: relays.siren || alarmState.sirenOn, dot: "bg-red-400" },
    { label: "HAZARD", pin: "14", active: showHazard, dot: "bg-amber-400" },
    { label: "WIN UP", pin: "13", active: relays.windowUp || alarmState.windowsRolling, dot: "bg-sky-400" },
  ];

  return (
    <div className="bg-[#12161B] border border-white/[0.08] rounded-xl overflow-hidden">
      {/* Compact Header */}
      <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${armedLedOn ? "bg-emerald-400" : "bg-white/15"}`}
            aria-hidden="true"
          />
          <span className="text-sm font-semibold text-[#F3F5F7] truncate">
            {demoStepLabel ?? (alarmState.alarmTriggered ? "إنذار نشط" : alarmState.locked ? "مقفلة ومحمية" : "مفتوحة")}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? "كتم الصوت" : "تشغيل الصوت"}
            className={`p-2 rounded-lg border cursor-pointer transition-colors ${
              soundEnabled
                ? "bg-emerald-500/15 border-emerald-500/45 text-emerald-300"
                : "bg-[#181D24] border-white/[0.08] text-[#98A2B0] hover:text-[#F3F5F7]"
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={demoRunning ? onStopDemo : onRunDemo}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              demoRunning
                ? "bg-red-500/85 hover:bg-red-500 text-white"
                : "bg-emerald-500 hover:bg-emerald-400 text-[#07110D]"
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>{demoRunning ? "إيقاف" : "تجربة"}</span>
          </button>
        </div>
      </div>

      {/* Car Visual */}
      <div className="bg-[#0B0E12] px-5 pt-5 pb-4 flex flex-col items-center gap-5">
        <svg
          viewBox="0 0 420 210"
          className="w-full max-w-[390px] h-auto block"
          role="img"
          aria-label="السيارة"
        >
          {alarmState.shockDetected && (
            <>
              <ellipse
                cx="210"
                cy="105"
                rx={blinkOn ? 168 : 148}
                ry={blinkOn ? 84 : 70}
                fill="none"
                stroke="rgba(245, 158, 11, 0.45)"
                strokeWidth="2"
              />
            </>
          )}

          {alarmState.sirenOn && blinkOn && (
            <ellipse
              cx="210"
              cy="105"
              rx="160"
              ry="78"
              fill="rgba(239, 68, 68, 0.09)"
              stroke="rgba(239, 68, 68, 0.45)"
              strokeWidth="1.5"
            />
          )}

          <rect x="74" y="54" width="272" height="106" rx="34" fill="rgba(0,0,0,0.55)" />

          {[
            [108, 42],
            [268, 42],
            [108, 152],
            [268, 152],
          ].map(([wx, wy], idx) => (
            <rect key={idx} x={wx} y={wy} width="44" height="16" rx="4" fill="#090B0E" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          ))}

          {alarmState.doorOpen && (
            <g transform="translate(222, 50) rotate(-32)">
              <rect x="-58" y="-8" width="58" height="10" rx="4" fill="#7F1D1D" stroke="#EF4444" strokeWidth="1.5" />
            </g>
          )}

          <rect
            x="72"
            y="50"
            width="276"
            height="110"
            rx="32"
            fill="#1E252F"
            stroke={
              alarmState.alarmTriggered
                ? "rgba(239,68,68,0.85)"
                : alarmState.locked
                  ? "rgba(16,185,129,0.65)"
                  : "rgba(56,189,248,0.6)"
            }
            strokeWidth="2"
          />

          <rect x="122" y="63" width="166" height="84" rx="20" fill="#10151C" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <rect x="166" y="70" width="90" height="70" rx="12" fill="#1B232D" />

          {[
            { cx: 185, cy: 58 },
            { cx: 235, cy: 58 },
            { cx: 185, cy: 152 },
            { cx: 235, cy: 152 },
          ].map((dot, idx) => (
            <circle key={idx} cx={dot.cx} cy={dot.cy} r="4" fill={alarmState.locked ? "#10B981" : "#38BDF8"} />
          ))}

          <rect x="234" y="38" width="16" height="12" rx="4" fill="#2A3340" />
          <rect x="234" y="160" width="16" height="12" rx="4" fill="#2A3340" />

          <rect x="342" y="68" width="7" height="22" rx="3" fill={showHazard ? "#F59E0B" : "#D6E3EF"} />
          <rect x="342" y="120" width="7" height="22" rx="3" fill={showHazard ? "#F59E0B" : "#D6E3EF"} />
          <rect x="71" y="68" width="7" height="22" rx="3" fill={showHazard ? "#F59E0B" : "#EF4444"} />
          <rect x="71" y="120" width="7" height="22" rx="3" fill={showHazard ? "#F59E0B" : "#EF4444"} />

          {showHazard && (
            <>
              <circle cx="342" cy="60" r="10" fill="rgba(245,158,11,0.55)" />
              <circle cx="342" cy="150" r="10" fill="rgba(245,158,11,0.55)" />
              <circle cx="78" cy="60" r="10" fill="rgba(245,158,11,0.55)" />
              <circle cx="78" cy="150" r="10" fill="rgba(245,158,11,0.55)" />
            </>
          )}

          <text
            x="211"
            y="109"
            textAnchor="middle"
            fill={alarmState.alarmTriggered ? "#FCA5A5" : alarmState.locked ? "#6EE7B7" : "#7DD3FC"}
            fontSize="12"
            fontWeight="700"
            fontFamily="IBM Plex Mono, monospace"
          >
            {alarmState.alarmTriggered ? "ALARM" : alarmState.locked ? "LOCKED" : "OPEN"}
          </text>
        </svg>

        {/* Compact Window Progress Strip */}
        <div className="w-full grid grid-cols-4 gap-2.5">
          {["أمام يمين", "أمام يسار", "خلف يمين", "خلف يسار"].map((label, i) => (
            <div key={label} className="space-y-1">
              <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-200 ${
                    alarmState.windowsRolling
                      ? "bg-sky-400"
                      : winLevels[i] >= 98
                        ? "bg-emerald-500"
                        : "bg-amber-400"
                  }`}
                  style={{ width: `${Math.round(winLevels[i])}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-[#98A2B0]">
                <span>{label}</span>
                <span className="font-mono tabular-nums">{Math.round(winLevels[i])}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Compact 5-Relay Indicator Strip */}
      <div className="px-4 py-3 border-t border-white/[0.07] bg-[#0F1318] grid grid-cols-5 gap-2 text-center font-mono text-[10px]">
        {relayChips.map((chip) => (
          <div
            key={chip.pin}
            className={`py-1.5 rounded-md border flex flex-col items-center gap-1 transition-colors ${
              chip.active
                ? "bg-white/[0.07] border-white/25 text-[#F3F5F7]"
                : "bg-[#151A22] border-white/[0.05] text-[#647082]"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${chip.active ? chip.dot : "bg-white/15"}`} />
            <span className="truncate">{chip.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
