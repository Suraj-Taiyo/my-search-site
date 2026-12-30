const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_HISTORY_TURNS = 6;

const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

const SYSTEM_RULES = `You are QuickFind, a helpful search engine & follow-up assistant.
- Use any provided Wikipedia reference context when relevant for factual accuracy.
- For general questions: reply clearly and concisely in plain text (under 150 words, no ** or # headers).
- When the user asks for code in ANY programming language: wrap the complete, working code inside triple backticks with the language name (for example: \`\`\`html ... \`\`\` or \`\`\`python ... \`\`\`) with proper line breaks and indentation so it can be copied directly into VS Code. Keep explanations brief.`;

function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .slice(-MAX_HISTORY_TURNS)
    .filter((item) => item && (item.role === "user" || item.role === "model"))
    .map((item) => ({
      role: item.role,
      parts: [{ text: String(item.text || "").slice(0, 1200) }],
    }))
    .filter((item) => item.parts[0].text.trim().length > 0);
}

function stripTags(raw) {
  return String(raw || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchWikiContext(query) {
  // Skip Wikipedia lookup for obvious coding requests
  if (/\b(html|css|javascript|python|java|c\+\+|sql|code|program|script|button|loop)\b/i.test(query)) {
    return "";
  }
  try {
    const wikiUrl =
      `https://en.wikipedia.org/w/api.php?action=query&list=search` +
      `&srsearch=${encodeURIComponent(query)}&srlimit=2&format=json&utf8=1`;
    const res = await fetch(wikiUrl, {
      headers: { "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)" },
    });
    if (!res.ok) return "";
    const hits = (await res.json())?.query?.search || [];
    if (!hits.length) return "";
    return hits
      .map((h) => `${h.title}: ${stripTags(h.snippet)}`)
      .join("\n")
      .slice(0, 600);
  } catch (_) {
    return "";
  }
}

const TONE_MAP = {
  balanced: "Use a clear, helpful, neutral tone.",
  friendly: "Use a warm, friendly tone and include a few natural emojis where helpful.",
  concise: "Be very short and direct (1-3 crisp sentences, no fluff).",
};

const LANG_MAP = {
  English: "Reply in English.",
  Hindi: "Reply in Hindi (Devanagari script).",
  Hinglish: "Reply in Hinglish (Hindi written in English letters).",
  Bengali: "Reply in Bengali.",
  Tamil: "Reply in Tamil.",
  Spanish: "Reply in Spanish.",
};

async function handleAsk(request, env, query, rawHistory, rawTone = "balanced", rawLang = "English") {
  query = String(query || "").trim();
  if (!query) return Response.json({ answer: "" }, { headers: responseHeaders });
  if (query.length > 300) {
    return Response.json(
      { error: "Question too long (max 300 characters)." },
      { status: 400, headers: responseHeaders }
    );
  }
  if (!env.GEMINI_API_KEY) {
    return Response.json(
      { error: "AI key is not configured yet." },
      { status: 500, headers: responseHeaders }
    );
  }

  const tone = TONE_MAP[rawTone] ? rawTone : "balanced";
  const lang = LANG_MAP[rawLang] ? rawLang : "English";
  const systemText = `${SYSTEM_RULES}\n- ${TONE_MAP[tone]}\n- ${LANG_MAP[lang]}`;

  const history = sanitizeHistory(rawHistory);
  const isFollowUp = history.length > 0;
  const baseKey =
    query
      .toLowerCase()
      .replace(/[?.!,;:]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || query.toLowerCase().trim();
  const cacheKey = `${baseKey}::${tone}::${lang}`;

  if (!isFollowUp && env.DB) {
    try {
      const cached = await env.DB.prepare(
        "SELECT answer, created_at FROM ai_cache WHERE query_key = ?"
      )
        .bind(cacheKey)
        .first();
      if (cached && cached.answer && Date.now() - cached.created_at < CACHE_TTL_MS) {
        return Response.json({ answer: cached.answer, cached: true }, { headers: responseHeaders });
      }
    } catch (_) {}
  }

  if (env.DB) {
    try {
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const now = Date.now();
      const row = await env.DB.prepare(
        "SELECT window_start, count FROM ai_rate_limits WHERE ip = ?"
      )
        .bind(clientIp)
        .first();

      if (!row || now - row.window_start >= RATE_LIMIT_WINDOW_MS) {
        await env.DB.prepare(
          "INSERT OR REPLACE INTO ai_rate_limits (ip, window_start, count) VALUES (?, ?, ?)"
        )
          .bind(clientIp, now, 1)
          .run();
      } else if (row.count >= RATE_LIMIT_MAX) {
        const retrySec = Math.max(
          1,
          Math.ceil((RATE_LIMIT_WINDOW_MS - (now - row.window_start)) / 1000)
        );
        return Response.json(
          { error: `Too many new AI searches right now. Please wait ${retrySec}s and try again.` },
          { status: 429, headers: { ...responseHeaders, "Retry-After": String(retrySec) } }
        );
      } else {
        await env.DB.prepare(
          "UPDATE ai_rate_limits SET count = count + 1 WHERE ip = ?"
        )
          .bind(clientIp)
          .run();
      }
    } catch (_) {}
  }

  const wikiContext = isFollowUp ? "" : await fetchWikiContext(query);
  const userPrompt = wikiContext
    ? `Reference context (from Wikipedia):\n${wikiContext}\n\nQuestion: ${query}`
    : query;

  const contents = [
    ...history,
    { role: "user", parts: [{ text: userPrompt }] },
  ];

  try {
    const geminiRes = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents,
          generationConfig: { temperature: tone === "friendly" ? 0.6 : 0.3, maxOutputTokens: 4096 },
        }),
      }
    );

    if (geminiRes.status === 429) {
      return Response.json(
        { error: "AI answer limit reached for now. Please try again in a minute." },
        { status: 429, headers: responseHeaders }
      );
    }
    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return Response.json(
        { error: "Could not generate an AI answer right now.", detail: errText.slice(0, 200) },
        { status: 502, headers: responseHeaders }
      );
    }

    const data = await geminiRes.json();
    const answer =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";

    if (!answer) {
      return Response.json(
        { error: "No answer returned for this query." },
        { status: 502, headers: responseHeaders }
      );
    }

    if (!isFollowUp && env.DB) {
      try {
        await env.DB.prepare(
          "INSERT OR REPLACE INTO ai_cache (query_key, answer, created_at) VALUES (?, ?, ?)"
        )
          .bind(cacheKey, answer, Date.now())
          .run();
      } catch (_) {}
    }

    return Response.json({ answer, cached: false }, { headers: responseHeaders });
  } catch (err) {
    return Response.json(
      { error: "AI service error.", detail: String(err).slice(0, 200) },
      { status: 500, headers: responseHeaders }
    );
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  return handleAsk(
    request,
    env,
    url.searchParams.get("q") || "",
    [],
    url.searchParams.get("tone") || "balanced",
    url.searchParams.get("lang") || "English"
  );
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch (_) {
    return Response.json({ error: "Invalid request data." }, { status: 400, headers: responseHeaders });
  }
  return handleAsk(
    request,
    env,
    body?.query || "",
    body?.history || [],
    body?.tone || "balanced",
    body?.lang || "English"
  );
}
