import { useState } from "react";
import { Bot, Loader2, Send, Trash2 } from "lucide-react";
import type { VehicleTelemetry } from "../types/vehicle";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface AiCopilotPanelProps {
  telemetry: VehicleTelemetry;
}

const QUICK_PROMPTS = [
  "هل السيارة جاهزة الآن للتشغيل عن بُعد؟",
  "فسّر أكواد الأعطال الحالية وأعطني أولوية الفحص",
  "ما هي شروط ربط وصلة ELM327 بالبلوتوث؟",
  "ماذا يلزم لتحويل القيادة والركن الذاتي إلى سيارة حقيقية؟",
];

export function AiCopilotPanel({ telemetry }: AiCopilotPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "أهلاً بك في مساعد مسار الذكي. أستطيع تحليل قراءات كمبيوتر السيارة الحالية، التحقق من جاهزية التشغيل عن بُعد، وتفسير أكواد الأعطال أو خطوات ربط وصلة البلوتوث OBD-II.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          telemetry: {
            connectionMode: telemetry.connectionMode,
            engineRunning: telemetry.engineRunning,
            gear: telemetry.gear,
            speedKmh: telemetry.speedKmh,
            rpm: telemetry.rpm,
            batteryVolts: telemetry.batteryVolts,
            coolantTempC: telemetry.coolantTempC,
            cabinTempC: telemetry.cabinTempC,
            fuelPercent: telemetry.fuelPercent,
            doorsLocked: telemetry.doorsLocked,
            dtcCodes: telemetry.dtcCodes,
            activeMode: telemetry.activeModeLabel,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.answer) {
        setError(data.error || "تعذر الحصول على تحليل من الذكاء الاصطناعي حالياً.");
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: data.answer,
          },
        ]);
      }
    } catch {
      setError("حدث خطأ في الاتصال بالخادم. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-emerald-400">تشخيص وتحليل فوري</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F3F5F7]">
            مساعد الذكاء الاصطناعي
          </h1>
          <p className="text-sm text-[#98A2B0] max-w-2xl">
            يقرأ تلقائياً حالة البطارية، الوقود، الحرارة، الأقفال، وأكواد الأعطال ليمنحك توصيات هندسية دقيقة بالعربية.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMessages([
              {
                id: "welcome-reset",
                role: "assistant",
                text: "تم بدء محادثة جديدة. اسألني عن حالة سيارتك الحالية أو أعطال OBD-II.",
              },
            ]);
            setError(null);
          }}
          className="px-3.5 py-2 rounded-lg bg-[#12161B] hover:bg-[#181D24] border border-white/[0.08] text-xs font-medium text-[#98A2B0] hover:text-[#F3F5F7] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>محادثة جديدة</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chat Stream */}
        <div className="lg:col-span-8 bg-[#12161B] border border-white/[0.08] rounded-xl flex flex-col min-h-[460px]">
          <div className="flex-1 p-6 space-y-5 overflow-y-auto max-h-[520px]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === "user" ? "justify-start" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === "user"
                      ? "bg-emerald-500/15 border border-emerald-500/40 text-[#F3F5F7] mr-auto"
                      : "bg-[#181D24] border border-white/[0.07] text-[#E2E7EC]"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 mb-1.5">
                      <Bot className="w-3.5 h-3.5" />
                      <span>مسار AI</span>
                    </div>
                  )}
                  <p>{msg.text}</p>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-sm text-[#98A2B0] px-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                <span>جاري تحليل قراءات السيارة...</span>
              </div>
            )}

            {error && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-2.5">
                {error}
              </p>
            )}
          </div>

          {/* Quick prompts */}
          <div className="px-6 pt-3 flex flex-wrap gap-2 border-t border-white/[0.07]">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => sendQuestion(q)}
                className="px-3 py-1.5 rounded-md bg-[#181D24] hover:bg-[#1F262F] border border-white/[0.07] text-xs text-[#C7D0DB] transition-colors cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-4 sm:px-6 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اسأل عن حالة البطارية، الأعطال، أو الركن الذاتي..."
              className="flex-1 bg-[#181D24] border border-white/[0.08] rounded-lg px-4 py-2.5 text-sm text-[#F3F5F7] placeholder:text-[#647082] focus:outline-none focus:border-emerald-500/60"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07110D] text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>إرسال</span>
            </button>
          </form>
        </div>

        {/* Live Telemetry Snapshot passed to AI */}
        <div className="lg:col-span-4 bg-[#12161B] border border-white/[0.08] rounded-xl p-6 space-y-4 h-fit">
          <h3 className="font-display text-lg font-bold text-[#F3F5F7] border-b border-white/[0.07] pb-4">
            البيانات المرسلة للمساعد
          </h3>
          <dl className="divide-y divide-white/[0.07] text-sm">
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#98A2B0]">المصدر</dt>
              <dd className="text-[#F3F5F7]">
                {telemetry.connectionMode === "bluetooth" ? "بلوتوث OBD-II" : "محاكاة تفاعلية"}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#98A2B0]">المحرك</dt>
              <dd className="text-[#F3F5F7]">{telemetry.engineRunning ? "يعمل" : "متوقف"}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#98A2B0]">الغيار / السرعة</dt>
              <dd className="font-mono tabular-nums text-[#F3F5F7]">
                {telemetry.gear} · {telemetry.speedKmh} كم/س
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#98A2B0]">البطارية</dt>
              <dd className="font-mono tabular-nums text-emerald-400">
                {telemetry.batteryVolts.toFixed(1)} V
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#98A2B0]">الوقود</dt>
              <dd className="font-mono tabular-nums text-[#F3F5F7]">
                {Math.round(telemetry.fuelPercent)}%
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#98A2B0]">حرارة التبريد</dt>
              <dd className="font-mono tabular-nums text-[#F3F5F7]">
                {Math.round(telemetry.coolantTempC)}°C
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#98A2B0]">أكواد الأعطال</dt>
              <dd className="font-mono text-xs text-amber-400">
                {telemetry.dtcCodes.length > 0 ? telemetry.dtcCodes.join(", ") : "لا يوجد"}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
