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

  // Search Wikimedia Commons image files directly (namespace 6 = File:)
  const commonsUrl =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      origin: "*",
      generator: "search",
      gsrnamespace: "6",
      gsrlimit: "16",
      gsrsearch: `${q} filetype:bitmap`,
      prop: "imageinfo",
      iiprop: "url|mime",
      iiurlwidth: "500",
    }).toString();

  try {
    const res = await fetch(commonsUrl, { headers });
    if (!res.ok) return json({ images: [] });

    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});

    // Keep words of 3+ chars to check relevance against file titles
    const terms = q
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    const images = pages
      .map((p) => {
        const info = p.imageinfo?.[0];
        if (!info || !info.url) return null;
        if (info.mime === "image/svg+xml") return null;

        const cleanTitle = (p.title || "")
          .replace(/^File:/i, "")
          .replace(/\.[a-z0-9]+$/i, "")
          .replace(/_/g, " ")
          .trim();

        return {
          title: cleanTitle,
          thumb: info.thumburl || info.url,
          url: info.url,
          pageUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`,
        };
      })
      .filter(Boolean)
      .filter((img) => {
        if (!terms.length) return true;
        const lower = img.title.toLowerCase();
        // Require at least one search word to appear in the image title
        return terms.some((t) => lower.includes(t));
      })
      .slice(0, 12);

    return json({ images });
  } catch {
    return json({ images: [] });
  }
}

function json(data) {
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=300",
    },
  });
}
