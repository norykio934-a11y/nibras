const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

async function synthesizeElevenLabs(text, apiKey, voiceId) {
  const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
      },
      signal: controller.signal,
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.55,
          similarity_boost: 0.75,
        },
      }),
    });

    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength < 100) return null;
    return Buffer.from(buf).toString("base64");
  } catch (err) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeGoogleTts(text, lang) {
  const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const res = await fetch(ttsUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Referer": "https://translate.google.com/",
      },
    });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength < 100) return null;
    return Buffer.from(buf).toString("base64");
  } catch (err) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: CORS, body: "" };
  }

  let q = "";
  let lang = "ar";

  if (event.httpMethod === "POST" && event.body) {
    try {
      const parsed = JSON.parse(event.body);
      q = String(parsed.q || parsed.text || "").trim();
      lang = String(parsed.lang || "ar").trim();
    } catch (e) {}
  }

  if (!q) {
    q = String(event.queryStringParameters?.q || "").trim();
    lang = String(event.queryStringParameters?.lang || "ar").trim();
  }

  q = q.slice(0, 260);
  if (!q) {
    return { statusCode: 400, headers: CORS, body: "Missing q parameter" };
  }

  try {
    const xiApiKey = (process.env.XI_API_KEY || "").trim();
    const xiVoiceId = (process.env.XI_VOICE_ID || "pNInz6obpgDQGcFmaJgB").trim();

    let base64Audio = null;
    let engine = "google";

    // 1. المحرك الأساسي: ElevenLabs في حال توفر XI_API_KEY ورصيد متاح
    if (xiApiKey) {
      base64Audio = await synthesizeElevenLabs(q, xiApiKey, xiVoiceId);
      if (base64Audio) engine = "elevenlabs";
    }

    // 2. المحرك الاحتياطي المجاني التلقائي: Google TTS
    if (!base64Audio) {
      base64Audio = await synthesizeGoogleTts(q.slice(0, 200), lang);
      engine = "google";
    }

    if (!base64Audio) {
      return { statusCode: 502, headers: CORS, body: "TTS upstream error" };
    }

    return {
      statusCode: 200,
      headers: {
        ...CORS,
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "X-TTS-Engine": engine,
      },
      body: base64Audio,
      isBase64Encoded: true,
    };
  } catch (err) {
    return { statusCode: 500, headers: CORS, body: err.message };
  }
};
