const FEEDS = {
  top: "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en",
  india: "https://news.google.com/rss/headlines/section/topic/NATION?hl=en-IN&gl=IN&ceid=IN:en",
  bihar: "https://news.google.com/rss/search?q=Bihar+OR+Patna&hl=en-IN&gl=IN&ceid=IN:en",
  tech: "https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en",
  sports: "https://news.google.com/rss/headlines/section/topic/SPORTS?hl=en-IN&gl=IN&ceid=IN:en"
};

function decodeHtml(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

function getTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodeHtml(m[1]) : "";
}

function parseItems(xml) {
  const items = [];
  const matches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  for (const block of matches.slice(0, 20)) {
    const rawTitle = getTag(block, "title");
    const link = getTag(block, "link");
    const pubDate = getTag(block, "pubDate");
    let source = getTag(block, "source");
    let title = rawTitle;

    // Google News appends " - Source Name" to titles
    const dashIdx = rawTitle.lastIndexOf(" - ");
    if (!source && dashIdx > 0) {
      source = rawTitle.slice(dashIdx + 3).trim();
      title = rawTitle.slice(0, dashIdx).trim();
    } else if (source && rawTitle.endsWith(` - ${source}`)) {
      title = rawTitle.slice(0, -(source.length + 3)).trim();
    }

    if (title && link) {
      items.push({ title, link, source: source || "News", pubDate });
    }
  }
  return items;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const cat = (url.searchParams.get("cat") || "top").toLowerCase();
  const feedUrl = FEEDS[cat] || FEEDS.top;

  try {
    const res = await fetch(feedUrl, {
      headers: { "User-Agent": "QuickFindNews/1.0" },
      cf: { cacheTtl: 900, cacheEverything: true }
    });
    if (!res.ok) {
      return new Response(JSON.stringify({ ok: false, error: `Feed status ${res.status}`, items: [] }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }
    const xml = await res.text();
    const items = parseItems(xml);

    return new Response(
      JSON.stringify({ ok: true, category: cat, updatedAt: new Date().toISOString(), items }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=900, s-maxage=900"
        }
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: "Could not load news feed", items: [] }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
