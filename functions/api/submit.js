const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

const MAX_PER_HOUR = 3;
const ONE_HOUR_MS = 60 * 60 * 1000;

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return Response.json(
      { error: "Database is not available right now." },
      { status: 500, headers: responseHeaders }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return Response.json(
      { error: "Invalid request data." },
      { status: 400, headers: responseHeaders }
    );
  }

  const title = String(body?.title || "").trim();
  const rawUrl = String(body?.url || "").trim();
  const snippet = String(body?.snippet || "").trim();
  const keywords = String(body?.keywords || "").trim();

  if (title.length < 2 || title.length > 80) {
    return Response.json(
      { error: "Title must be between 2 and 80 characters." },
      { status: 400, headers: responseHeaders }
    );
  }

  if (snippet.length < 10 || snippet.length > 250) {
    return Response.json(
      { error: "Description must be between 10 and 250 characters." },
      { status: 400, headers: responseHeaders }
    );
  }

  if (keywords.length > 120) {
    return Response.json(
      { error: "Keywords must be 120 characters or fewer." },
      { status: 400, headers: responseHeaders }
    );
  }

  let cleanUrl;
  try {
    const parsed = new URL(rawUrl);
    const bareHost = parsed.hostname.toLowerCase().replace(/^www\./, "");
const blocked = await env.DB.prepare("SELECT host FROM blacklist WHERE host = ?")
  .bind(bareHost)
  .first();
if (blocked) {
  return json({ error: "This website has opted out and cannot be submitted." }, 403);
}
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Bad protocol");
    }
    cleanUrl = parsed.href;
  } catch (_) {
    return Response.json(
      { error: "Please enter a valid URL starting with https:// or http://" },
      { status: 400, headers: responseHeaders }
    );
  }

  if (cleanUrl.length > 300) {
    return Response.json(
      { error: "URL is too long." },
      { status: 400, headers: responseHeaders }
    );
  }

  try {
    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    const cutoff = Date.now() - ONE_HOUR_MS;

    // 1. Rate limit: max 3 submissions per hour per IP
    const rateRow = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM submitted_sites WHERE submitter_ip = ? AND created_at >= ?"
    )
      .bind(clientIp, cutoff)
      .first();

    if ((rateRow?.cnt || 0) >= MAX_PER_HOUR) {
      return Response.json(
        { error: "Submission limit reached (3 per hour). Please try again later." },
        { status: 429, headers: responseHeaders }
      );
    }

    // 2. Skip duplicates already in pages or pending review
    const inPages = await env.DB.prepare("SELECT id FROM pages WHERE url = ?")
      .bind(cleanUrl)
      .first();
    if (inPages) {
      return Response.json(
        { error: "That website is already indexed in QuickFind." },
        { status: 409, headers: responseHeaders }
      );
    }

    const inQueue = await env.DB.prepare(
      "SELECT id FROM submitted_sites WHERE url = ? AND status = 'pending'"
    )
      .bind(cleanUrl)
      .first();
    if (inQueue) {
      return Response.json(
        { error: "That website is already waiting for review." },
        { status: 409, headers: responseHeaders }
      );
    }

    // 3. Save safely as pending
    await env.DB.prepare(
      `INSERT INTO submitted_sites (title, url, snippet, keywords, status, submitter_ip, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?)`
    )
      .bind(title, cleanUrl, snippet, keywords, clientIp, Date.now())
      .run();

    return Response.json(
      { ok: true, message: "Thanks! Your website was submitted for review." },
      { status: 201, headers: responseHeaders }
    );
  } catch (_) {
    return Response.json(
      { error: "Could not save your submission right now." },
      { status: 500, headers: responseHeaders }
    );
  }
}
