import { useState } from "react";
import {
  Bluetooth,
  BluetoothOff,
  Cpu,
  Info,
  Send,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import {
  DTC_CATALOG,
  OBD_PID_PRESETS,
  type ObdLogEntry,
  type VehicleTelemetry,
} from "../types/vehicle";
import { isWebBluetoothSupported } from "../lib/obdBluetooth";

const ADAPTER_IMAGE = "/src/assets/images/obd_bluetooth_adapter_1798462072343.jpg";

interface BluetoothObdPanelProps {
  telemetry: VehicleTelemetry;
  logs: ObdLogEntry[];
  btBusy: boolean;
  btError: string | null;
  onConnectBluetooth: () => void;
  onDisconnectBluetooth: () => void;
  onSendCommand: (cmd: string) => void;
  onClearLogs: () => void;
  onToggleSimulatedFault: (code: string) => void;
  onClearAllFaults: () => void;
}

export function BluetoothObdPanel({
  telemetry,
  logs,
  btBusy,
  btError,
  onConnectBluetooth,
  onDisconnectBluetooth,
  onSendCommand,
  onClearLogs,
  onToggleSimulatedFault,
  onClearAllFaults,
}: BluetoothObdPanelProps) {
  const [customCmd, setCustomCmd] = useState("010C");
  const [imgFailed, setImgFailed] = useState(false);
  const btSupported = isWebBluetoothSupported();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customCmd.trim().toUpperCase();
    if (!trimmed) return;
    onSendCommand(trimmed);
  };

  return (
    <section className="space-y-8">
      {/* Header */}
      <div className="space-y-1.5 border-b border-white/[0.08] pb-6">
        <p className="text-xs font-medium text-emerald-400">الاتصال بالسيارة · بروتوكول ELM327 / BLE</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F7]">
          وصلة البلوتوث وكمبيوتر السيارة (OBD-II)
        </h1>
        <p className="text-sm text-[#98A2B0] max-w-2xl">
          اربط وصلة OBD-II بلوتوث لقراءة بيانات المحرك والأعطال الحية مباشرة عبر Web Bluetooth، أو اختبر كافة الوظائف عبر وضع المحاكاة.
        </p>
      </div>

      {/* Adapter Card + Real Reality Notice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-[#12161B] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-[4/3] bg-[#0F1318] relative overflow-hidden">
            {!imgFailed ? (
              <img
                src={ADAPTER_IMAGE}
                alt="وصلة بلوتوث OBD-II لتشخيص كمبيوتر السيارات"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#141920]">
                <Cpu className="w-16 h-16 text-white/20" />
              </div>
            )}
          </div>
          <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#98A2B0]">
                <span>{telemetry.connectionMode === "bluetooth" ? "اتصال بلوتوث فعلي" : "وضع المحاكاة التفاعلي"}</span>
                <span className="font-mono text-emerald-400">{telemetry.protocol}</span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#F3F5F7]">{telemetry.adapterName}</h2>
              <p className="text-xs text-[#98A2B0]">
                {btSupported
                  ? "متصفحك يدعم Web Bluetooth للوصلات الحديثة (BLE مثل Vgate iCar Pro و Veepeak)."
                  : "المتصفح الحالي لا يدعم Web Bluetooth مباشرة — يمكنك المتابعة بوضع المحاكاة الكامل أو الفتح في Chrome."}
              </p>
            </div>

            {btError && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                {btError}
              </p>
            )}

            <div className="flex items-center gap-3">
              {telemetry.connectionMode === "bluetooth" ? (
                <button
                  type="button"
                  onClick={onDisconnectBluetooth}
                  className="w-full py-2.5 px-4 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <BluetoothOff className="w-4 h-4" />
                  <span>قطع اتصال البلوتوث</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={btBusy}
                  onClick={onConnectBluetooth}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07110D] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Bluetooth className="w-4 h-4" />
                  <span>{btBusy ? "جاري البحث عن الوصلة..." : "بحث وربط وصلة OBD-II"}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Console + PID Presets */}
        <div className="lg:col-span-7 bg-[#12161B] border border-white/[0.08] rounded-xl p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#F3F5F7]">سجل أوامر OBD-II المباشر</h3>
              <p className="text-xs text-[#98A2B0] mt-0.5">
                أرسل أوامر AT أو أكواد PID قياسية واستعرض الإطارات الخام وترجمتها
              </p>
            </div>
            <button
              type="button"
              onClick={onClearLogs}
              className="text-xs text-[#98A2B0] hover:text-[#F3F5F7] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>مسح السجل</span>
            </button>
          </div>

          {/* Preset PID buttons */}
          <div className="flex flex-wrap gap-2">
            {OBD_PID_PRESETS.map((preset) => (
              <button
                key={preset.cmd}
                type="button"
                onClick={() => onSendCommand(preset.cmd)}
                className="px-3 py-1.5 rounded-md bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-xs text-[#E2E7EC] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="font-mono text-emerald-400 ml-1.5">{preset.cmd}</span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>

          {/* Terminal Log Window */}
          <div
            dir="ltr"
            className="flex-1 min-h-[210px] max-h-[280px] overflow-y-auto bg-[#0A0D11] border border-white/[0.07] rounded-lg p-4 font-mono text-xs space-y-2"
          >
            {logs.length === 0 ? (
              <p className="text-[#647082] text-right" dir="rtl">
                اضغط على أي أمر PID بالأعلى لإرساله وقراءة الاستجابة من كمبيوتر السيارة.
              </p>
            ) : (
              logs.map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 leading-relaxed">
                  <span className="text-[#647082] shrink-0 tabular-nums">{entry.timestamp}</span>
                  <span
                    className={`shrink-0 font-semibold w-7 ${
                      entry.direction === "TX"
                        ? "text-sky-400"
                        : entry.direction === "RX"
                          ? "text-emerald-400"
                          : "text-amber-400"
                    }`}
                  >
                    {entry.direction}
                  </span>
                  <span className="text-[#F3F5F7] break-all">{entry.command}</span>
                  <span className="text-[#98A2B0] ml-auto text-right" dir="rtl">
                    {entry.detail}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Custom Command Input */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={customCmd}
              onChange={(e) => setCustomCmd(e.target.value)}
              dir="ltr"
              placeholder="ATZ / 010C / 010D / ATRV"
              className="flex-1 bg-[#181D24] border border-white/[0.08] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#F3F5F7] placeholder:text-[#647082] focus:outline-none focus:border-emerald-500/60"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07110D] text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>إرسال</span>
            </button>
          </form>
        </div>
      </div>

      {/* DTC Faults Simulation & Diagnostics */}
      <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#F3F5F7]">فحص ومحاكاة أكواد الأعطال (DTC)</h3>
            <p className="text-xs text-[#98A2B0] mt-0.5">
              فعّل أو امسح أعطالاً تجريبية لاختبار تأثيرها على شروط التشغيل عن بُعد وتحليل مساعد الذكاء الاصطناعي
            </p>
          </div>
          {telemetry.dtcCodes.length > 0 && (
            <button
              type="button"
              onClick={onClearAllFaults}
              className="px-3.5 py-2 rounded-lg bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.08] text-xs font-medium text-[#F3F5F7] cursor-pointer whitespace-nowrap"
            >
              مسح كافة الأعطال ({telemetry.dtcCodes.length})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DTC_CATALOG.map((fault) => {
            const active = telemetry.dtcCodes.includes(fault.code);
            return (
              <div
                key={fault.code}
                className={`p-4 rounded-lg border transition-colors flex flex-col justify-between gap-3 ${
                  active
                    ? fault.severity === "critical"
                      ? "bg-red-500/10 border-red-500/40"
                      : "bg-amber-500/10 border-amber-500/40"
                    : "bg-[#161B22] border-white/[0.06]"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-sm text-[#F3F5F7] flex items-center gap-2">
                      {active && <TriangleAlert className="w-4 h-4 text-amber-400" />}
                      {fault.code}
                    </span>
                    <span className="text-xs text-[#98A2B0]">{fault.subsystem}</span>
                  </div>
                  <p className="text-sm font-medium text-[#E2E7EC]">{fault.titleAr}</p>
                  <p className="text-xs text-[#98A2B0] leading-relaxed">{fault.adviceAr}</p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onToggleSimulatedFault(fault.code)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-white/10 text-[#F3F5F7] hover:bg-white/20"
                        : "bg-[#1E242D] text-[#98A2B0] hover:text-[#F3F5F7]"
                    }`}
                  >
                    {active ? "إلغاء الكود" : "محاكاة العطل"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Honest Engineering & Safety Note */}
      <div className="bg-[#12161B] border border-white/[0.08] rounded-xl p-6 flex items-start gap-4">
        <Info className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="space-y-1.5 text-sm text-[#C7D0DB] leading-relaxed">
          <h4 className="font-semibold text-[#F3F5F7]">ملاحظة تقنية هامة حول الواقع الفعلي</h4>
          <p>
            وصلة البلوتوث القياسية <span className="font-mono text-xs text-[#F3F5F7]">OBD-II / ELM327</span> مصممة لقراءة بيانات المحرك والحساسات وأكواد الأعطال فقط ولا تستطيع وحدها تحريك عجلة القيادة أو الفرامل أو تجاوز نظام الحماية (Immobilizer) للتشغيل عن بُعد في السيارات الحقيقية. لتحقيق ركن ذاتي أو تشغيل عن بُعد فعلي على مركبة حقيقية يلزم وحدة تحكم CAN-bus معتمدة أو نظام تشغيل عن بُعد مخصص من فني متخصص.
          </p>
        </div>
      </div>
    </section>
  );
}
