export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim();

  if (!query) {
    return Response.json({ answer: "" });
  }

  if (query.length > 200) {
    return Response.json(
      { error: "Question too long (max 200 characters)." },
      { status: 400 }
    );
  }

  if (!env.GEMINI_API_KEY) {
    return Response.json(
      { error: "AI key is not configured yet." },
      { status: 500 }
    );
  }

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `You are QuickFind AI Overview, a concise search-engine answer box. Answer the user's query directly, clearly, and accurately in 2 to 4 short sentences using plain text only (no markdown symbols like ** or #).\n\nQuery: ${query}`
              }
            ]
          }
        ],
        generationConfig: {
          maxOutputTokens: 600,
          temperature: 0.3
        }
      })
    });

    const data = await res.json();

    if (res.status === 429) {
      return Response.json(
        { error: "AI limit reached briefly. Please try again in a minute." },
        { status: 429 }
      );
    }

    const answer =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";

    if (!res.ok || !answer) {
      return Response.json(
        {
          error: "Could not generate an AI answer right now.",
          status: res.status,
          detail: data?.error?.message || "Empty response from Gemini"
        },
        { status: 502 }
      );
    }

    return Response.json(
      { query, answer },
      {
        headers: {
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (err) {
    return Response.json(
      { error: "AI request failed." },
      { status: 500 }
    );
  }
}
