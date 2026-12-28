const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

function cleanWikiSnippet(raw) {
  return String(raw || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function buildFtsQuery(raw) {
  const words = String(raw || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);

  if (!words.length) return "";
  return words.map((w) => `"${w}"*`).join(" ");
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim();

  if (!query) {
    return Response.json({ results: [] }, { headers: responseHeaders });
  }

  if (query.length > 100) {
    return Response.json(
      { error: "Search query too long (max 100 characters)." },
      { status: 400, headers: responseHeaders }
    );
  }

  let results = [];

  if (env.DB) {
    // 1. Try FTS5 full-text search with BM25 relevance ranking
    const ftsQuery = buildFtsQuery(query);
    if (ftsQuery) {
      try {
        const { results: ftsRows } = await env.DB.prepare(
          `SELECT p.id, p.title, p.url, p.snippet
           FROM pages_fts
           JOIN pages p ON p.id = pages_fts.rowid
           WHERE pages_fts MATCH ?
           ORDER BY bm25(pages_fts, 10.0, 2.0, 6.0, 1.0)
           LIMIT 20`
        )
          .bind(ftsQuery)
          .all();

        results = ftsRows || [];
      } catch (_) {
        results = [];
      }
    }

    // 2. Fallback to simple LIKE search if FTS5 returned nothing
    if (results.length === 0) {
      try {
        const pattern = `%${query}%`;
        const { results: likeRows } = await env.DB.prepare(
          `SELECT id, title, url, snippet
           FROM pages
           WHERE title LIKE ? OR snippet LIKE ? OR keywords LIKE ? OR url LIKE ?
           LIMIT 20`
        )
          .bind(pattern, pattern, pattern, pattern)
          .all();

        results = likeRows || [];
      } catch (_) {
        results = [];
      }
    }
  }

  // 3. If fewer than 5 local matches, fetch up to 5 live Wikipedia articles
  if (results.length < 5) {
    try {
      const wikiUrl =
        `https://en.wikipedia.org/w/api.php?action=query&list=search` +
        `&srsearch=${encodeURIComponent(query)}&srlimit=5&format=json&utf8=1`;

      const wikiRes = await fetch(wikiUrl, {
        headers: {
          "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)",
        },
      });

      if (wikiRes.ok) {
        const wikiData = await wikiRes.json();
        const existingUrls = new Set(results.map((r) => r.url));
        const wikiHits = wikiData?.query?.search || [];

        for (const item of wikiHits) {
          const articleUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(
            String(item.title || "").replace(/ /g, "_")
          )}`;

          if (existingUrls.has(articleUrl)) continue;
          existingUrls.add(articleUrl);

          const snippet = cleanWikiSnippet(item.snippet);
          results.push({
            id: `wiki-${item.pageid}`,
            title: `${item.title} — Wikipedia`,
            url: articleUrl,
            snippet: snippet ? `${snippet}...` : "Wikipedia article.",
          });
        }
      }
    } catch (_) {
      // Keep D1 results even if Wikipedia is temporarily unreachable
    }
  }

  return Response.json({ results }, { headers: responseHeaders });
}
