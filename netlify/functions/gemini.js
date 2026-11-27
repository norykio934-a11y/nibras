const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

// الأولوية لنماذج Gemini الأحدث
const SMART_MODELS = [
  { name: "gemini-3.8-flash", supportsThinking: true },
  { name: "gemini-3.8-flash-lite", supportsThinking: true },
  { name: "gemini-3.5-flash", supportsThinking: true },
  { name: "gemini-3.5-flash-lite", supportsThinking: true },
];

// نماذج Groq الاحتياطية فائقة السرعة (ترد في ~1-2 ثانية)
const GROQ_TEXT_MODELS = [
  "llama-3.3-70b-versatile",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.1-8b-instant",
];

const GROQ_VISION_MODELS = [
  "meta-llama/llama-4-scout-17b-16e-instruct",
];

// ميزانية إجمالية آمنة أقل من حد Netlify المجاني (10 ثوانٍ)
const OVERALL_BUDGET_MS = 9300;

let rrKeyOffset = 0;
let rrGroqOffset = 0;
const overloadedModelMap = new Map(); // model -> expiresAt (15 ثانية لضغط 503)
const quotaCooldownMap = new Map();   // `${keyIdx}:${model}` -> expiresAt
const missingModelMap = new Map();    // model -> expiresAt (30 دقيقة لأخطاء 404)
const badKeyMap = new Map();          // keyIdx -> expiresAt (دقيقتان لمفتاح غير صالح)
const badGroqKeyMap = new Map();      // groqKeyIdx -> expiresAt
const groqQuotaMap = new Map();       // `${groqKeyIdx}:${model}` -> expiresAt
const discoveredCache = new Map();    // keyIdx -> { expiresAt, models: [] }

function collectEnvKeys(pluralName, singleName, numberedPrefix) {
  const rawList = [];
  if (process.env[pluralName]) {
    const parts = String(process.env[pluralName]).split(/[\s,;]+/);
    for (const p of parts) {
      const clean = p.trim();
      if (clean) rawList.push(clean);
    }
  }
  if (process.env[singleName]) {
    const clean = String(process.env[singleName]).trim();
    if (clean) rawList.push(clean);
  }
  for (let i = 1; i <= 10; i++) {
    const v = process.env[`${numberedPrefix}_${i}`];
    if (v && String(v).trim()) {
      rawList.push(String(v).trim());
    }
  }
  return Array.from(new Set(rawList));
}

function isCoolingDown(map, key) {
  const exp = map.get(key);
  if (!exp) return false;
  if (Date.now() >= exp) {
    map.delete(key);
    return false;
  }
  return true;
}

