// Every address the app answers to, shared by the frontend (which screen to
// show) and the Worker (which status and title to send), so the two can't
// disagree about what exists.

// Signed-in tools: short, shareable paths (postkeyapp.io/planner).
export const TOOL_PATHS = {
  listings: "/listings",
  community: "/local",
  calendar: "/planner",
  description: "/captions",
  bio: "/bio",
};

// Screens anyone can link to or bookmark. `title` and `description` replace
// the homepage's in the browser tab, search results and link previews.
export const PAGES = {
  about: {
    path: "/about",
    title: "About PostKey",
    description: "Why PostKey exists: helping real estate agents post to social media quickly and consistently.",
  },
  privacy: {
    path: "/privacy",
    title: "Privacy Policy | PostKey",
    description: "What PostKey collects, how it is used, and how to have it deleted.",
  },
  terms: {
    path: "/terms",
    title: "Terms of Service | PostKey",
    description: "The terms for using PostKey.",
  },
  signup: { path: "/signup", title: "Sign up | PostKey" },
  login: { path: "/login", title: "Log in | PostKey" },
};

const normalize = (pathname) => (pathname.replace(/\/+$/, "") || "/").toLowerCase();

const APP_PATHS = new Set(["/", "/index.html", "/admin", ...Object.values(TOOL_PATHS)]);

// "about", "signup" etc. for a page above; null for the homepage, a tool or a
// public bio page; "notfound" for anything else.
export function pageForPath(pathname) {
  const path = normalize(pathname);
  const page = Object.keys(PAGES).find((name) => PAGES[name].path === path);
  if (page) return page;
  if (APP_PATHS.has(path) || /^\/u\/[^/]+$/.test(path)) return null;
  return "notfound";
}
