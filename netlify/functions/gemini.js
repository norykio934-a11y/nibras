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

// ترتيب متوازن بين الذكاء والسرعة وتقليل الضغط (لكل نموذج حصة يومية مستقلة)
const SMART_MODELS = [
  { name: "gemini-3.8-flash", supportsThinking: true },
  { name: "gemini-3.5-flash", supportsThinking: true },
  { name: "gemini-3.5-flash-lite", supportsThinking: true },
  { name: "gemini-2.5-flash", supportsThinking: true },
  { name: "gemini-2.5-flash-lite", supportsThinking: true },
];

const OVERALL_BUDGET_MS = 9500;

// ذاكرة مؤقتة قصيرة داخل النسخة الساخنة لتخطي الأعطال اللحظية بسرعة
let rrKeyOffset = 0;
const overloadedModelMap = new Map(); // model -> expiresAt (20 ثانية فقط لضغط 503)
const quotaCooldownMap = new Map();   // `${keyIdx}:${model}` -> expiresAt
const missingModelMap = new Map();    // model -> expiresAt (10 دقائق لأخطاء 404)
const badKeyMap = new Map();          // keyIdx -> expiresAt (دقيقتان فقط لمفتاح غير صالح)
const discoveredCache = new Map();    // keyIdx -> { expiresAt, models: [] }

