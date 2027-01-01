const FEEDS = {
  top: [
    { url: "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml", source: "BBC India" },
    { url: "https://www.thehindu.com/news/national/feeder/default.rss", source: "The Hindu" }
  ],
  india: [
    { url: "https://www.thehindu.com/news/national/feeder/default.rss", source: "The Hindu" },
    { url: "https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms", source: "Times of India" }
  ],
  bihar: [
    { url: "https://www.thehindu.com/news/national/other-states/feeder/default.rss", source: "The Hindu" },
    { url: "https://timesofindia.indiatimes.com/rssfeeds/-2128816011.cms", source: "TOI Patna" }
  ],
  tech: [
    { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", source: "BBC Tech" },
    { url: "https://techcrunch.com/feed/", source: "TechCrunch" }
  ],
  sports: [
    { url: "https://feeds.bbci.co.uk/sport/rss.xml", source: "BBC Sport" },
    { url: "https://www.thehindu.com/sport/feeder/default.rss", source: "The Hindu Sport" }
  ]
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
    .replace(/<[^>]+>/g, "")
    .trim();
}

function getTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodeHtml(m[1]) : "";
}

function parseItems(xml, defaultSource) {
  const items = [];
  const matches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  for (const block of matches.slice(0, 20)) {
    const title = getTag(block, "title");
    const link = getTag(block, "link");
    const pubDate = getTag(block, "pubDate");
    if (title && link) {
      items.push({ title, link, source: defaultSource || "News", pubDate });
    }
  }
  return items;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const cat = (url.searchParams.get("cat") || "top").toLowerCase();
  const candidates = FEEDS[cat] || FEEDS.top;

  let lastStatus = "none";
  for (const feed of candidates) {
    try {
      const res = await fetch(feed.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; QuickFindNews/1.0)",
          "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
        },
        cf: { cacheTtl: 900, cacheEverything: true }
      });
      lastStatus = String(res.status);
      if (!res.ok) continue;
      const xml = await res.text();
      const items = parseItems(xml, feed.source);
      if (items.length > 0) {
        return new Response(
          JSON.stringify({ ok: true, category: cat, source: feed.source, updatedAt: new Date().toISOString(), items }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "public, max-age=900, s-maxage=900"
            }
          }
        );
      }
    } catch {
      lastStatus = "fetch_error";
    }
  }

  return new Response(
    JSON.stringify({ ok: false, error: `All feeds failed (last: ${lastStatus})`, items: [] }),
    { status: 502, headers: { "Content-Type": "application/json" } }
  );
}
