export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const rawCountry = (url.searchParams.get("country") || "IN").toUpperCase();

  const GEO_MAP = {
    IN: { trends: "IN", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml" },
    US: { trends: "US", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml" },
    GB: { trends: "GB", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/uk/rss.xml" },
    CA: { trends: "CA", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml" },
    AU: { trends: "AU", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/world/australia/rss.xml" },
    SG: { trends: "SG", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/world/asia/rss.xml" },
    AE: { trends: "AE", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml" },
    ZA: { trends: "ZA", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/world/africa/rss.xml" },
    JP: { trends: "JP", wiki: "ja", bbc: "https://feeds.bbci.co.uk/news/world/asia/rss.xml" },
    DE: { trends: "DE", wiki: "de", bbc: "https://feeds.bbci.co.uk/news/world/europe/rss.xml" },
    FR: { trends: "FR", wiki: "fr", bbc: "https://feeds.bbci.co.uk/news/world/europe/rss.xml" },
    BR: { trends: "BR", wiki: "pt", bbc: "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml" },
    WORLD: { trends: "US", wiki: "en", bbc: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  };

  const country = GEO_MAP[rawCountry] ? rawCountry : "IN";
  const cfg = GEO_MAP[country];
  const headers = {
    "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)",
    "Accept": "application/json, application/rss+xml, text/xml, */*",
  };

  // 1. Try Google Trends Daily RSS (short search terms)
  try {
    const res = await fetch(`https://trends.google.com/trending/rss?geo=${cfg.trends}`, {
      headers,
      redirect: "follow",
    });
    if (res.ok) {
      const xml = await res.text();
      const matches = [...xml.matchAll(/<item\b[\s\S]*?<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/gi)];
      const items = matches
        .map((m) => cleanText(m[1]))
        .filter((t) => t.length > 2 && t.length <= 50)
        .slice(0, 6);
      if (items.length > 0) return json({ country, source: "google-trends", items }, 900);
    }
  } catch {}

  // 2. Try Wikipedia Most-Read API (short 1-4 word trending topics, yesterday's UTC date is always ready)
  try {
    const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");

    const wikiUrl = `https://api.wikimedia.org/feed/v1/wikipedia/${cfg.wiki}/featured/${yyyy}/${mm}/${dd}`;
    const res = await fetch(wikiUrl, { headers });
    if (res.ok) {
      const data = await res.json();
      const articles = data?.mostread?.articles || [];
      const blocked = /^(main page|special:|portal:|wikipedia:|help:|file:|deaths in \d{4})/i;
      const items = articles
        .map((a) => (a.titles?.normalized || a.title || "").replace(/_/g, " ").trim())
        .filter((t) => t.length >= 2 && t.length <= 45 && !blocked.test(t))
        .slice(0, 6);
      if (items.length > 0) return json({ country, source: "wikipedia-trending", items }, 900);
    }
  } catch {}

  // 3. Fallback: BBC News RSS (shortened headlines)
  try {
    const res = await fetch(cfg.bbc, { headers, redirect: "follow" });
    if (res.ok) {
      const xml = await res.text();
      const matches = [...xml.matchAll(/<item\b[\s\S]*?<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/gi)];
      const items = matches
        .map((m) => cleanText(m[1]))
        .filter((t) => t.length > 3 && t.length <= 95)
        .slice(0, 6);
      if (items.length > 0) return json({ country, source: "bbc", items }, 900);
    }
  } catch {}

  return json({ country, items: [] }, 0);
}

function cleanText(s) {
  return s
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/\s+-\s+[^-]+$/, "")
    .trim();
}

function json(data, maxAgeSeconds = 0) {
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": maxAgeSeconds > 0 ? `public, max-age=${maxAgeSeconds}` : "no-store",
    },
  });
}
