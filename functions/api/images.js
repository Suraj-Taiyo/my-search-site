export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const q = (url.searchParams.get("q") || "").trim();

  if (!q) {
    return json({ images: [] });
  }

  const headers = {
    "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)",
    "Accept": "application/json",
  };

  const commonsUrl =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrnamespace: "6",
      gsrlimit: "20",
      gsrsearch: `${q} filetype:bitmap`,
      prop: "imageinfo",
      iiprop: "url|mime",
      iiurlwidth: "500",
    }).toString();

  try {
    const res = await fetch(commonsUrl, { headers });
    if (!res.ok) {
      return json({ images: [], debug: { stage: "fetch", status: res.status } });
    }

    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});

    const lowerQ = q.toLowerCase();
    const terms = lowerQ.split(/\s+/).filter((w) => w.length >= 3);

    const scored = pages
      .map((p) => {
        const info = p.imageinfo?.[0];
        if (!info || !info.url) return null;
        if (info.mime === "image/svg+xml") return null;

        const cleanTitle = (p.title || "")
          .replace(/^File:/i, "")
          .replace(/\.[a-z0-9]+$/i, "")
          .replace(/_/g, " ")
          .trim();

        const lowerTitle = cleanTitle.toLowerCase();
        const matchCount = terms.filter((t) => lowerTitle.includes(t)).length;
        const phraseBonus = terms.length > 1 && lowerTitle.includes(lowerQ) ? 5 : 0;

        return {
          title: cleanTitle,
          thumb: info.thumburl || info.url,
          url: info.url,
          pageUrl:
            info.descriptionurl ||
            `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`,
          matchCount,
          score: matchCount + phraseBonus,
        };
      })
      .filter((img) => img && (terms.length === 0 || img.matchCount > 0))
      .sort((a, b) => b.score - a.score);

    const allMatch =
      terms.length > 1
        ? scored.filter((img) => img.matchCount === terms.length)
        : [];

    const images = (allMatch.length > 0 ? allMatch : scored)
      .slice(0, 12)
      .map(({ title, thumb, url, pageUrl }) => ({ title, thumb, url, pageUrl }));

    if (!images.length) {
      return json({
        images: [],
        debug: { stage: "filter", rawPages: pages.length, scored: scored.length },
      });
    }

    return json({ images });
  } catch (err) {
    return json({
      images: [],
      debug: { stage: "catch", message: String(err) },
    });
  }
}

function json(data) {
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}
