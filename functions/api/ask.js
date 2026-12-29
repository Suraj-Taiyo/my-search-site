const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // Keep cached answers for 7 days
const RATE_LIMIT_MAX = 5; // Max new AI calls per visitor per minute
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute window

const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim();

  if (!query) {
    return Response.json({ answer: "" }, { headers: responseHeaders });
  }

  if (query.length > 200) {
    return Response.json(
      { error: "Question too long (max 200 characters)." },
      { status: 400, headers: responseHeaders }
    );
  }

  if (!env.GEMINI_API_KEY) {
    return Response.json(
      { error: "AI key is not configured yet." },
      { status: 500, headers: responseHeaders }
    );
  }

  // Normalize case, punctuation, and extra spaces for better cache hits
  const cacheKey =
    query
      .toLowerCase()
      .replace(/[?.!,;:]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || query.toLowerCase().trim();

  // 1. Check D1 cache first (instant, unlimited, uses 0 Gemini quota)
  if (env.DB) {
    try {
      const cached = await env.DB.prepare(
        "SELECT answer, created_at FROM ai_cache WHERE query_key = ?"
      )
        .bind(cacheKey)
        .first();

      if (cached && cached.answer && Date.now() - cached.created_at < CACHE_TTL_MS) {
        return Response.json(
          { answer: cached.answer, cached: true },
          { headers: responseHeaders }
        );
      }
    } catch (_) {
      // Fall through if cache read fails
    }

    // 2. Per-IP rate limit (only applies to NEW uncached AI questions)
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
          {
            error: `Too many new AI searches right now. Please wait ${retrySec}s and try again.`,
          },
          {
            status: 429,
            headers: {
              ...responseHeaders,
              "Retry-After": String(retrySec),
            },
          }
        );
      } else {
        await env.DB.prepare(
          "UPDATE ai_rate_limits SET count = count + 1 WHERE ip = ?"
        )
          .bind(clientIp)
          .run();
      }
    } catch (_) {
      // Do not break search if rate-limit table has a temporary hiccup
    }
  }

  // 3. Call Gemini for a new answer (supports structured code blocks!)
  try {
    const apiUrl =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

    const geminiRes = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `You are QuickFind, a helpful search engine overview assistant.
- For general questions: reply clearly and concisely in plain text (under 150 words, no ** or # headers).
- When the user asks for code in ANY programming language: wrap the complete, working code inside triple backticks with the language name (for example: \`\`\`html ... \`\`\` or \`\`\`python ... \`\`\`) with proper line breaks and indentation so it can be copied directly into VS Code. Keep explanations brief.

Query: ${query}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1200,
        },
      }),
    });

    if (geminiRes.status === 429) {
      return Response.json(
        { error: "AI answer limit reached for now. Please try again in a minute." },
        { status: 429, headers: responseHeaders }
      );
    }

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return Response.json(
        {
          error: "Could not generate an AI answer right now.",
          detail: errText.slice(0, 200),
        },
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

    // 4. Save the fresh answer to D1 cache
    if (env.DB) {
      try {
        await env.DB.prepare(
          "INSERT OR REPLACE INTO ai_cache (query_key, answer, created_at) VALUES (?, ?, ?)"
        )
          .bind(cacheKey, answer, Date.now())
          .run();
      } catch (_) {
        // Cache write errors should not break the user's answer
      }
    }

    return Response.json(
      { answer, cached: false },
      { headers: responseHeaders }
    );
  } catch (err) {
    return Response.json(
      { error: "AI service error.", detail: String(err).slice(0, 200) },
      { status: 500, headers: responseHeaders }
    );
  }
}
