export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.GEMINI_API_KEY) {
    return json({ error: "Missing GEMINI_API_KEY secret." }, 500);
  }

  // Per-IP rate limit (5 uncached AI calls/min, shares ai_rate_limits table)
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For") ||
    "unknown";

  if (env.DB) {
    try {
      const now = Date.now();
      const windowMs = 60 * 1000;
      const row = await env.DB.prepare(
        "SELECT window_start, count FROM ai_rate_limits WHERE ip = ?"
      )
        .bind(ip)
        .first();

      if (row && now - row.window_start < windowMs) {
        if (row.count >= 5) {
          return json({ error: "Rate limit reached. Please wait a minute and try again." }, 429);
        }
        await env.DB.prepare(
          "UPDATE ai_rate_limits SET count = count + 1 WHERE ip = ?"
        )
          .bind(ip)
          .run();
      } else {
        await env.DB.prepare(
          "INSERT INTO ai_rate_limits (ip, window_start, count) VALUES (?, ?, 1) ON CONFLICT(ip) DO UPDATE SET window_start = excluded.window_start, count = 1"
        )
          .bind(ip, now)
          .run();
      }
    } catch {
      // Allow request if rate-limit table check hiccups
    }
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }

  const prompt = (body?.prompt || "Explain what you see clearly and concisely.").trim().slice(0, 1000);
  const mimeType = (body?.mimeType || "").trim();
  const base64Data = (body?.data || "").trim();
  const textContent = (body?.textContent || "").trim().slice(0, 12000);

  const parts = [{ text: prompt }];

  if (base64Data && /^image\/(jpeg|png|webp|gif)$/.test(mimeType)) {
    if (base64Data.length > 4_500_000) {
      return json({ error: "Image is too large. Please pick an image under 3 MB." }, 400);
    }
    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: base64Data,
      },
    });
  } else if (textContent) {
    parts.push({ text: `\n\nAttached file content:\n${textContent}` });
  } else {
    return json({ error: "Please attach an image or a readable text file." }, 400);
  }

  const geminiUrl =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

  try {
    const res = await fetch(geminiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1200,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      const msg = data?.error?.message || "Gemini could not process that file right now.";
      return json({ error: msg }, res.status);
    }

    const answer =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "No answer returned.";

    return json({ answer });
  } catch {
    return json({ error: "Network error contacting Gemini AI." }, 502);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}
