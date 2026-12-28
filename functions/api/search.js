export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim();

  if (!query) {
    return Response.json({ query: "", results: [] });
  }

  if (query.length > 100) {
    return Response.json(
      { error: "Query too long (max 100 characters)." },
      { status: 400 }
    );
  }

  const pattern = `%${query}%`;

  try {
    const { results } = await env.DB.prepare(
      `SELECT id, title, url, snippet
       FROM pages
       WHERE title LIKE ? OR snippet LIKE ? OR keywords LIKE ?
       LIMIT 20`
    )
      .bind(pattern, pattern, pattern)
      .all();

    return Response.json(
      { query, results: results || [] },
      {
        headers: {
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (err) {
    return Response.json(
      { error: "Search query failed." },
      { status: 500 }
    );
  }
}
