// Cloudflare Worker: وسيط بين الموقع و Gemini
// المفتاح محفوظ كـ Secret باسم GEMINI_API_KEY ولا يظهر للمستخدمين

// يجرب النموذج السريع أكثر من مرة، وإذا فشل يجرب 3.8 كاحتياط
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "gemini-3.8-flash"];
const ALLOWED_ORIGINS = ["https://shrooq-cs.github.io"];
const MAX_NOTES = 5000;          // أقصى طول للملاحظات
const LIMIT_PER_HOUR = 30;       // أقصى عدد طلبات لكل IP في الساعة (تقريبي)
const hits = new Map();

// ---------- أدوات ----------
function cors(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin) },
  });
}

function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > LIMIT_PER_HOUR;
}

async function askGemini(env, prompt, generationConfig) {
  const body = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { thinkingConfig: { thinkingLevel: "low" } } };
  if (generationConfig) Object.assign(body.generationConfig, generationConfig);
  let lastError;
  for (let attempt = 0; attempt < MODELS.length; attempt++) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODELS[attempt]}:generateContent`;
      const res = await fetch(url, { signal: AbortSignal.timeout(20000),
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      return data.candidates[0].content.parts.map(p => p.text || "").join("");
    } catch (e) {
      lastError = e; console.error("Gemini error:", String(e));
      await new Promise(r => setTimeout(r, 1500));
    }
  }
  throw lastError;
}

// توحيد الحروف قبل المقارنة
function normalize(text) {
  return String(text)
    .replace(/[ً-ٟـ]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\p{L}\p{N}_\s]/gu, " ")
    .split(/\s+/).filter(Boolean).join(" ");
}

// فحص أن كل جملة لها أصل في الملاحظات وما فيها أرقام جديدة
function checkReport(sentences, notes) {
  const clean = normalize(notes);
  const numbers = new Set(clean.match(/\d+/g) || []);
  return sentences.filter(s => {
    const source = normalize(s.source || "");
    const newNumbers = (normalize(s.text).match(/\d+/g) || []).filter(n => !numbers.has(n));
    return !source || !clean.includes(source) || newNumbers.length;
  }).map(s => s.text);
}

const REPORT_SCHEMA = {
  type: "OBJECT",
  properties: {
    sentences: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { text: { type: "STRING" }, source: { type: "STRING" } },
        required: ["text", "source"],
      },
    },
  },
  required: ["sentences"],
};

async function makeReport(env, notes) {
  const prompt = `
أنت مساعد متخصص في إعداد التقارير الهندسية الرسمية لشركة مقاولات.
حوّل ملاحظات المهندس إلى تقرير يومي رسمي بالعربية الفصحى، مقسماً إلى جمل مترابطة.

التعليمات:
- صحح الأخطاء واستخدم لغة هندسية واضحة، واربط الأحداث منطقياً.
- لا تحوّلها إلى نقاط أو تعداد، وحافظ على تعداد المهندس إن وُجد.
- لا تضف أي معلومة أو تاريخ أو وقت أو اسم غير موجود، واحتفظ بكل المعلومات.
- اكتب الأرقام كما وردت.
- في source انسخ حرفياً العبارة التي استندت إليها الجملة من الملاحظات.

ملاحظات المهندس:
${notes}
`;
  const text = await askGemini(env, prompt, { responseMimeType: "application/json", responseSchema: REPORT_SCHEMA });
  const sentences = JSON.parse(text).sentences || [];
  return {
    title: "التقرير اليومي",
    points: [sentences.map(s => s.text).join(" ")],
    warnings: checkReport(sentences, notes),
  };
}

async function correctText(env, notes) {
  const prompt = `
صحح النص التالي إملائياً ونحوياً وحسّن علامات الترقيم.
حافظ على المعنى، ولا تضف أو تحذف أي معلومة، وأعد النص المصحح فقط دون شرح.

النص:
${notes}
`;
  return { corrected: (await askGemini(env, prompt)).trim() };
}

// ---------- نقطة الدخول ----------
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(origin) });

    const path = new URL(request.url).pathname;
    if (request.method !== "POST" || !["/report", "/correct"].includes(path)) {
      return json({ error: "Not found" }, 404, origin);
    }
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: "غير مسموح" }, 403, origin);
    if (!env.GEMINI_API_KEY) return json({ error: "مفتاح Gemini غير مضبوط في الخادم" }, 500, origin);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (tooMany(ip)) return json({ error: "وصلت الحد المسموح من الطلبات، حاول بعد ساعة" }, 429, origin);

    try {
      const body = await request.json().catch(() => ({}));
      const notes = String(body.notes || "").trim();
      if (!notes) return json({ error: "الملاحظات فارغة" }, 400, origin);
      if (notes.length > MAX_NOTES) return json({ error: "الملاحظات طويلة جداً" }, 400, origin);
      const data = path === "/report" ? await makeReport(env, notes) : await correctText(env, notes);
      return json(data, 200, origin);
    } catch (e) {
      return json({ error: "تعذر الاتصال بخدمة الذكاء الاصطناعي، حاول مرة ثانية" }, 502, origin);
    }
  },
};
