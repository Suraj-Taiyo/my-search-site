// Always-on SafeSearch word-boundary filter (blocks explicit/NSFW titles & queries)
const NSFW_REGEX =
  /\b(nude|nudes|nudity|naked|topless|nsfw|porn|porno|pornography|pornographic|hentai|erotic|erotica|xxx|sexually|sexual|sex\s+act|intercourse|fetish|boudoir|explicit|genital|genitalia|penis|vagina|vulva|breasts?|boobs?|nipples?|buttocks?|asshole|masturbat\w*|orgasm|stripper|striptease|playboy|onlyfans|escort|bdsm|bondage|upskirt|bikini\s+model|lingerie\s+model|18\+|adult\s+content|r18)\b/i;

function isSafeText(text) {
  return !NSFW_REGEX.test(String(text || ""));
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const safeParam = (url.searchParams.get("safe") || "on").toLowerCase();
  const safeSearch = safeParam !== "off";

  if (!q) {
    return json({ images: [] }, 0);
  }

  // Block explicit queries immediately when SafeSearch is on
  if (safeSearch && !isSafeText(q)) {
    return json({ images: [], safeSearch: true, blocked: true }, 60);
  }

  const headers = {
    "User-Agent": "QuickFindSearch/1.0 (https://my-search-site.pages.dev)",
    Accept: "application/json",
  };

  const lowerQ = q.toLowerCase();
  const terms = lowerQ.split(/\s+/).filter((w) => w.length >= 3);
  const allowedMimes = new Set(["image/jpeg", "image/png", "image/webp"]);

  // 1. Wikimedia Commons direct file search (with SafeSearch filtering)
  const commonsQuery = safeSearch
    ? `${q} -nude -nudity -nsfw -erotic -naked -porn -hentai -topless`
    : q;

  const commonsUrl =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrnamespace: "6",
      gsrlimit: "30",
      gsrsearch: commonsQuery,
      prop: "imageinfo|categories",
      iiprop: "url|mime",
      iiurlwidth: "500",
      cllimit: "20",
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

          const catText = (p.categories || [])
            .map((c) => c.title || "")
            .join(" ");

          // Drop any image whose title, URL, or categories trigger SafeSearch
          if (safeSearch && (!isSafeText(cleanTitle) || !isSafeText(info.url) || !isSafeText(catText))) {
            return null;
          }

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
        return json({ images, safeSearch }, 300);
      }
    }
  } catch {
    // Fall through to Wikipedia fallback
  }

  // 2. Fallback: Wikipedia article photos (also SafeSearch filtered)
  const wikiUrl =
    "https://en.wikipedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrnamespace: "0",
      gsrlimit: "15",
      gsrsearch: q,
      prop: "pageimages",
      piprop: "thumbnail|original",
      pithumbsize: "500",
    }).toString();

  try {
    const res = await fetch(wikiUrl, { headers });
    if (!res.ok) return json({ images: [], safeSearch }, 0);

    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});

    const images = pages
      .filter((p) => {
        if (!p.thumbnail?.source) return false;
        if (safeSearch && (!isSafeText(p.title) || !isSafeText(p.thumbnail.source))) return false;
        return true;
      })
      .map((p) => ({
        title: p.title,
        thumb: p.thumbnail.source,
        url: p.original?.source || p.thumbnail.source,
        pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`,
      }))
      .slice(0, 12);

    return json({ images, safeSearch }, images.length > 0 ? 300 : 0);
  } catch {
    return json({ images: [], safeSearch }, 0);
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
