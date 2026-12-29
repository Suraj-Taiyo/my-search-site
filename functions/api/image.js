const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "public, max-age=300",
};

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();

  if (!q || q.length > 100) {
    return Response.json({ images: [] }, { headers: responseHeaders });
  }

  try {
    const apiUrl =
      `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
      `&gsrsearch=${encodeURIComponent(q)}&gsrlimit=12` +
      `&prop=pageimages&piprop=thumbnail|original&pithumbsize=420&format=json&utf8=1`;

    const res = await fetch(apiUrl, {
      headers: {
        "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)",
      },
    });

    if (!res.ok) {
      return Response.json({ images: [] }, { headers: responseHeaders });
    }

    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    pages.sort((a, b) => (a.index || 999) - (b.index || 999));

    const images = [];
    for (const page of pages) {
      const thumb = page?.thumbnail?.source;
      if (!thumb || !thumb.startsWith("https://")) continue;

      const fullUrl = page?.original?.source?.startsWith("https://")
        ? page.original.source
        : thumb;

      images.push({
        title: String(page.title || "Image").trim(),
        thumb,
        url: fullUrl,
        pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(
          String(page.title || "").replace(/ /g, "_")
        )}`,
      });
    }

    return Response.json({ images: images.slice(0, 12) }, { headers: responseHeaders });
  } catch (_) {
    return Response.json({ images: [] }, { headers: responseHeaders });
  }
}
