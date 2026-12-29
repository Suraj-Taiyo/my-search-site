const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "public, max-age=60",
};

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();

  if (!env.DB || q.length < 2 || q.length > 60) {
    return Response.json({ suggestions: [] }, { headers: responseHeaders });
  }

  try {
    const pattern = `%${q}%`;
    const seen = new Set();
    const suggestions = [];

    // 1. Matching website titles from pages
    const { results: pageRows } = await env.DB.prepare(
      "SELECT title FROM pages WHERE title LIKE ? LIMIT 5"
    )
      .bind(pattern)
      .all();

    for (const row of pageRows || []) {
      const text = String(row.title || "").trim();
      const key = text.toLowerCase();
      if (text && !seen.has(key)) {
        seen.add(key);
        suggestions.push(text);
      }
    }

    // 2. Popular cached AI searches (fills up to 6 total)
    if (suggestions.length < 6) {
      const { results: cacheRows } = await env.DB.prepare(
        "SELECT query_key FROM ai_cache WHERE query_key LIKE ? ORDER BY created_at DESC LIMIT 6"
      )
        .bind(pattern)
        .all();

      for (const row of cacheRows || []) {
        if (suggestions.length >= 6) break;
        const text = String(row.query_key || "").trim();
        const key = text.toLowerCase();
        if (text && !seen.has(key)) {
          seen.add(key);
          suggestions.push(text);
        }
      }
    }

    return Response.json({ suggestions }, { headers: responseHeaders });
  } catch (_) {
    return Response.json({ suggestions: [] }, { headers: responseHeaders });
  }
}
