const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "public, max-age=300",
};

function cleanTitle(raw) {
  return String(raw || "")
    .replace(/^File:/i, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/_/g, " ")
    .trim();
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();

  if (!q || q.length > 100) {
    return Response.json({ images: [] }, { headers: responseHeaders });
  }

  const ua = {
    "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)",
  };

  try {
    // 1. Search Wikimedia Commons IMAGE files directly (photos/screenshots)
    const commonsUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
      `&gsrnamespace=6&gsrsearch=${encodeURIComponent(q + " filetype:bitmap")}` +
      `&gsrlimit=12&prop=imageinfo&iiprop=url|mime&iiurlwidth=420&format=json&utf8=1`;

    const cRes = await fetch(commonsUrl, { headers: ua });
    const images = [];

    if (cRes.ok) {
      const cData = await cRes.json();
      const pages = Object.values(cData?.query?.pages || {});
      pages.sort((a, b) => (a.index || 999) - (b.index || 999));

      for (const page of pages) {
        const info = page?.imageinfo?.[0];
        const mime = String(info?.mime || "");
        if (!mime.startsWith("image/") || mime === "image/svg+xml") continue;

        const thumb = info?.thumburl || info?.url;
        const fullUrl = info?.url || thumb;
        if (!thumb || !thumb.startsWith("https://")) continue;

        images.push({
          title: cleanTitle(page.title),
          thumb,
          url: fullUrl.startsWith("https://") ? fullUrl : thumb,
        });
      }
    }

    // 2. Fallback to Wikipedia pageimages if Commons returned fewer than 4 photos
    if (images.length < 4) {
      const wikiUrl =
        `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
        `&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8` +
        `&prop=pageimages&piprop=thumbnail|original&pithumbsize=420&format=json&utf8=1`;

      const wRes = await fetch(wikiUrl, { headers: ua });
      if (wRes.ok) {
        const wData = await wRes.json();
        const pages = Object.values(wData?.query?.pages || {});
        pages.sort((a, b) => (a.index || 999) - (b.index || 999));
        const seen = new Set(images.map((i) => i.thumb));

        for (const page of pages) {
          const thumb = page?.thumbnail?.source;
          if (!thumb || !thumb.startsWith("https://") || seen.has(thumb)) continue;
          seen.add(thumb);
          images.push({
            title: String(page.title || "Image").trim(),
            thumb,
            url: page?.original?.source?.startsWith("https://")
              ? page.original.source
              : thumb,
          });
        }
      }
    }

    return Response.json({ images: images.slice(0, 12) }, { headers: responseHeaders });
  } catch (_) {
    return Response.json({ images: [] }, { headers: responseHeaders });
  }
}
