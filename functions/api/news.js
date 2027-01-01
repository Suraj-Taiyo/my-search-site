const COUNTRY_FEEDS = {
  in: [
    { url: "https://www.thehindu.com/news/national/feeder/default.rss", source: "The Hindu" },
    { url: "https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms", source: "Times of India" },
    { url: "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml", source: "BBC India" }
  ],
  world: [
    { url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC World" },
    { url: "https://www.aljazeera.com/xml/rss/all.xml", source: "Al Jazeera" },
    { url: "https://www.thehindu.com/news/international/feeder/default.rss", source: "The Hindu World" }
  ],
  us: [
    { url: "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml", source: "BBC US" },
    { url: "https://rss.nytimes.com/services/xml/rss/nyt/US.xml", source: "NY Times" }
  ],
  uk: [
    { url: "https://feeds.bbci.co.uk/news/uk/rss.xml", source: "BBC UK" },
    { url: "https://www.theguardian.com/uk/rss", source: "The Guardian" }
  ],
  ca: [
    { url: "https://www.cbc.ca/webfeed/rss/rss-topstories", source: "CBC News" },
    { url: "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml", source: "BBC Canada" }
  ],
  au: [
    { url: "https://www.abc.net.au/news/feed/2942460/rss.xml", source: "ABC Australia" },
    { url: "https://www.theguardian.com/australia-news/rss", source: "The Guardian AU" }
  ],
  jp: [
    { url: "https://www.japantimes.co.jp/feed/", source: "Japan Times" },
    { url: "https://www3.nhk.or.jp/rss/news/cat0.xml", source: "NHK World" }
  ],
  de: [
    { url: "https://rss.dw.com/xml/rss-en-all", source: "Deutsche Welle" },
    { url: "https://feeds.bbci.co.uk/news/world/europe/rss.xml", source: "BBC Europe" }
  ],
  fr: [
    { url: "https://www.france24.com/en/rss", source: "France 24" },
    { url: "https://feeds.bbci.co.uk/news/world/europe/rss.xml", source: "BBC Europe" }
  ],
  me: [
    { url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml", source: "BBC Middle East" },
    { url: "https://www.aljazeera.com/xml/rss/all.xml", source: "Al Jazeera" }
  ],
  af: [
    { url: "https://feeds.bbci.co.uk/news/world/africa/rss.xml", source: "BBC Africa" }
  ],
  la: [
    { url: "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml", source: "BBC Latin America" }
  ]
};

const CAT_FEEDS = {
  bihar: [
    { url: "https://www.thehindu.com/news/national/other-states/feeder/default.rss", source: "The Hindu" },
    { url: "https://timesofindia.indiatimes.com/rssfeeds/-2128816011.cms", source: "TOI Patna" }
  ],
  tech: [
    { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", source: "BBC Tech" },
    { url: "https://techcrunch.com/feed/", source: "TechCrunch" },
    { url: "https://www.theverge.com/rss/index.xml", source: "The Verge" }
  ],
  sports: [
    { url: "https://feeds.bbci.co.uk/sport/rss.xml", source: "BBC Sport" },
    { url: "https://www.thehindu.com/sport/feeder/default.rss", source: "The Hindu Sport" },
    { url: "https://timesofindia.indiatimes.com/rssfeeds/4719148.cms", source: "TOI Sports" }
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
  // Support both RSS <item> and Atom <entry> (for The Verge)
  const blocks = xml.match(/<(?:item|entry)[\s>][\s\S]*?<\/(?:item|entry)>/gi) || [];
  for (const block of blocks.slice(0, 12)) {
    const title = getTag(block, "title");
    let link = getTag(block, "link");
    if (!link) {
      const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (hrefMatch) link = hrefMatch[1];
    }
    const pubDate = getTag(block, "pubDate") || getTag(block, "updated") || getTag(block, "published");
    const ts = Date.parse(pubDate) || 0;
    if (title && link) {
      items.push({ title, link, source: defaultSource, pubDate, ts });
    }
  }
  return items;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const cat = (url.searchParams.get("cat") || "top").toLowerCase();
  const country = (url.searchParams.get("country") || "in").toLowerCase();

  const feeds = CAT_FEEDS[cat] || COUNTRY_FEEDS[country] || COUNTRY_FEEDS.in;

  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const res = await fetch(feed.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; QuickFindNews/1.0)",
          "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
        },
        cf: { cacheTtl: 900, cacheEverything: true }
      });
      if (!res.ok) return [];
      const xml = await res.text();
      return parseItems(xml, feed.source);
    })
  );

  const seen = new Set();
  const merged = [];
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    for (const item of r.value) {
      const key = item.title.toLowerCase().slice(0, 60);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }

  merged.sort((a, b) => b.ts - a.ts);
  const finalItems = merged.slice(0, 24).map(({ ts, ...rest }) => rest);

  return new Response(
    JSON.stringify({
      ok: finalItems.length > 0,
      category: cat,
      country,
      updatedAt: new Date().toISOString(),
      items: finalItems
    }),
    {
      status: finalItems.length > 0 ? 200 : 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=900, s-maxage=900"
      }
    }
  );
}
