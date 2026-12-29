export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const rawCountry = (url.searchParams.get("country") || "IN").toUpperCase();

  // Verified Google News RSS region configs (100% free, no API key)
  const REGIONS = {
    IN: "hl=en-IN&gl=IN&ceid=IN:en",
    US: "hl=en-US&gl=US&ceid=US:en",
    GB: "hl=en-GB&gl=GB&ceid=GB:en",
    CA: "hl=en-CA&gl=CA&ceid=CA:en",
    AU: "hl=en-AU&gl=AU&ceid=AU:en",
    SG: "hl=en-SG&gl=SG&ceid=SG:en",
    AE: "hl=en-AE&gl=AE&ceid=AE:en",
    ZA: "hl=en-ZA&gl=ZA&ceid=ZA:en",
    JP: "hl=en-US&gl=JP&ceid=JP:en",
    DE: "hl=de&gl=DE&ceid=DE:de",
    FR: "hl=fr&gl=FR&ceid=FR:fr",
    BR: "hl=pt-BR&gl=BR&ceid=BR:pt-419",
    WORLD: "hl=en-US&gl=US&ceid=US:en",
  };

  const country = REGIONS[rawCountry] ? rawCountry : "IN";
  const rssUrl =
    country === "WORLD"
      ? "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en"
      : `https://news.google.com/rss?${REGIONS[country]}`;

  try {
    const res = await fetch(rssUrl, {
      headers: {
        "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)",
        "Accept": "application/rss+xml, application/xml, text/xml",
      },
    });
    if (!res.ok) return json({ country, items: [] });

    const xml = await res.text();
    const matches = [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/gi)];

    const items = matches
      .slice(0, 6)
      .map((m) =>
        m[1]
          .replace(/<!\[CDATA\[|\]\]>/g, "")
          .replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/\s+-\s+[^-]+$/, "")
          .trim()
      )
      .filter((t) => t.length > 3 && t.length <= 95);

    return json({ country, items });
  } catch {
    return json({ country, items: [] });
  }
}

function json(data) {
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=900",
    },
  });
}