function collectApiKeys() {
  const rawList = [];
  if (process.env.GEMINI_API_KEYS) {
    const parts = String(process.env.GEMINI_API_KEYS).split(/[\s,;]+/);
    for (const p of parts) {
      const clean = p.trim();
      if (clean) rawList.push(clean);
    }
  }
  if (process.env.GEMINI_API_KEY) {
    const clean = String(process.env.GEMINI_API_KEY).trim();
    if (clean) rawList.push(clean);
  }
  for (let i = 1; i <= 10; i++) {
    const v = process.env[`GEMINI_API_KEY_${i}`];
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
          !/2\.0|1\.5|1\.0|tts|image|audio|embedding|live|robotics|computer|research|veo|imagen/i.test(
            m.name
          )
      )
      .map((m) => m.name.replace(/^models\//, "").trim());

    const unique = Array.from(new Set(candidates));
    unique.sort((a, b) => {
      const rank = (name) => {
        if (/flash/i.test(name) && !/lite/i.test(name)) return 0;
        if (/flash/i.test(name) && /lite/i.test(name)) return 1;
        return 2;
      };
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return b.localeCompare(a, undefined, { numeric: true });
    });

    discoveredCache.set(keyIdx, {
      expiresAt: Date.now() + 20 * 60 * 1000,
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
  thinkingMode = "budget0",
}) {
  const cleanModel = String(modelCfg.name || "").replace(/^models\//, "").trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const isJsonMode = Boolean(isWhiteboard || isStudyGen);

  const generationConfig = {
    temperature: isJsonMode ? 0.35 : hasImage ? 0.35 : 0.6,
    maxOutputTokens: isStudyGen ? 2800 : isWhiteboard ? 1600 : hasImage ? 2000 : 1800,
  };

  if (isJsonMode) {
    generationConfig.responseMimeType = "application/json";
  }

  if (modelCfg.supportsThinking) {
    if (thinkingMode === "budget0") {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    } else if (thinkingMode === "minimal") {
      generationConfig.thinkingConfig = { thinkingLevel: "minimal" };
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
        return { ok: true, reply, model: cleanModel };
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

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: CORS, body: "" };
  }

  const apiKeys = collectApiKeys();

  // فحص حالة آمن عبر GET للتأكد من جاهزية الدالة وعدد المفاتيح من المتصفح
  if (event.httpMethod === "GET") {
    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify({
        ok: true,
        version: "v19",
        keysCount: apiKeys.length,
        models: SMART_MODELS.map((m) => m.name),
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

  if (!apiKeys.length) {
    return {
      statusCode: 500,
      headers: CORS,
      body: JSON.stringify({
        error:
          "مفتاح GEMINI_API_KEY (أو GEMINI_API_KEYS) غير مضبوط في متغيرات البيئة داخل لوحة Netlify.",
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
          "اقرأ الصورة المرفقة أو النص بدقة متناهية واستخرج منها أهم المفاهيم والقوانين والأسئلة الامتحانية.",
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
      for (const h of history.slice(-10)) {
        if (h && h.text) {
          contents.push({
            role: h.role === "model" ? "model" : "user",
            parts: [{ text: String(h.text).slice(0, 1800) }],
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
    userParts.push({ text: cleanMsg.slice(0, 4000) });
    contents.push({ role: "user", parts: userParts });

    // تدوير نقطة البداية بين المفاتيح لتوزيع الحصة اليومية بالتساوي
    const startOffset = rrKeyOffset % apiKeys.length;
    rrKeyOffset = (rrKeyOffset + 1) % apiKeys.length;
    const orderedKeyIndices = [];
    for (let i = 0; i < apiKeys.length; i++) {
      orderedKeyIndices.push((startOffset + i) % apiKeys.length);
    }

    const triedPairs = new Set();
    const errorLog = [];
    const skippedLog = [];
    let sawQuotaError = false;
    let sawOverloadError = false;
    const startTime = Date.now();

    const tryPair = async (keyIdx, modelCfg, bypassCooldown = false) => {
      const remainingMs = OVERALL_BUDGET_MS - (Date.now() - startTime);
      if (remainingMs < 1300) return { stopBudget: true };

      const pairKey = `${keyIdx}:${modelCfg.name}`;
      if (!bypassCooldown) {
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
      }

      triedPairs.add(pairKey);
      const apiKey = apiKeys[keyIdx];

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
        timeoutMs: Math.min(remainingMs, 8600),
        thinkingMode: initialThinkingMode,
      });

      // في حال رفض النموذج thinkingBudget: 0 بخطأ 400، جرّب thinkingLevel: "minimal" ثم بدونه
      if (
        !attempt.ok &&
        attempt.status === 400 &&
        modelCfg.supportsThinking &&
        !/api.?key/i.test(String(attempt.error || ""))
      ) {
        let retryRem = OVERALL_BUDGET_MS - (Date.now() - startTime);
        if (retryRem >= 1800) {
          attempt = await callGeminiModel({
            modelCfg,
            apiKey,
            systemInstruction,
            contents,
            hasImage,
            isWhiteboard,
            isStudyGen,
            timeoutMs: Math.min(retryRem, 8200),
            thinkingMode: "minimal",
          });
        }
        if (
          !attempt.ok &&
          attempt.status === 400 &&
          !/api.?key/i.test(String(attempt.error || ""))
        ) {
          retryRem = OVERALL_BUDGET_MS - (Date.now() - startTime);
          if (retryRem >= 1800) {
            attempt = await callGeminiModel({
              modelCfg,
              apiKey,
              systemInstruction,
              contents,
              hasImage,
              isWhiteboard,
              isStudyGen,
              timeoutMs: Math.min(retryRem, 8000),
              thinkingMode: "none",
            });
          }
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
        missingModelMap.set(modelCfg.name, Date.now() + 10 * 60 * 1000);
      } else if (
        attempt.status === 503 ||
        attempt.status === 500 ||
        /high demand|overloaded|temporarily unavailable|unavailable/i.test(errText)
      ) {
        sawOverloadError = true;
        overloadedModelMap.set(modelCfg.name, Date.now() + 20 * 1000);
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

    // المرحلة 1: تجربة القائمة الذكية (نموذج تلو الآخر عبر المفاتيح)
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
        const res = await tryPair(keyIdx, modelCfg, false);
        if (!res) continue;
        if (res.stopBudget) break;
        if (res.ok) {
          return {
            statusCode: 200,
            headers: CORS,
            body: JSON.stringify({
              reply: res.reply,
              model: res.model,
              keySlot: keyIdx + 1,
              mode: isStudyGen ? "study-gen" : (isWhiteboard ? "whiteboard" : "smart-fast"),
            }),
          };
        }
        if (res.timedOut) break;
        // إذا كان النموذج مفقوداً أو تحت ضغط 503 انتقل فوراً للنموذج التالي بدون تكرار بقية المفاتيح
        if (
          isCoolingDown(missingModelMap, modelCfg.name) ||
          isCoolingDown(overloadedModelMap, modelCfg.name)
        ) {
          break;
        }
      }
      if (OVERALL_BUDGET_MS - (Date.now() - startTime) < 1300) break;
    }

    // المرحلة 2: اكتشاف تلقائي لأحدث النماذج المتاحة إذا تعثرت القائمة الثابتة
    for (const keyIdx of orderedKeyIndices) {
      if (isCoolingDown(badKeyMap, keyIdx)) continue;
      const rem = OVERALL_BUDGET_MS - (Date.now() - startTime);
      if (rem < 2200) break;

      const discoveredList = await discoverAvailableModels(
        apiKeys[keyIdx],
        keyIdx,
        Math.min(1800, rem - 1400)
      );

      let extraTried = 0;
      for (const modelName of discoveredList) {
        if (extraTried >= 3) break;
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
        const res = await tryPair(
          keyIdx,
          { name: modelName, supportsThinking: true },
          false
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
              keySlot: keyIdx + 1,
              mode: isStudyGen ? "study-gen" : (isWhiteboard ? "whiteboard" : "smart-fast"),
            }),
          };
        }
        if (res.timedOut) break;
      }
    }

    // ضمان عدم عودة خطأ صامت: لو تخطت الذاكرة المؤقتة كل النماذج، امسح ضغط 503 وأجبر محاولة حية مباشرة
    if (triedPairs.size === 0) {
      overloadedModelMap.clear();
      for (let mIdx = 0; mIdx < Math.min(2, SMART_MODELS.length); mIdx++) {
        const res = await tryPair(orderedKeyIndices[0], SMART_MODELS[mIdx], true);
        if (res && res.ok) {
          return {
            statusCode: 200,
            headers: CORS,
            body: JSON.stringify({
              reply: res.reply,
              model: res.model,
              keySlot: orderedKeyIndices[0] + 1,
              mode: isStudyGen ? "study-gen" : (isWhiteboard ? "whiteboard" : "smart-fast"),
            }),
          };
        }
        if (res && (res.stopBudget || res.timedOut)) break;
      }
    }

    if (
      sawOverloadError &&
      !sawQuotaError &&
      errorLog.length > 0 &&
      errorLog.every((e) => /503|500|high demand|overloaded|unavailable/i.test(e))
    ) {
      return {
        statusCode: 503,
        headers: CORS,
        body: JSON.stringify({
          error:
            "خوادم المعلم الذكي تشهد ضغطاً لحظياً الآن، يرجى إعادة المحاولة بعد بضع ثوانٍ.",
          keysChecked: apiKeys.length,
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
            "تم استنفاد الحصة اليومية المجانية لجميع النماذج والمفاتيح المضافة حالياً. أضف مفتاحاً إضافياً في متغير GEMINI_API_KEYS داخل Netlify (مفصولة بفاصلة) أو انتظر تجدد الحصة.",
          keysChecked: apiKeys.length,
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
