function getGroqConfig() {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  return {
    key,
    baseUrl: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
  };
}

function getOpenRouterConfig() {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  return {
    key,
    baseUrl: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
    model: process.env.OPENROUTER_MODEL || "google/gemini-2.0-flash-001",
    siteUrl: process.env.OPENROUTER_SITE_URL || "",
    appName: process.env.OPENROUTER_APP_NAME || "ShushthoAI"
  };
}

function getGeminiEndpoint() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Missing GEMINI_API_KEY");
  return `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
    key
  )}`;
}

async function geminiGenerateText({ system, user, temperature = 0.4 }) {
  const endpoint = getGeminiEndpoint();

  const body = {
    contents: [
      ...(system
        ? [
            {
              role: "user",
              parts: [{ text: `SYSTEM:\n${system}` }]
            }
          ]
        : []),
      { role: "user", parts: [{ text: user }] }
    ],
    generationConfig: { temperature, maxOutputTokens: 900 }
  };

  const resp = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    const msg = `Gemini API error (${resp.status}): ${text || resp.statusText}`;
    const err = new Error(msg);
    err.statusCode = 502;
    throw err;
  }

  const data = await resp.json();
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const out = parts.map((p) => p.text).filter(Boolean).join("\n").trim();
  return out || "Sorry, I couldn't generate a response.";
}

async function groqGenerateText({ system, user, temperature = 0.4 }) {
  const cfg = getGroqConfig();
  if (!cfg) throw new Error("Missing GROQ_API_KEY");

  const url = `${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const body = {
    model: cfg.model,
    temperature,
    max_tokens: 900,
    messages: [
      ...(system ? [{ role: "system", content: system }] : []),
      { role: "user", content: user }
    ]
  };

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.key}`
    },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    const msg = `Groq API error (${resp.status}): ${text || resp.statusText}`;
    const err = new Error(msg);
    err.statusCode = 502;
    throw err;
  }

  const data = await resp.json();
  const out = data?.choices?.[0]?.message?.content;
  return String(out || "").trim() || "Sorry, I couldn't generate a response.";
}

async function openRouterGenerateText({ system, user, temperature = 0.4 }) {
  const cfg = getOpenRouterConfig();
  if (!cfg) throw new Error("Missing OPENROUTER_API_KEY");

  const url = `${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const body = {
    model: cfg.model,
    temperature,
    max_tokens: 900,
    messages: [
      ...(system ? [{ role: "system", content: system }] : []),
      { role: "user", content: user }
    ]
  };

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.key}`
  };
  if (cfg.siteUrl) headers["HTTP-Referer"] = cfg.siteUrl;
  if (cfg.appName) headers["X-Title"] = cfg.appName;

  const resp = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    const msg = `OpenRouter API error (${resp.status}): ${text || resp.statusText}`;
    const err = new Error(msg);
    err.statusCode = 502;
    throw err;
  }
  const data = await resp.json();
  const out = data?.choices?.[0]?.message?.content;
  return String(out || "").trim() || "Sorry, I couldn't generate a response.";
}

async function aiGenerateText({ system, user, temperature = 0.4 }) {
  // Preference order: Groq → OpenRouter → Gemini
  if (process.env.GROQ_API_KEY) {
    return groqGenerateText({ system, user, temperature });
  }
  if (process.env.OPENROUTER_API_KEY) {
    return openRouterGenerateText({ system, user, temperature });
  }
  if (process.env.GEMINI_API_KEY) {
    return geminiGenerateText({ system, user, temperature });
  }
  const err = new Error("AI is not configured. Set GROQ_API_KEY, OPENROUTER_API_KEY, or GEMINI_API_KEY.");
  err.statusCode = 500;
  throw err;
}

module.exports = { aiGenerateText };

