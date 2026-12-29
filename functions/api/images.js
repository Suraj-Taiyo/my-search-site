export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const q = (url.searchParams.get("q") || "").trim();

  if (!q) {
    return json({ images: [] }, 0);
  }

  const headers = {
    "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)",
    "Accept": "application/json",
  };

  const lowerQ = q.toLowerCase();
  const terms = lowerQ.split(/\s+/).filter((w) => w.length >= 3);
  const allowedMimes = new Set(["image/jpeg", "image/png", "image/webp"]);

  // 1. Try Wikimedia Commons direct file search (no filetype: operator)
  const commonsUrl =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrnamespace: "6",
      gsrlimit: "25",
      gsrsearch: q,
      prop: "imageinfo",
      iiprop: "url|mime",
      iiurlwidth: "500",
    }).toString();

  try {
    const res = await fetch(commonsUrl, { headers });
    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});

      const scored = pages
        .map((p) => {
          const info = p.imageinfo?.[0];
          if (!info || !info.url) return null;
          if (!allowedMimes.has(info.mime)) return null;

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

      if (images.length > 0) {
        return json({ images }, 300);
      }
    }
  } catch {
    // Fall through to Wikipedia fallback
  }

  // 2. Fallback: Wikipedia article photos if Commons returned 0
  const wikiUrl =
    "https://en.wikipedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrnamespace: "0",
      gsrlimit: "12",
      gsrsearch: q,
      prop: "pageimages",
      piprop: "thumbnail|original",
      pithumbsize: "500",
    }).toString();

  try {
    const res = await fetch(wikiUrl, { headers });
    if (!res.ok) return json({ images: [] }, 0);

    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});

    const images = pages
      .filter((p) => p.thumbnail?.source)
      .map((p) => ({
        title: p.title,
        thumb: p.thumbnail.source,
        url: p.original?.source || p.thumbnail.source,
        pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`,
      }))
      .slice(0, 12);

    return json({ images }, images.length > 0 ? 300 : 0);
  } catch {
    return json({ images: [] }, 0);
  }
}

function json(data, maxAgeSeconds = 0) {
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": maxAgeSeconds > 0 ? `public, max-age=${maxAgeSeconds}` : "no-store",
    },
  });
}
