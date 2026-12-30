const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (QF-02)
const STALE_DAYS = 7; // Cleanup abandoned unverified/expired rows (QF-06)
const MAX_REDIRECTS = 2; // QF-01
const MAX_WELL_KNOWN_BYTES = 4 * 1024; // 4 KB (QF-11)
const MAX_HTML_BYTES = 128 * 1024; // 128 KB (QF-11)

// Lightweight per-isolate rate limiter (QF-03, free-tier safe)
const ipBuckets = new Map();
function isRateLimited(bucketKey, maxHits, windowMs) {
  const now = Date.now();
  const prev = (ipBuckets.get(bucketKey) || []).filter((t) => now - t < windowMs);
  if (prev.length >= maxHits) {
    ipBuckets.set(bucketKey, prev);
    return true;
  }
  prev.push(now);
  ipBuckets.set(bucketKey, prev);
  if (ipBuckets.size > 2000) {
    const oldestKey = ipBuckets.keys().next().value;
    if (oldestKey) ipBuckets.delete(oldestKey);
  }
  return false;
}

function getClientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function bareHostname(hostname) {
  return String(hostname || "")
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^www\./, "");
}

// Strict hostname blocking (QF-01, QF-10)
function isBlockedHost(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/\.$/, "");
  if (!h || !h.includes(".") || h.includes("..")) return true;
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) {
    return true;
  }
  // Reject IPv4, IPv6, decimal/hex/octal IP-like hosts
  if (/^[\d.]+$/.test(h)) return true;
  if (/^0x[0-9a-f]+$/i.test(h)) return true;
  if (h.includes(":") || h.includes("[") || h.includes("]")) return true;
  if (!/^[a-z0-9.-]+$/.test(h)) return true;
  return false;
}

// Strict URL parser (QF-10)
function parseSafeHttpsUrl(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw || raw.length > 500) return null;

  let parsed;
  try {
    parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== "443") return null;
  if (isBlockedHost(parsed.hostname)) return null;

  return parsed;
}

function makeToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return "qf-verify=" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Constant-time secret comparison (QF-04)
function safeEqual(a, b) {
  const s1 = String(a || "");
  const s2 = String(b || "");
  if (s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function hasAdminAccess(request, env) {
  const key = request.headers.get("x-admin-key") || "";
  return Boolean(env.ADMIN_KEY && key && safeEqual(key, env.ADMIN_KEY));
}

function isTokenExpired(createdAt) {
  if (!createdAt) return false;
  const iso = String(createdAt).includes("T") ? String(createdAt) : `${createdAt.replace(" ", "T")}Z`;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts > TOKEN_TTL_MS;
}

// Manual redirect validation to prevent SSRF (QF-01)
async function fetchSafeWithRedirects(startUrl, allowedBareHost, ms = 6000) {
  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = parseSafeHttpsUrl(currentUrl);
    if (!parsed || bareHostname(parsed.hostname) !== allowedBareHost) {
      return null;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    let res;
    try {
      res = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "User-Agent": "QuickFind-Verifier/1.0" },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("Location");
      if (!loc || hop === MAX_REDIRECTS) return null;
      try {
        currentUrl = new URL(loc, parsed).toString();
      } catch {
        return null;
      }
      continue;
    }

    return res;
  }

  return null;
}

// Streaming byte limit reader (QF-11)
async function readTextWithLimit(res, maxBytes) {
  if (!res.body || !res.body.getReader) {
    return (await res.text()).slice(0, maxBytes);
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        await reader.cancel();
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } catch {
    // Ignore stream cancel errors after cap is reached
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}

async function verifyOwnership(host, token) {
  const allowedBareHost = bareHostname(host);

  // Method 1: /.well-known/quickfind-verify.txt
  try {
    const res = await fetchSafeWithRedirects(
      `https://${host}/.well-known/quickfind-verify.txt`,
      allowedBareHost
    );
    if (res && res.ok) {
      const txt = await readTextWithLimit(res, MAX_WELL_KNOWN_BYTES);
      if (txt.includes(token)) return { verified: true, method: "well-known file" };
    }
  } catch {}

  // Method 2: <meta name="quickfind-verify" content="qf-verify=..."> in homepage <head>
  try {
    const res = await fetchSafeWithRedirects(`https://${host}/`, allowedBareHost);
    if (res && res.ok) {
      const html = await readTextWithLimit(res, MAX_HTML_BYTES);
      const headEnd = html.toLowerCase().indexOf("</head>");
      const head = headEnd > 0 ? html.slice(0, headEnd) : html.slice(0, 20000);
      if (head.includes("quickfind-verify") && head.includes(token)) {
        return { verified: true, method: "meta tag" };
      }
    }
  } catch {}

  return { verified: false, method: null };
}

// Exact hostname matching so lookalike domains are never deleted (QF-05)
async function findExactMatchingPageIds(env, host) {
  const targetBare = bareHostname(host);
  const { results } = await env.DB.prepare(
    `SELECT id, url FROM pages
     WHERE lower(url) LIKE ? OR lower(url) LIKE ?`
  )
    .bind(`%${targetBare}%`, `%www.${targetBare}%`)
    .all();

  const ids = [];
  for (const row of results || []) {
    try {
      const parsed = new URL(row.url);
      const rowBare = bareHostname(parsed.hostname);
      if (rowBare === targetBare) {
        ids.push(row.id);
      }
    } catch {
      // Skip malformed URLs
    }
  }
  return ids;
}

// Atomic deletion + status update using D1 batch (QF-09)
async function deletePagesAndUpdateStatus(env, pageIds, requestId, newStatus, markVerified = false) {
  const stmts = [];
  if (pageIds.length > 0) {
    // Delete in chunks of 50 to stay well under D1 bind parameter limits
    for (let i = 0; i < pageIds.length; i += 50) {
      const chunk = pageIds.slice(i, i + 50);
      const placeholders = chunk.map(() => "?").join(",");
      stmts.push(env.DB.prepare(`DELETE FROM pages WHERE id IN (${placeholders})`).bind(...chunk));
    }
  }

  if (markVerified) {
    stmts.push(
      env.DB.prepare(
        `UPDATE removal_requests
         SET status = ?, verified_at = datetime('now')
         WHERE id = ?`
      ).bind(newStatus, requestId)
    );
  } else {
    stmts.push(
      env.DB.prepare(`UPDATE removal_requests SET status = ? WHERE id = ?`).bind(newStatus, requestId)
    );
  }

  await env.DB.batch(stmts);
  return pageIds.length;
}

export async function onRequestGet({ request, env }) {
  if (!hasAdminAccess(request, env)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }
  const { results } = await env.DB.prepare(
    `SELECT id, url, host, reason, status, created_at, verified_at
     FROM removal_requests
     WHERE status = 'verified_pending'
     ORDER BY verified_at DESC, id DESC
     LIMIT 100`
  ).all();
  return json({ ok: true, requests: results || [] });
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON body" }, 400);
  }

  const action = String(body.action || "").trim();
  const ip = getClientIp(request);

  if (action === "start") {
    if (isRateLimited(`start:${ip}`, 5, 10 * 60 * 1000)) {
      return json({ ok: false, error: "Too many requests. Please wait a few minutes and try again." }, 429);
    }

    const parsed = parseSafeHttpsUrl(body.url);
    if (!parsed) {
      return json({ ok: false, error: "Only public https:// websites (without custom ports or credentials) are supported." }, 400);
    }

    const reason = String(body.reason || "").trim().slice(0, 400);
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    const bare = bareHostname(host);
    const cleanUrl = `https://${host}`;

    // Opportunistic cleanup of old abandoned rows (QF-06)
    try {
      await env.DB.prepare(
        `DELETE FROM removal_requests
         WHERE status IN ('unverified', 'expired')
         AND created_at < datetime('now', ?)`
      )
        .bind(`-${STALE_DAYS} days`)
        .run();
    } catch {}

    // Duplicate-request protection: reuse active unverified token for same domain (QF-07)
    const existing = await env.DB.prepare(
      `SELECT id, host, token, created_at FROM removal_requests
       WHERE status = 'unverified' AND (lower(host) = ? OR lower(host) = ?)
       ORDER BY id DESC LIMIT 1`
    )
      .bind(bare, `www.${bare}`)
      .first();

    if (existing && !isTokenExpired(existing.created_at)) {
      return json({
        ok: true,
        id: existing.id,
        host: existing.host,
        token: existing.token,
        reused: true,
      });
    }

    const token = makeToken();
    const result = await env.DB.prepare(
      `INSERT INTO removal_requests (url, host, token, reason, status)
       VALUES (?, ?, ?, ?, 'unverified')`
    )
      .bind(cleanUrl, host, token, reason)
      .run();

    return json({
      ok: true,
      id: result.meta.last_row_id,
      host,
      token,
    });
  }

  if (action === "verify") {
    if (isRateLimited(`verify:${ip}`, 10, 10 * 60 * 1000)) {
      return json({ ok: false, error: "Too many verification checks. Please wait a few minutes and try again." }, 429);
    }

    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return json({ ok: false, error: "Invalid request ID." }, 400);
    }

    const row = await env.DB.prepare(
      `SELECT id, host, token, status, created_at FROM removal_requests WHERE id = ?`
    )
      .bind(id)
      .first();

    if (!row) return json({ ok: false, error: "Request not found." }, 404);
    if (row.status === "auto_removed" || row.status === "removed") {
      return json({ ok: true, verified: true, message: "This website has already been removed." });
    }
    if (row.status !== "unverified") {
      return json({ ok: false, error: "This request is already closed." }, 400);
    }

    // Token expiry check (QF-02)
    if (isTokenExpired(row.created_at)) {
      await env.DB.prepare(`UPDATE removal_requests SET status = 'expired' WHERE id = ?`).bind(id).run();
      return json(
        { ok: false, expired: true, error: "This verification code expired (24h limit). Please start a new request." },
        400
      );
    }

    const check = await verifyOwnership(row.host, row.token);
    if (!check.verified) {
      return json({
        ok: false,
        verified: false,
        error:
          "Verification code not found yet. Make sure the meta tag or /.well-known/quickfind-verify.txt file is live and try again.",
      });
    }

    const pageIds = await findExactMatchingPageIds(env, row.host);
    const removedCount = await deletePagesAndUpdateStatus(env, pageIds, id, "auto_removed", true);

    return json({
      ok: true,
      verified: true,
      method: check.method,
      removedCount,
      message: "Ownership verified! Your website has been immediately removed from QuickFind.",
    });
  }

  if (action === "admin_approve" || action === "admin_reject") {
    if (!hasAdminAccess(request, env)) {
      return json({ ok: false, error: "Unauthorized" }, 401);
    }
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return json({ ok: false, error: "Invalid request ID." }, 400);
    }

    const row = await env.DB.prepare(
      `SELECT id, host, status FROM removal_requests WHERE id = ?`
    )
      .bind(id)
      .first();
    if (!row) return json({ ok: false, error: "Request not found." }, 404);

    // Explicit state transition validation (QF-08)
    if (!["verified_pending", "unverified"].includes(row.status)) {
      return json({ ok: false, error: `Cannot modify a request in status '${row.status}'.` }, 409);
    }

    if (action === "admin_approve") {
      const pageIds = await findExactMatchingPageIds(env, row.host);
      const removedCount = await deletePagesAndUpdateStatus(env, pageIds, id, "removed", false);

      return json({
        ok: true,
        removedCount,
        message: "Website removed from QuickFind.",
      });
    }

    await env.DB.prepare(`UPDATE removal_requests SET status = 'rejected' WHERE id = ?`).bind(id).run();
    return json({ ok: true, message: "Request rejected." });
  }

  return json({ ok: false, error: "Unknown action" }, 400);
}
