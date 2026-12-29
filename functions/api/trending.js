export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const rawCountry = (url.searchParams.get("country") || "IN").toUpperCase();

  const GEO_MAP = {
    IN: { news: "hl=en-IN&gl=IN&ceid=IN:en", trends: "IN", bbc: "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml" },
    US: { news: "hl=en-US&gl=US&ceid=US:en", trends: "US", bbc: "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml" },
    GB: { news: "hl=en-GB&gl=GB&ceid=GB:en", trends: "GB", bbc: "https://feeds.bbci.co.uk/news/uk/rss.xml" },
    CA: { news: "hl=en-CA&gl=CA&ceid=CA:en", trends: "CA", bbc: "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml" },
    AU: { news: "hl=en-AU&gl=AU&ceid=AU:en", trends: "AU", bbc: "https://feeds.bbci.co.uk/news/world/australia/rss.xml" },
    SG: { news: "hl=en-SG&gl=SG&ceid=SG:en", trends: "SG", bbc: "https://feeds.bbci.co.uk/news/world/asia/rss.xml" },
    AE: { news: "hl=en-AE&gl=AE&ceid=AE:en", trends: "AE", bbc: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml" },
    ZA: { news: "hl=en-ZA&gl=ZA&ceid=ZA:en", trends: "ZA", bbc: "https://feeds.bbci.co.uk/news/world/africa/rss.xml" },
    JP: { news: "hl=en-US&gl=JP&ceid=JP:en", trends: "JP", bbc: "https://feeds.bbci.co.uk/news/world/asia/rss.xml" },
    DE: { news: "hl=de&gl=DE&ceid=DE:de", trends: "DE", bbc: "https://feeds.bbci.co.uk/news/world/europe/rss.xml" },
    FR: { news: "hl=fr&gl=FR&ceid=FR:fr", trends: "FR", bbc: "https://feeds.bbci.co.uk/news/world/europe/rss.xml" },
    BR: { news: "hl=pt-BR&gl=BR&ceid=BR:pt-419", trends: "BR", bbc: "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml" },
    WORLD: { news: "hl=en-US&gl=US&ceid=US:en", trends: "US", bbc: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  };

  const country = GEO_MAP[rawCountry] ? rawCountry : "IN";
  const cfg = GEO_MAP[country];

  const sources = [
    { name: "google-trends", url: `https://trends.google.com/trending/rss?geo=${cfg.trends}` },
    { name: "bbc", url: cfg.bbc },
    {
      name: "google-news",
      url:
        country === "WORLD"
          ? "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en"
          : `https://news.google.com/rss?${cfg.news}`,
    },
  ];

  const errors = [];

  for (const src of sources) {
    try {
      const res = await fetch(src.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; QuickFindSearch/1.0; +https://my-search-site.pages.dev)",
          "Accept": "application/rss+xml, application/xml, text/xml, */*",
        },
        redirect: "follow",
      });

      if (!res.ok) {
        errors.push(`${src.name}:${res.status}`);
        continue;
      }

      const xml = await res.text();
      const matches = [...xml.matchAll(/<item\b[\s\S]*?<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/gi)];

      const items = matches
        .map((m) =>
          m[1]
            .replace(/<!\[CDATA\[|\]\]>/g, "")
            .replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"')
            .replace(/&#39;|&apos;/g, "'")
            .replace(/&#x27;/gi, "'")
            .replace(/\s+-\s+[^-]+$/, "")
            .trim()
        )
        .filter((t) => t.length > 2 && t.length <= 100)
        .slice(0, 6);

      if (items.length > 0) {
        return json({ country, source: src.name, items }, 900);
      }
      errors.push(`${src.name}:0items`);
    } catch (e) {
      errors.push(`${src.name}:err`);
    }
  }

  return json({ country, items: [], debug: errors }, 0);
}

function json(data, maxAgeSeconds = 0) {
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": maxAgeSeconds > 0 ? `public, max-age=${maxAgeSeconds}` : "no-store",
    },
  });
}