async function discoverAvailableModels(apiKey, keyIdx, timeoutMs) {
  const cached = discoveredCache.get(keyIdx);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.models;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { method: "GET", signal: controller.signal }
    );
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const models = Array.isArray(data.models) ? data.models : [];
    const candidates = models
      .filter(
        (m) =>
          m &&
          typeof m.name === "string" &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent") &&
          /gemini/i.test(m.name) &&
          /(flash|pro)/i.test(m.name) &&
          !/2\.5|2\.0|1\.5|1\.0|tts|image|audio|embedding|live|robotics|computer|research|veo|imagen/i.test(
            m.name
          )
      )
      .map((m) => m.name.replace(/^models\//, "").trim());

    const unique = Array.from(new Set(candidates));
    unique.sort((a, b) => {
      const rank = (name) => {
        if (/flash/i.test(name) && /lite/i.test(name)) return 0;
        if (/flash/i.test(name) && !/lite/i.test(name)) return 1;
        return 2;
      };
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return b.localeCompare(a, undefined, { numeric: true });
    });

    discoveredCache.set(keyIdx, {
      expiresAt: Date.now() + 30 * 60 * 1000,
      models: unique,
    });
    return unique;
  } catch (e) {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiModel({
  modelCfg,
  apiKey,
  systemInstruction,
  contents,
  hasImage,
  isWhiteboard,
  isStudyGen = false,
  timeoutMs,
  thinkingMode = "minimal",
}) {
  const cleanModel = String(modelCfg.name || "").replace(/^models\//, "").trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const isJsonMode = Boolean(isWhiteboard || isStudyGen);

  const generationConfig = {
    temperature: isJsonMode ? 0.3 : hasImage ? 0.35 : 0.6,
    maxOutputTokens: isStudyGen ? 1700 : isWhiteboard ? 1200 : hasImage ? 1400 : 1300,
  };

  if (isJsonMode) {
    generationConfig.responseMimeType = "application/json";
  }

  if (modelCfg.supportsThinking) {
    if (thinkingMode === "minimal") {
      generationConfig.thinkingConfig = { thinkingLevel: "minimal" };
    } else if (thinkingMode === "budget0") {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const reply =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim() || "";
      if (reply) {
        return { ok: true, reply, model: cleanModel, provider: "gemini" };
      }
      const finishReason = data?.candidates?.[0]?.finishReason || "";
      return {
        ok: false,
        status: 200,
        error: finishReason
          ? `أعاد النموذج رداً فارغاً (${finishReason}).`
          : "أعاد النموذج رداً فارغاً.",
      };
    }

    const errMsg = data?.error?.message || `HTTP ${res.status}`;
    return { ok: false, status: res.status, error: errMsg };
  } catch (err) {
    if (err && err.name === "AbortError") {
      return {
        ok: false,
        status: 504,
        timedOut: true,
        error:
          "تأخر رد المعلم الذكي هذه المرة. حاول تقسيم السؤال الكبير لجزأين أو أعد الإرسال.",
      };
    }
    const detail = err?.cause?.message || err?.message || "خطأ شبكة أثناء الاتصال.";
    return {
      ok: false,
      status: 502,
      error: detail,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqModel({
  modelName,
  apiKey,
  systemInstruction,
  history,
  cleanMsg,
  hasImage,
  imgMime,
  imgData,
  isWhiteboard,
  isStudyGen = false,
  timeoutMs,
  useJsonFormat = true,
}) {
  const endpoint = "https://api.groq.com/openai/v1/chat/completions";
  const isJsonMode = Boolean(isWhiteboard || isStudyGen);

  const messages = [{ role: "system", content: systemInstruction }];

  if (!isJsonMode && Array.isArray(history)) {
    for (const h of history.slice(-8)) {
      if (h && h.text) {
        messages.push({
          role: h.role === "model" || h.role === "assistant" ? "assistant" : "user",
          content: String(h.text).slice(0, 1400),
        });
      }
    }
  }

  if (hasImage) {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: cleanMsg.slice(0, 3500) },
        {
          type: "image_url",
          image_url: {
            url: `data:${imgMime};base64,${imgData}`,
          },
        },
      ],
    });
  } else {
    messages.push({ role: "user", content: cleanMsg.slice(0, 3500) });
  }

  const payload = {
    model: modelName,
    messages,
    temperature: isJsonMode ? 0.3 : hasImage ? 0.35 : 0.6,
    max_tokens: isStudyGen ? 1800 : isWhiteboard ? 1300 : hasImage ? 1400 : 1300,
  };

  if (isJsonMode && useJsonFormat) {
    payload.response_format = { type: "json_object" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const reply = String(data?.choices?.[0]?.message?.content || "").trim();
      if (reply) {
        return { ok: true, reply, model: `groq/${modelName}`, provider: "groq" };
      }
      return {
        ok: false,
        status: 200,
        error: "أعاد نموذج Groq رداً فارغاً.",
      };
    }

    const errMsg = data?.error?.message || `HTTP ${res.status}`;
    return { ok: false, status: res.status, error: errMsg };
  } catch (err) {
    if (err && err.name === "AbortError") {
      return {
        ok: false,
        status: 504,
        timedOut: true,
        error: "تأخر رد الخادم الاحتياطي.",
      };
    }
    const detail = err?.cause?.message || err?.message || "خطأ شبكة أثناء الاتصال بـ Groq.";
    return {
      ok: false,
      status: 502,
      error: detail,
    };
  } finally {
    clearTimeout(timer);
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: CORS, body: "" };
  }

  const apiKeys = collectEnvKeys("GEMINI_API_KEYS", "GEMINI_API_KEY", "GEMINI_API_KEY");
  const groqKeys = collectEnvKeys("GROQ_API_KEYS", "GROQ_API_KEY", "GROQ_API_KEY");

  if (event.httpMethod === "GET") {
    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify({
        ok: true,
        version: "v21-gemini-groq",
        keysCount: apiKeys.length,
        groqKeysCount: groqKeys.length,
        models: SMART_MODELS.map((m) => m.name),
        groqModels: GROQ_TEXT_MODELS,
      }),
    };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: CORS,
      body: JSON.stringify({ error: "Method Not Allowed" }),
    };
  }

  if (!apiKeys.length && !groqKeys.length) {
    return {
      statusCode: 500,
      headers: CORS,
      body: JSON.stringify({
        error:
          "لم يتم ضبط أي مفتاح API (GEMINI_API_KEY أو GROQ_API_KEY) في متغيرات البيئة داخل Netlify.",
      }),
    };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const {
      message = "",
      history = [],
      studentName = "",
      studentGrade = "",
      mode = "",
      image = null,
      imageBase64 = "",
      imageMimeType = "image/jpeg",
    } = body;

    let imgData = "";
    let imgMime = "image/jpeg";
    if (image && typeof image === "object" && image.data) {
      imgData = String(image.data).trim();
      imgMime = String(image.mimeType || "image/jpeg").trim().toLowerCase();
    } else if (imageBase64) {
      imgData = String(imageBase64).trim();
      imgMime = String(imageMimeType || "image/jpeg").trim().toLowerCase();
    }

    if (imgData.startsWith("data:")) {
      const m = imgData.match(/^data:([^;]+);base64,(.+)$/i);
      if (m) {
        imgMime = m[1].toLowerCase();
        imgData = m[2];
      }
    }
    if (imgMime === "image/jpg") imgMime = "image/jpeg";

    const hasImage = Boolean(imgData);
    if (hasImage) {
      if (!ALLOWED_IMAGE_MIMES.has(imgMime)) {
        return {
          statusCode: 400,
          headers: CORS,
          body: JSON.stringify({
            error:
              "صيغة الصورة غير مدعومة. يرجى اختيار صورة بصيغة JPG أو PNG أو WebP.",
          }),
        };
      }
      if (imgData.length > 4.6 * 1024 * 1024) {
        return {
          statusCode: 413,
          headers: CORS,
          body: JSON.stringify({
            error:
              "حجم الصورة كبير جداً. يرجى اختيار صورة أصغر أو إعادة المحاولة.",
          }),
        };
      }
    }

    let cleanMsg = String(message || "").trim();
    if (!cleanMsg && !hasImage) {
      return {
        statusCode: 400,
        headers: CORS,
        body: JSON.stringify({ error: "الرسالة فارغة." }),
      };
    }
    if (!cleanMsg && hasImage) {
      cleanMsg =
        "اقرأ المسألة في الصورة بدقة واشرح حلها خطوة بخطوة بوضوح مع ذكر القانون والناتج النهائي.";
    }

    const isWhiteboard =
      cleanMsg.includes('"lessonTitle"') && cleanMsg.includes('"steps"');
    const isStudyGen =
      String(mode || "").toLowerCase() === "study_gen" ||
      (cleanMsg.includes('"flashcards"') && cleanMsg.includes('"quiz"'));
    const isJsonStructured = isWhiteboard || isStudyGen;

    const systemInstruction = isStudyGen
      ? [
          "أنت خبير تصميم اختبارات وبطاقات مراجعة تعليمية في منصة نبراس المعرفة.",
          studentName ? `اسم المستخدم: ${studentName}.` : "",
          studentGrade ? `الصف الدراسي: ${studentGrade}.` : "",
          "اقرأ الصورة المرفقة أو النص بدقة واستخرج أهم المفاهيم والقوانين والأسئلة الامتحانية بإيجاز ووضوح.",
          "أرجع كائن JSON صالح ومكتمل فقط بدون أي نص خارج JSON وبدون علامات markdown، بالهيكل التالي بدقة:",
          '{"title":"عنوان الدرس","subject":"اسم المادة","summary":"ملخص مركز من سطرين","quiz":[{"q":"نص السؤال","options":["خيار 1","خيار 2","خيار 3","خيار 4"],"correctIndex":0,"explanation":"سبب صحة الإجابة باختصار"}],"flashcards":[{"front":"السؤال أو المصطلح","back":"الإجابة المختصرة الدقيقة"}]}',
          "تأكد أن correctIndex رقم صحيح من 0 إلى 3 ويطابق الإجابة الصحيحة فعلاً، وأن جميع الخيارات واضحة ومنطقية باللغة العربية السليمة.",
        ]
          .filter(Boolean)
          .join("\n")
      : isWhiteboard
      ? [
          "أنت أستاذ سوداني متميز وخبير بالمناهج الدراسية في منصة نبراس المعرفة.",
          studentName ? `اسم الطالب: ${studentName}.` : "",
          studentGrade ? `الصف الدراسي: ${studentGrade}.` : "",
          "اجعل الشرح مركزاً وواضحاً في 4 خطوات متكاملة دون حشو طويل لضمان سرعة العرض.",
          "التزم بإرجاع كائن JSON صالح ومكتمل فقط وفق الهيكل المطلوب دون أي نص خارجه.",
          "للرسم التوضيحي: اختر حقل diagram من القوالب الدقيقة المدمجة كلما طابق الموضوع، وممنوع رسم دوائر أو أشكال عشوائية كبديل عن الخرائط أو الرسومات العلمية.",
        ]
          .filter(Boolean)
          .join("\n")
      : [
          "أنت المعلم الذكي لمنصة نبراس المعرفة التعليمية، أستاذ متمكن وودود وذكي.",
          studentName ? `اسم الطالب: ${studentName}.` : "",
          studentGrade ? `الصف الدراسي: ${studentGrade}.` : "",
          "افهم قصد الطالب بدقة حتى لو كتب سؤاله بالدارجي السوداني أو باختصار أو بأخطاء إملائية، واربط إجابتك بسياق المحادثة السابقة.",
          "اشرح الفكرة بوضوح وعمق مناسب لصف الطالب بأسلوب منظم ومشجع، مع مثال تطبيقي واضح عند الحاجة، دون اختصار مخل يضيع الفهم ولا إطالة مملة بلا فائدة.",
          "في المسائل العلمية والرياضيات والصور: اقرأ المعطيات بدقة، اذكر القانون أو القاعدة وسبب اختيارها، نفّذ خطوات الحل بالتسلسل، ثم اكتب الناتج النهائي وملاحظة مفيدة للامتحان.",
        ]
          .filter(Boolean)
          .join("\n");

    const contents = [];
    if (!isJsonStructured && Array.isArray(history)) {
      for (const h of history.slice(-8)) {
        if (h && h.text) {
          contents.push({
            role: h.role === "model" ? "model" : "user",
            parts: [{ text: String(h.text).slice(0, 1400) }],
          });
        }
      }
    }

    const userParts = [];
    if (hasImage) {
      userParts.push({
        inlineData: {
          mimeType: imgMime,
          data: imgData,
        },
      });
    }
    userParts.push({ text: cleanMsg.slice(0, 3500) });
    contents.push({ role: "user", parts: userParts });

    const orderedKeyIndices = [];
    if (apiKeys.length) {
      const startOffset = rrKeyOffset % apiKeys.length;
      rrKeyOffset = (rrKeyOffset + 1) % apiKeys.length;
      for (let i = 0; i < apiKeys.length; i++) {
        orderedKeyIndices.push((startOffset + i) % apiKeys.length);
      }
    }

    const orderedGroqIndices = [];
    if (groqKeys.length) {
      const gOffset = rrGroqOffset % groqKeys.length;
      rrGroqOffset = (rrGroqOffset + 1) % groqKeys.length;
      for (let i = 0; i < groqKeys.length; i++) {
        orderedGroqIndices.push((gOffset + i) % groqKeys.length);
      }
    }

    const triedPairs = new Set();
    const errorLog = [];
    const skippedLog = [];
    let sawQuotaError = false;
    let sawOverloadError = false;
    const startTime = Date.now();

    const tryGroqFallback = async () => {
      if (!groqKeys.length) return null;
      const modelsToTry = hasImage ? GROQ_VISION_MODELS : GROQ_TEXT_MODELS;

      for (const modelName of modelsToTry) {
        if (isCoolingDown(missingModelMap, `groq:${modelName}`)) continue;
        for (const gIdx of orderedGroqIndices) {
          const rem = OVERALL_BUDGET_MS - (Date.now() - startTime);
          if (rem < 1300) return { stopBudget: true };
          if (isCoolingDown(badGroqKeyMap, gIdx)) continue;
          const gPairKey = `G${gIdx}:${modelName}`;
          if (isCoolingDown(groqQuotaMap, gPairKey)) continue;

          let res = await callGroqModel({
            modelName,
            apiKey: groqKeys[gIdx],
            systemInstruction,
            history,
            cleanMsg,
            hasImage,
            imgMime,
            imgData,
            isWhiteboard,
            isStudyGen,
            timeoutMs: Math.min(rem, 4500),
            useJsonFormat: true,
          });

          // في حال رفض النموذج response_format: json_object بخطأ 400، أعد المحاولة بدونه
          if (!res.ok && res.status === 400 && isJsonStructured) {
            const retryRem = OVERALL_BUDGET_MS - (Date.now() - startTime);
            if (retryRem >= 1500) {
              res = await callGroqModel({
                modelName,
                apiKey: groqKeys[gIdx],
                systemInstruction,
                history,
                cleanMsg,
                hasImage,
                imgMime,
                imgData,
                isWhiteboard,
                isStudyGen,
                timeoutMs: Math.min(retryRem, 4000),
                useJsonFormat: false,
              });
            }
          }

          if (res.ok) {
            return {
              statusCode: 200,
              headers: CORS,
              body: JSON.stringify({
                reply: res.reply,
                model: res.model,
                provider: "groq",
                keySlot: gIdx + 1,
                mode: isStudyGen ? "study-gen" : (isWhiteboard ? "whiteboard" : "smart-fast"),
              }),
            };
          }

          const errText = String(res.error || "");
          if (res.status === 401 || res.status === 403 || /invalid.?api.?key/i.test(errText)) {
            badGroqKeyMap.set(gIdx, Date.now() + 2 * 60 * 1000);
          } else if (res.status === 404 || /decommissioned|not found|does not exist/i.test(errText)) {
            missingModelMap.set(`groq:${modelName}`, Date.now() + 30 * 60 * 1000);
            errorLog.push(`[G${gIdx + 1}/${modelName}] ${res.status} - ${errText}`);
            break;
          } else if (res.status === 429 || /rate.?limit|quota/i.test(errText)) {
            sawQuotaError = true;
            groqQuotaMap.set(gPairKey, Date.now() + 45 * 1000);
          }
          errorLog.push(`[G${gIdx + 1}/${modelName}] ${res.status || 502} - ${errText}`);
        }
      }
      return null;
    };

    const tryGeminiPair = async (keyIdx, modelCfg, maxAttemptMs) => {
      const remainingMs = OVERALL_BUDGET_MS - (Date.now() - startTime);
      if (remainingMs < 1400) return { stopBudget: true };

      const pairKey = `${keyIdx}:${modelCfg.name}`;
      if (triedPairs.has(pairKey)) return null;
      if (isCoolingDown(badKeyMap, keyIdx)) {
        skippedLog.push(`K${keyIdx + 1}:bad-key`);
        return null;
      }
      if (isCoolingDown(missingModelMap, modelCfg.name)) {
        skippedLog.push(`${modelCfg.name}:missing`);
        return null;
      }
      if (isCoolingDown(overloadedModelMap, modelCfg.name)) {
        sawOverloadError = true;
        skippedLog.push(`${modelCfg.name}:overloaded`);
        return null;
      }
      if (isCoolingDown(quotaCooldownMap, pairKey)) {
        sawQuotaError = true;
        skippedLog.push(`K${keyIdx + 1}/${modelCfg.name}:quota`);
        return null;
      }

      triedPairs.add(pairKey);
      const apiKey = apiKeys[keyIdx];
      const attemptTimeout = Math.min(remainingMs, maxAttemptMs);

      const initialThinkingMode = /^gemini-3/i.test(modelCfg.name)
        ? "minimal"
        : "budget0";

      let attempt = await callGeminiModel({
        modelCfg,
        apiKey,
        systemInstruction,
        contents,
        hasImage,
        isWhiteboard,
        isStudyGen,
        timeoutMs: attemptTimeout,
        thinkingMode: initialThinkingMode,
      });

      if (
        !attempt.ok &&
        attempt.status === 400 &&
        modelCfg.supportsThinking &&
        !/api.?key/i.test(String(attempt.error || ""))
      ) {
        const retryRem = OVERALL_BUDGET_MS - (Date.now() - startTime);
        if (retryRem >= 1800) {
          attempt = await callGeminiModel({
            modelCfg,
            apiKey,
            systemInstruction,
            contents,
            hasImage,
            isWhiteboard,
            isStudyGen,
            timeoutMs: Math.min(retryRem, 4500),
            thinkingMode: "none",
          });
        }
      }

      if (attempt.ok) return attempt;

      const errText = String(attempt.error || "");
      if (
        attempt.status === 401 ||
        attempt.status === 403 ||
        /api.?key.?not.?valid|api.?key.?expired|permission.?denied/i.test(errText)
      ) {
        badKeyMap.set(keyIdx, Date.now() + 2 * 60 * 1000);
      } else if (
        attempt.status === 404 ||
        /no longer available|not found|deprecated|is not supported for generateContent/i.test(
          errText
        )
      ) {
        missingModelMap.set(modelCfg.name, Date.now() + 30 * 60 * 1000);
      } else if (
        attempt.status === 503 ||
        attempt.status === 500 ||
        /high demand|overloaded|temporarily unavailable|unavailable/i.test(errText)
      ) {
        sawOverloadError = true;
        overloadedModelMap.set(modelCfg.name, Date.now() + 15 * 1000);
      } else if (
        attempt.status === 429 ||
        /quota|rate.?limit|resource.?exhausted/i.test(errText)
      ) {
        sawQuotaError = true;
        const isDaily = /per day|daily|free.?tier/i.test(errText);
        quotaCooldownMap.set(
          pairKey,
          Date.now() + (isDaily ? 10 * 60 * 1000 : 35 * 1000)
        );
      }

      errorLog.push(`[K${keyIdx + 1}/${modelCfg.name}] ${attempt.status || 502} - ${errText}`);
      return attempt;
    };

    // إذا كان مفتاح Groq متاحاً، نمنح Gemini مهلة ذكية (4.8 - 5.4 ثانية) ليبقى وقت كافٍ لـ Groq الفائق السرعة
    const hasGroq = groqKeys.length > 0;
    const geminiAttemptCap = hasGroq
      ? (hasImage || isStudyGen ? 5400 : 4800)
      : (hasImage || isStudyGen ? 8800 : 7500);

    // المرحلة 1: تجربة Gemini أولاً (إلا إذا كان في فترة تهدئة 503 ومعنا Groq جاهز)
    if (apiKeys.length) {
      for (const modelCfg of SMART_MODELS) {
        if (
          isCoolingDown(missingModelMap, modelCfg.name) ||
          isCoolingDown(overloadedModelMap, modelCfg.name)
        ) {
          if (isCoolingDown(overloadedModelMap, modelCfg.name)) {
            sawOverloadError = true;
            skippedLog.push(`${modelCfg.name}:overloaded`);
          } else {
            skippedLog.push(`${modelCfg.name}:missing`);
          }
          continue;
        }
        for (const keyIdx of orderedKeyIndices) {
          const res = await tryGeminiPair(keyIdx, modelCfg, geminiAttemptCap);
          if (!res) continue;
          if (res.stopBudget) break;
          if (res.ok) {
            return {
              statusCode: 200,
              headers: CORS,
              body: JSON.stringify({
                reply: res.reply,
                model: res.model,
                provider: "gemini",
                keySlot: keyIdx + 1,
                mode: isStudyGen ? "study-gen" : (isWhiteboard ? "whiteboard" : "smart-fast"),
              }),
            };
          }
          if (
            res.timedOut ||
            isCoolingDown(missingModelMap, modelCfg.name) ||
            isCoolingDown(overloadedModelMap, modelCfg.name)
          ) {
            break;
          }
        }
        // إذا تأخر Gemini أو ضرب 503 ومعنا Groq، حوّل فوراً إلى Groq بدون انتظار
        if (hasGroq && (OVERALL_BUDGET_MS - (Date.now() - startTime) < 4200 || sawOverloadError)) {
          break;
        }
        if (OVERALL_BUDGET_MS - (Date.now() - startTime) < 1400) break;
      }
    }

    // المرحلة 2: التحويل الفوري لـ Groq الاحتياطي فائق السرعة
    if (hasGroq) {
      const groqResponse = await tryGroqFallback();
      if (groqResponse && groqResponse.statusCode === 200) {
        return groqResponse;
      }
    }

    // المرحلة 3: اكتشاف تلقائي لأي نموذج Gemini متاح إذا لم ينجح ما سبق وبقي وقت
    for (const keyIdx of orderedKeyIndices) {
      if (isCoolingDown(badKeyMap, keyIdx)) continue;
      const rem = OVERALL_BUDGET_MS - (Date.now() - startTime);
      if (rem < 2200) break;

      const discoveredList = await discoverAvailableModels(
        apiKeys[keyIdx],
        keyIdx,
        Math.min(1300, rem - 1500)
      );

      let extraTried = 0;
      for (const modelName of discoveredList) {
        if (extraTried >= 2) break;
        const pairKey = `${keyIdx}:${modelName}`;
        if (
          triedPairs.has(pairKey) ||
          isCoolingDown(missingModelMap, modelName) ||
          isCoolingDown(overloadedModelMap, modelName) ||
          isCoolingDown(quotaCooldownMap, pairKey)
        ) {
          continue;
        }
        extraTried++;
        const res = await tryGeminiPair(
          keyIdx,
          { name: modelName, supportsThinking: true },
          Math.min(4200, OVERALL_BUDGET_MS - (Date.now() - startTime))
        );
        if (!res) continue;
        if (res.stopBudget) break;
        if (res.ok) {
          return {
            statusCode: 200,
            headers: CORS,
            body: JSON.stringify({
              reply: res.reply,
              model: res.model,
              provider: "gemini",
              keySlot: keyIdx + 1,
              mode: isStudyGen ? "study-gen" : (isWhiteboard ? "whiteboard" : "smart-fast"),
            }),
          };
        }
        if (res.timedOut) break;
      }
    }

    if (
      sawOverloadError &&
      !sawQuotaError &&
      errorLog.length > 0 &&
      errorLog.some((e) => /503|500|high demand|overloaded|unavailable/i.test(e))
    ) {
      return {
        statusCode: 503,
        headers: CORS,
        body: JSON.stringify({
          error:
            "خوادم المعلم الذكي تشهد ضغطاً لحظياً الآن، يرجى إعادة المحاولة بعد بضع ثوانٍ.",
          keysChecked: apiKeys.length,
          groqKeysChecked: groqKeys.length,
          details: errorLog.slice(0, 4),
        }),
      };
    }

    if (
      sawQuotaError &&
      errorLog.length > 0 &&
      errorLog.every((e) => /quota|rate|429|exhausted|not found/i.test(e))
    ) {
      return {
        statusCode: 429,
        headers: CORS,
        body: JSON.stringify({
          error:
            "تم استنفاد الحصة اليومية المجانية لجميع النماذج والمفاتيح المضافة حالياً.",
          keysChecked: apiKeys.length,
          groqKeysChecked: groqKeys.length,
          details: errorLog.slice(0, 4),
        }),
      };
    }

    return {
      statusCode: 502,
      headers: CORS,
      body: JSON.stringify({
        error:
          errorLog[0] ||
          (skippedLog.length
            ? `تعذر تشغيل النماذج مؤقتاً (${skippedLog.slice(0, 3).join(", ")}). أعد المحاولة بعد ثوانٍ.`
            : "تعذر الاتصال بنموذج الذكاء الاصطناعي."),
        keysChecked: apiKeys.length,
        groqKeysChecked: groqKeys.length,
        details: errorLog.slice(0, 4),
      }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: CORS,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
