import { useState } from "react";
import {
  AlertTriangle,
  CarFront,
  CheckCircle2,
  Fan,
  Lock,
  Power,
  Snowflake,
  Timer,
  Unlock,
  Wind,
} from "lucide-react";
import type { IgnitionStage, VehicleTelemetry } from "../types/vehicle";

const HERO_CAR_IMAGE = "/src/assets/images/remote_car_hero_1798462072526.jpg";

interface RemoteStartPanelProps {
  telemetry: VehicleTelemetry;
  onStartEngine: () => void;
  onStopEngine: () => void;
  onTelemetryPatch: (patch: Partial<VehicleTelemetry>) => void;
}

const STAGE_LABEL: Record<IgnitionStage, string> = {
  off: "المحرك متوقف",
  checking: "فحص شروط الأمان...",
  handshake: "مصادقة وحدة الإيموبلايزر...",
  cranking: "بدء تدوير المحرك...",
  stabilizing: "تثبيت دورات التباطؤ (Idle)...",
  running: "المحرك يعمل عن بُعد",
};

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function RemoteStartPanel({
  telemetry,
  onStartEngine,
  onStopEngine,
  onTelemetryPatch,
}: RemoteStartPanelProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const isBusy =
    telemetry.ignitionStage === "checking" ||
    telemetry.ignitionStage === "handshake" ||
    telemetry.ignitionStage === "cranking" ||
    telemetry.ignitionStage === "stabilizing";

  const safetyChecks = [
    {
      label: "وضع الغيار على التوقف (P)",
      ok: telemetry.gear === "P",
      value: telemetry.gear,
    },
    {
      label: "الأبواب مغلقة ومؤمنة",
      ok: telemetry.doorsLocked,
      value: telemetry.doorsLocked ? "مغلقة" : "مفتوحة",
    },
    {
      label: "جهد البطارية كافٍ (≥ 11.8V)",
      ok: telemetry.batteryVolts >= 11.8,
      value: `${telemetry.batteryVolts.toFixed(1)} V`,
    },
    {
      label: "نسبة الوقود كافية (≥ 10%)",
      ok: telemetry.fuelPercent >= 10,
      value: `${Math.round(telemetry.fuelPercent)}%`,
    },
    {
      label: "أعطال حرجة مسجلة",
      ok: !telemetry.dtcCodes.some((c) => c === "P0300" || c === "U0100"),
      value: telemetry.dtcCodes.length === 0 ? "سليم" : `${telemetry.dtcCodes.length} تنبيه`,
    },
  ];

  const canRemoteStart = telemetry.gear === "P" && telemetry.batteryVolts >= 11.8 && telemetry.fuelPercent >= 10;

  return (
    <section className="space-y-8">
      {/* Header */}
      <div className="space-y-1.5 border-b border-white/[0.08] pb-6">
        <p className="text-xs font-medium text-emerald-400">الخيار الثاني · التحكم عن بُعد وتهيئة المقصورة</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F7]">
          التشغيل عن بُعد
        </h1>
        <p className="text-sm text-[#98A2B0] max-w-2xl">
          شغّل المحرك مسبقاً واضبط التكييف والأقفال مع التحقق التلقائي من شروط الأمان عبر قراءات السيارة.
        </p>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Studio Car Hero Visual */}
        <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-white/[0.08] bg-[#12161B] min-h-[300px] lg:min-h-[420px] flex flex-col justify-end">
          {!imgFailed ? (
            <img
              src={HERO_CAR_IMAGE}
              alt="سيارة سيدان حديثة في مرآب مظلم أثناء وضع التشغيل عن بُعد"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#161D26] to-[#0B0D10] flex items-center justify-center">
              <CarFront className="w-24 h-24 text-white/15" />
            </div>
          )}

          {/* Measured Contrast Scrim */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/95 via-[#0B0D10]/35 to-transparent" />

          {/* Subtle Hazard Overlay Hint when active */}
          {telemetry.hazardsOn && (
            <div className="absolute top-5 right-5 px-3 py-1.5 rounded-md bg-amber-500/90 text-[#120E04] text-xs font-semibold">
              إشارات الانتظار مفعّلة
            </div>
          )}

          {/* Bottom Scrim Info */}
          <div className="relative z-10 p-6 sm:p-8 flex flex-wrap items-end justify-between gap-6">
            <div className="space-y-1">
              <p className="text-xs font-medium text-emerald-400">
                {STAGE_LABEL[telemetry.ignitionStage]}
              </p>
              <div className="flex items-baseline gap-3">
                <span className="font-mono tabular-nums text-4xl font-semibold text-[#F3F5F7]">
                  {telemetry.cabinTempC.toFixed(1)}°
                </span>
                <span className="text-sm text-[#98A2B0]">حرارة المقصورة</span>
              </div>
              <p className="text-xs text-[#98A2B0] font-mono tabular-nums">
                الخارج {telemetry.outsideTempC}°C · البطارية {telemetry.batteryVolts.toFixed(1)}V · الوقود {Math.round(telemetry.fuelPercent)}%
              </p>
            </div>

            {telemetry.engineRunning && (
              <div className="text-left">
                <p className="text-xs text-[#98A2B0]">الإيقاف التلقائي بعد</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-emerald-400 mt-0.5">
                  {formatSeconds(telemetry.remoteRemainingSec)}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Ignition & Timer Column */}
        <div className="lg:col-span-5 bg-[#12161B] border border-white/[0.08] rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F3F5F7]">مفتاح التشغيل عن بُعد</h2>
              <span className="text-xs font-mono tabular-nums text-[#98A2B0]">
                {telemetry.rpm} RPM
              </span>
            </div>

            {/* Primary Engine Start/Stop Button */}
            <button
              type="button"
              disabled={isBusy || (!telemetry.engineRunning && !canRemoteStart)}
              onClick={telemetry.engineRunning ? onStopEngine : onStartEngine}
              className={`w-full py-7 px-6 rounded-xl border transition-all duration-200 flex flex-col items-center justify-center gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                telemetry.engineRunning
                  ? "bg-red-500/15 border-red-500/50 hover:bg-red-500/25 text-red-200"
                  : isBusy
                    ? "bg-amber-500/15 border-amber-500/50 text-amber-200"
                    : "bg-emerald-500 hover:bg-emerald-400 border-emerald-400 text-[#07110D]"
              }`}
            >
              <Power className="w-8 h-8" strokeWidth={2.2} />
              <span className="font-display text-lg font-bold">
                {telemetry.engineRunning
                  ? "إيقاف المحرك عن بُعد"
                  : isBusy
                    ? STAGE_LABEL[telemetry.ignitionStage]
                    : "تشغيل المحرك عن بُعد"}
              </span>
              {!telemetry.engineRunning && !isBusy && (
                <span className="text-xs font-medium opacity-80">
                  {canRemoteStart
                    ? `سيعمل المحرك لمدة ${telemetry.remoteTimerMinutes} دقائق`
                    : "تحقق من شروط الأمان بالأسفل قبل التشغيل"}
                </span>
              )}
            </button>

            {/* Auto-Shutoff Timer Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs text-[#98A2B0]">
                <Timer className="w-3.5 h-3.5 text-emerald-400" />
                <span>مدة التشغيل قبل الإيقاف التلقائي</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([5, 10, 15] as const).map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() =>
                      onTelemetryPatch({
                        remoteTimerMinutes: min,
                        remoteRemainingSec: telemetry.engineRunning ? min * 60 : telemetry.remoteRemainingSec,
                      })
                    }
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      telemetry.remoteTimerMinutes === min
                        ? "bg-emerald-500/15 border-emerald-500/60 text-emerald-300"
                        : "bg-[#181D24] border-white/[0.08] text-[#98A2B0] hover:text-[#F3F5F7]"
                    }`}
                  >
                    {min} دقائق
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Vehicle Body Actions */}
          <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
            <span className="text-xs text-[#98A2B0] block">تحكم سريع بالهيكل</span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onTelemetryPatch({ doorsLocked: !telemetry.doorsLocked })}
                className={`py-3 px-2 rounded-lg border text-xs font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                  telemetry.doorsLocked
                    ? "bg-emerald-500/12 border-emerald-500/40 text-emerald-300"
                    : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7] hover:bg-[#1F262F]"
                }`}
              >
                {telemetry.doorsLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                <span>{telemetry.doorsLocked ? "مقفلة" : "مفتوحة"}</span>
              </button>

              <button
                type="button"
                onClick={() => onTelemetryPatch({ trunkOpen: !telemetry.trunkOpen })}
                className={`py-3 px-2 rounded-lg border text-xs font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                  telemetry.trunkOpen
                    ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                    : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7] hover:bg-[#1F262F]"
                }`}
              >
                <CarFront className="w-4 h-4" />
                <span>{telemetry.trunkOpen ? "الشنطة مفتوحة" : "فتح الشنطة"}</span>
              </button>

              <button
                type="button"
                onClick={() => onTelemetryPatch({ hazardsOn: !telemetry.hazardsOn })}
                className={`py-3 px-2 rounded-lg border text-xs font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                  telemetry.hazardsOn
                    ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                    : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7] hover:bg-[#1F262F]"
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                <span>{telemetry.hazardsOn ? "إيقاف الإشارات" : "إيجاد السيارة"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Split: Cabin Climate + Safety Pre-Checks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Climate Control */}
        <div className="lg:col-span-7 bg-[#12161B] border border-white/[0.08] rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#F3F5F7]">تكييف وتهيئة المقصورة</h3>
              <p className="text-xs text-[#98A2B0] mt-0.5">
                {telemetry.engineRunning && telemetry.acEnabled
                  ? `يعمل التكييف لضبط الحرارة نحو ${telemetry.targetCabinTempC}°م`
                  : "اضبط الدرجة المطلوبة لتبريد أو تدفئة السيارة تلقائياً عند التشغيل"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onTelemetryPatch({ acEnabled: !telemetry.acEnabled })}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                telemetry.acEnabled
                  ? "bg-emerald-500 text-[#07110D]"
                  : "bg-[#181D24] text-[#98A2B0] border border-white/[0.08]"
              }`}
            >
              {telemetry.acEnabled ? "التكييف مفعّل" : "تشغيل التكييف"}
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#98A2B0] flex items-center gap-2">
                <Snowflake className="w-4 h-4 text-emerald-400" />
                <span>درجة الحرارة المستهدفة</span>
              </span>
              <span className="font-mono tabular-nums text-xl font-semibold text-[#F3F5F7]">
                {telemetry.targetCabinTempC}°C
              </span>
            </div>
            <input
              type="range"
              min={16}
              max={28}
              step={1}
              value={telemetry.targetCabinTempC}
              onChange={(e) => onTelemetryPatch({ targetCabinTempC: Number(e.target.value) })}
              className="w-full cockpit-slider"
              aria-label="درجة حرارة المقصورة"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#647082]">
              <span>16°C (تبريد)</span>
              <span>22°C (معتدل)</span>
              <span>28°C (تدفئة)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => onTelemetryPatch({ defrostEnabled: !telemetry.defrostEnabled })}
              className={`py-3 px-4 rounded-lg border text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                telemetry.defrostEnabled
                  ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                  : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7] hover:bg-[#1F262F]"
              }`}
            >
              <span className="flex items-center gap-2">
                <Wind className="w-4 h-4" />
                <span>إزالة الضباب (الزجاج)</span>
              </span>
              <span className="text-xs">{telemetry.defrostEnabled ? "مفعّل" : "مغلق"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = telemetry.seatMode === "off" ? "cool" : telemetry.seatMode === "cool" ? "heat" : "off";
                onTelemetryPatch({ seatMode: next });
              }}
              className={`py-3 px-4 rounded-lg border text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                telemetry.seatMode !== "off"
                  ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                  : "bg-[#181D24] border-white/[0.08] text-[#F3F5F7] hover:bg-[#1F262F]"
              }`}
            >
              <span className="flex items-center gap-2">
                <Fan className="w-4 h-4" />
                <span>المقاعد</span>
              </span>
              <span className="text-xs">
                {telemetry.seatMode === "cool" ? "تبريد" : telemetry.seatMode === "heat" ? "تدفئة" : "مغلق"}
              </span>
            </button>
          </div>
        </div>

        {/* Pre-Start Safety Checklist */}
        <div className="lg:col-span-5 bg-[#12161B] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#F3F5F7] border-b border-white/[0.07] pb-4">
            فحص الأمان قبل التشغيل
          </h3>
          <ul className="divide-y divide-white/[0.07]">
            {safetyChecks.map((check) => (
              <li key={check.label} className="py-3 flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2.5 text-[#E2E7EC]">
                  {check.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>{check.label}</span>
                </span>
                <span
                  className={`font-mono text-xs tabular-nums whitespace-nowrap ${
                    check.ok ? "text-emerald-400" : "text-amber-400"
                  }`}
                >
                  {check.value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
