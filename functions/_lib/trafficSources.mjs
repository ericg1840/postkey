// Turns the referrer each marketing pageview carries into "where did visitors
// come from" for the admin dashboard.

const DIRECT = "Direct or unknown";

// First match wins, so webmail sits above the search engine on the same domain.
const KNOWN_SOURCES = [
  [/(^|\.)mail\.google\.com$|^com\.google\.android\.gm$/, "Gmail"],
  [/(^|\.)google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)yahoo\.com$/, "Yahoo"],
  [/(^|\.)(facebook\.com|fb\.me)$|^com\.facebook\./, "Facebook"],
  [/(^|\.)instagram\.com$|^com\.instagram\./, "Instagram"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$|^com\.linkedin\./, "LinkedIn"],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, "X (Twitter)"],
];

// The source a referrer names, or null when it says nothing about where the
// visitor came from: empty, unreadable, or one of our own pages.
export function sourceName(referrer, ownHosts = []) {
  let host;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return null;
  }
  const bare = host.replace(/^www\./, "");
  if (!bare || ownHosts.some((own) => own.replace(/^www\./, "") === bare)) return null;
  return KNOWN_SOURCES.find(([pattern]) => pattern.test(host))?.[1] || bare;
}

// `views` are {anonId, referrer} rows, oldest first. A visitor counts once,
// under the first outside source they arrived from.
export function summarizeSources(views, signupIds, ownHosts, limit = 8) {
  const byVisitor = new Map();
  for (const { anonId, referrer } of views) {
    if (!anonId || byVisitor.get(anonId)) continue;
    byVisitor.set(anonId, sourceName(referrer, ownHosts));
  }

  const signedUp = new Set(signupIds);
  const totals = new Map();
  for (const [anonId, name] of byVisitor) {
    const source = name || DIRECT;
    const row = totals.get(source) || { source, visitors: 0, signups: 0 };
    row.visitors += 1;
    if (signedUp.has(anonId)) row.signups += 1;
    totals.set(source, row);
  }

  const rows = [...totals.values()].sort((a, b) => b.visitors - a.visitors || a.source.localeCompare(b.source));
  if (rows.length <= limit) return rows;
  const rest = rows.slice(limit - 1).reduce(
    (sum, r) => ({ ...sum, visitors: sum.visitors + r.visitors, signups: sum.signups + r.signups }),
    { source: "Everything else", visitors: 0, signups: 0 },
  );
  return [...rows.slice(0, limit - 1), rest];
}
