import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

const app = express();
app.use(express.json({ limit: "1mb" }));

interface TelemetryPayload {
  connectionMode?: string;
  engineRunning?: boolean;
  gear?: string;
  speedKmh?: number;
  rpm?: number;
  batteryVolts?: number;
  coolantTempC?: number;
  cabinTempC?: number;
  fuelPercent?: number;
  doorsLocked?: boolean;
  dtcCodes?: string[];
  activeMode?: string;
}

app.post("/api/ai/analyze", async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      question?: string;
      telemetry?: TelemetryPayload;
      history?: Array<{ role: "user" | "assistant"; text: string }>;
    };

    const question = typeof body.question === "string" ? body.question.trim() : "";
    if (!question) {
      res.status(400).json({ error: "يرجى إدخال سؤالك أو طلب التحليل." });
      return;
    }

    const ai = getAiClient();
    const t = body.telemetry ?? {};
    const dtcList = Array.isArray(t.dtcCodes) && t.dtcCodes.length > 0 ? t.dtcCodes.join(", ") : "لا توجد أعطال مسجلة";

    const contextSummary = [
      `حالة الاتصال: ${t.connectionMode === "bluetooth" ? "متصل بوصلة OBD-II عبر البلوتوث" : "وضع المحاكاة التفاعلي"}`,
      `حالة المحرك: ${t.engineRunning ? "يعمل" : "متوقف"}`,
      `الغيار: ${t.gear ?? "P"}`,
      `السرعة: ${t.speedKmh ?? 0} كم/س`,
      `عدد لفات المحرك (RPM): ${t.rpm ?? 0}`,
      `جهد البطارية: ${t.batteryVolts ?? 12.6} فولت`,
      `حرارة سائل التبريد: ${t.coolantTempC ?? 85}°م`,
      `حرارة المقصورة: ${t.cabinTempC ?? 24}°م`,
      `نسبة الوقود: ${t.fuelPercent ?? 70}%`,
      `الأبواب: ${t.doorsLocked ? "مغلقة ومؤمنة" : "غير مغلقة"}`,
      `الوضع النشط: ${t.activeMode ?? "الاستعداد"}`,
      `أكواد الأعطال (DTC): ${dtcList}`,
    ].join("\n");

    const systemInstruction = [
      "أنت مهندس سيارات وخبير أنظمة OBD-II ومساعد ذكي داخل تطبيق «مسار» للقيادة والركن الذاتي والتشغيل عن بُعد.",
      "أجب دائماً باللغة العربية الواضحة والعملية وبأسلوب هندسي هادئ ومختصر (بحد أقصى 4-6 نقاط أو فقرتين مركزتين).",
      "استند بدقة إلى قراءات السيارة المرفقة في الرسالة.",
      "كن صريحاً وشفافاً فيما يخص السلامة والواقع التقني: وصلة البلوتوث ELM327/OBD-II العادية تقرأ البيانات والأعطال فقط، بينما التحكم الفعلي في المقود والفرامل أو التشغيل عن بُعد على سيارة حقيقية يتطلب بوابة CAN-bus معتمدة ووحدة إيموبلايزر/تشغيل متوافقة من الشركة المصنعة أو فني متخصص.",
      "لا تستخدم رموز ماركداون مبالغ فيها أو مقدمات طويلة.",
    ].join("\n");

    const recentTurns = Array.isArray(body.history)
      ? body.history.slice(-6).map((h) => `${h.role === "user" ? "المستخدم" : "مسار"}: ${h.text}`).join("\n")
      : "";

    const prompt = [
      "القراءات الحالية من كمبيوتر السيارة:",
      contextSummary,
      recentTurns ? `\nسياق المحادثة السابقة:\n${recentTurns}` : "",
      `\nطلب المستخدم:\n${question}`,
    ]
      .filter(Boolean)
      .join("\n");

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: "لم يصل رد من نموذج الذكاء الاصطناعي، حاول مرة أخرى." });
      return;
    }

    res.json({ answer });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (message === "MISSING_API_KEY") {
      res.status(503).json({
        error: "مفتاح خدمة الذكاء الاصطناعي غير مضبوط. يرجى التأكد من إعداده في لوحة Secrets.",
      });
      return;
    }
    if (message.includes("403") || message.includes("PERMISSION_DENIED") || message.includes("API_KEY_INVALID")) {
      res.status(403).json({
        error: "تعذر التحقق من مفتاح الخدمة. يرجى مراجعته في لوحة Settings > Secrets.",
      });
      return;
    }
    if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({
        error: "تم تجاوز حد الاستخدام المؤقت. حاول مرة أخرى بعد لحظات.",
      });
      return;
    }
    console.error("AI analyze error:", message);
    res.status(500).json({ error: "حدث خطأ أثناء تحليل بيانات السيارة." });
  }
});

app.post("/api/ai/parking-plan", async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      maneuver?: "parallel" | "perpendicular" | "exit";
      spaceLengthM?: number;
      spaceWidthM?: number;
      batteryVolts?: number;
      fuelPercent?: number;
    };

    const ai = getAiClient();
    const maneuverLabel =
      body.maneuver === "perpendicular"
        ? "ركن عمودي (خلفياً)"
        : body.maneuver === "exit"
          ? "خروج آلي من الموقف"
          : "ركن موازي بجانب الرصيف";

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "أنت مخطط مناورات ركن ذاتي لمهندس سيارات. أنتج خطة ركن آمنة ومختصرة باللغة العربية تتوافق تماماً مع مخطط JSON المطلوب.",
      input: `المناورة المطلوبة: ${maneuverLabel}\nطول الموقف: ${body.spaceLengthM ?? 5.8} متر\nعرض الموقف: ${body.spaceWidthM ?? 2.6} متر\nجهد البطارية: ${body.batteryVolts ?? 12.6} فولت\nنسبة الوقود: ${body.fuelPercent ?? 72}%\nقدّم تقييم الجاهزية وخطوات المناورة الأربع الأساسية مع أقصى زاوية مقود مقترحة وسرعة آمنة.`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            readiness: { type: "string", description: "جاهز أو جاهز بحذر أو غير مناسب" },
            summary: { type: "string", description: "ملخص هندسي قصير جداً للمناورة" },
            maxSpeedKmh: { type: "number", description: "أقصى سرعة آمنة أثناء الركن بالكيلومتر في الساعة" },
            maxSteeringDeg: { type: "number", description: "أقصى زاوية للمقود بالدرجات" },
            steps: {
              type: "array",
              items: { type: "string" },
              description: "4 خطوات متسلسلة مختصرة باللغة العربية",
            },
          },
          required: ["readiness", "summary", "maxSpeedKmh", "maxSteeringDeg", "steps"],
        },
      },
    });

    const jsonStr = interaction.output_text?.trim() || "{}";
    const plan = JSON.parse(jsonStr);
    res.json({ plan });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (message === "MISSING_API_KEY") {
      res.status(503).json({ error: "مفتاح خدمة الذكاء الاصطناعي غير مضبوط." });
      return;
    }
    console.error("AI parking plan error:", message);
    res.status(500).json({ error: "تعذر إنشاء خطة الركن الذكي حالياً." });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === "production") {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Masar server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
