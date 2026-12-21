import { useState, useEffect, Suspense, lazy } from "react";
import { Key } from "lucide-react";
import { GlobalStyles, ToolFonts, clearPostDrafts, syncPostDrafts } from "./shared.jsx";
import { AuthProvider, useAuth, api, mightBeSignedIn } from "./auth/AuthContext.jsx";
import { AuthScreen } from "./auth/AuthScreen.jsx";
import { ResetPasswordScreen } from "./auth/ResetPasswordScreen.jsx";
import { ProfileReminder } from "./onboarding/ProfileReminder.jsx";
import { VerifyEmailBanner } from "./onboarding/VerifyEmailBanner.jsx";
import { PublicBioPage } from "./profile/PublicBioPage.jsx";
import { AUTH } from "./auth/AuthShell.jsx";
import { trackPageView } from "./marketing/track.mjs";
import { ErrorBoundary } from "./ErrorBoundary.jsx";
// Imported directly rather than lazily: it's the first thing a new visitor
// sees, and AuthShell already pulls this module into the main bundle, so a
// lazy() wrapper only added a Suspense round before the page could paint.
import { HomePage } from "./marketing/HomePage.jsx";

// Only one of these is ever on screen at a time (either gated behind auth,
// or a rarely-visited route like /admin or the marketing pages), so they're
// loaded as separate chunks on demand instead of all being part of the one
// bundle every visitor downloads before anything can render.
const ListingTool = lazy(() => import("./ListingTool.jsx").then((m) => ({ default: m.ListingTool })));
const CommunityTool = lazy(() => import("./CommunityTool.jsx").then((m) => ({ default: m.CommunityTool })));
const ContentCalendar = lazy(() => import("./ContentCalendar.jsx").then((m) => ({ default: m.ContentCalendar })));
const DescriptionTool = lazy(() => import("./DescriptionTool.jsx").then((m) => ({ default: m.DescriptionTool })));
const ProfilePage = lazy(() => import("./profile/ProfilePage.jsx").then((m) => ({ default: m.ProfilePage })));
const HelpPage = lazy(() => import("./HelpPage.jsx").then((m) => ({ default: m.HelpPage })));
const BioEditorPage = lazy(() => import("./profile/BioEditorPage.jsx").then((m) => ({ default: m.BioEditorPage })));
const OnboardingWizard = lazy(() => import("./onboarding/OnboardingWizard.jsx").then((m) => ({ default: m.OnboardingWizard })));
const AdminDashboard = lazy(() => import("./admin/AdminDashboard.jsx").then((m) => ({ default: m.AdminDashboard })));
const AboutPage = lazy(() => import("./marketing/AboutPage.jsx").then((m) => ({ default: m.AboutPage })));
const LegalPage = lazy(() => import("./marketing/LegalPage.jsx").then((m) => ({ default: m.LegalPage })));

function LoadingScreen() {
  return (
    <div
      className="min-h-dvh flex items-center justify-center"
      style={{ background: "linear-gradient(180deg, #BFE0F5 0%, #DCEEFA 45%, #F3F9FD 100%)" }}
    >
      <style>{`
        @keyframes postkey-spin { to { transform: rotate(360deg); } }
      `}</style>
      <div className="flex flex-col items-center gap-4">
        <div
          className="flex items-center justify-center rounded-xl"
          style={{ width: 48, height: 48, background: AUTH.ink, animation: "postkey-spin 1.1s linear infinite" }}
        >
          <Key size={22} color="#FFFFFF" style={{ transform: "rotate(-45deg)" }} />
        </div>
      </div>
    </div>
  );
}

function getResetParams() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("resetToken");
  const email = params.get("resetEmail");
  return token && email ? { token, email } : null;
}

function getVerifyParams() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("verifyToken");
  const email = params.get("verifyEmail");
  return token && email ? { token, email } : null;
}

function getAuthError() {
  return new URLSearchParams(window.location.search).get("authError");
}

function getBioHandle() {
  const m = window.location.pathname.match(/^\/u\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
}

function isAdminPath() {
  return window.location.pathname.replace(/\/+$/, "") === "/admin";
}

// Marketing/tracking params that tools append to shared links. They carry
// nothing the app needs, so they're dropped from the address bar on load.
const TRACKING_PARAM = /^(_sm_|utm_)|^(fbclid|gclid|igshid|mc_eid)$/i;

function stripTrackingParams() {
  const url = new URL(window.location.href);
  let changed = false;
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) { url.searchParams.delete(key); changed = true; }
  }
  if (changed) window.history.replaceState({}, "", url.pathname + url.search + url.hash);
}

// Short, shareable paths for the signed-in tools (postkeyapp.io/planner).
const TOOL_PATHS = {
  listings: "/listings",
  community: "/local",
  calendar: "/planner",
  description: "/captions",
  bio: "/bio",
};
const PATH_TOOLS = Object.fromEntries(Object.entries(TOOL_PATHS).map(([tool, path]) => [path, tool]));

function currentPath() {
  return window.location.pathname.replace(/\/+$/, "") || "/";
}

function AppShell() {
  const [activeTool, setActiveTool] = useState(() => PATH_TOOLS[currentPath().toLowerCase()] || "listings");
  useEffect(stripTrackingParams, []);
  const [resetParams, setResetParams] = useState(getResetParams);
  const [bioHandle] = useState(getBioHandle);
  const [authView, setAuthView] = useState(() => (getAuthError() ? "login" : null)); // null (homepage) | "login" | "signup"
  const [showHome, setShowHome] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [legalView, setLegalView] = useState(null); // null | "privacy" | "terms"
  const [adminRoute, setAdminRoute] = useState(isAdminPath);
  const [verifyParams] = useState(getVerifyParams);
  const [authError] = useState(getAuthError);
  const { user, brandKit, loading, refresh } = useAuth();

  // Keep the address bar in step with the open tool. Only signed-in tool
  // screens touch it, and only from "/" or another tool path, so /u/handle,
  // /admin and the logged-out homepage are never rewritten.
  useEffect(() => {
    if (!user || showHome) return;
    const path = currentPath().toLowerCase();
    if (path !== "/" && !PATH_TOOLS[path]) return;
    const want = TOOL_PATHS[activeTool] || "/";
    if (path !== want) window.history.replaceState({}, "", want + window.location.search);
  }, [activeTool, user, showHome]);

  // The Google sign-in callback redirects back here with ?authError=<code> on
  // failure. The login screen shows the message; drop the code from the URL
  // so refreshing doesn't re-show a stale error.
  useEffect(() => {
    if (authError) window.history.replaceState({}, "", window.location.pathname);
  }, [authError]);

  // Consume a confirmation link. Runs regardless of whether anyone is signed
  // in on this device — the link is often opened from a phone's mail app,
  // where there's no session. The params are stripped either way so a
  // refresh doesn't retry a token that's now spent.
  useEffect(() => {
    if (!verifyParams) return;
    let cancelled = false;
    api("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify(verifyParams),
    })
      .catch(() => {}) // the banner stays up and offers a resend
      .finally(() => {
        if (cancelled) return;
        window.history.replaceState({}, "", window.location.pathname);
        // Refresh so a signed-in session picks up the newly verified flag
        // and the banner disappears without a manual reload.
        refresh().catch(() => {});
      });
    return () => { cancelled = true; };
  }, [verifyParams, refresh]);

  // A non-admin (or logged-out) visitor never sees the admin panel — once
  // we know who's signed in, silently bounce them off the URL instead of
  // rendering anything admin-shaped.
  useEffect(() => {
    if (!adminRoute || loading) return;
    if (!user?.isAdmin) {
      window.history.replaceState({}, "", "/");
      setAdminRoute(false);
    }
  }, [adminRoute, loading, user]);

  // Drafts live in localStorage so the tools can read them synchronously, and
  // sync with the server so a post started on a phone can be finished on a
  // laptop. Reconciling on sign-in is enough: drafts are saved deliberately,
  // one at a time, and each save pushes itself.
  //
  // Gated on `loading` so the logged-out branch can't fire during the initial
  // /api/auth/me round trip and wipe a signed-in user's cached drafts.
  useEffect(() => {
    if (loading) return;
    if (!user?.id) {
      clearPostDrafts();
      return;
    }
    syncPostDrafts(user.id).catch(() => {
      // Offline, or the endpoint isn't deployed yet — the local drafts still
      // work, which is exactly how they behaved before this existed.
    });
  }, [loading, user?.id]);

  const exitAdmin = () => {
    window.history.replaceState({}, "", "/");
    setAdminRoute(false);
  };

  // Which marketing/auth screen (if any) is currently on screen, for the
  // pageview beacon below — matches KNOWN_PATHS in functions/api/track.mjs.
  const marketingPage =
    bioHandle || resetParams || loading || (adminRoute && user?.isAdmin)
      ? null
      : showAbout
      ? "about"
      : legalView
      ? legalView
      : !user && authView
      ? authView
      : !user || showHome
      ? "home"
      : null;

  useEffect(() => {
    if (marketingPage) trackPageView(marketingPage);
  }, [marketingPage]);

  // Shared by every entry point (logged-out homepage, standalone "go home"
  // link, the About page itself) so "Get Started"/"Log in" always resolve
  // the same way regardless of which screen they were clicked from.
  const goGetStarted = () => { setShowAbout(false); setShowHome(false); setLegalView(null); if (!user) setAuthView("signup"); };
  const goLogIn = () => { setShowAbout(false); setShowHome(false); setLegalView(null); if (!user) setAuthView("login"); };

  // Public Key Link page — no auth, no app chrome, renders before every
  // other gate (including the auth-loading screen) since it doesn't depend
  // on whether anyone is logged in on this browser.
  if (bioHandle) {
    return <PublicBioPage handle={bioHandle} />;
  }

  if (resetParams) {
    return (
      <ResetPasswordScreen
        email={resetParams.email}
        token={resetParams.token}
        onDone={() => {
          window.history.replaceState({}, "", window.location.pathname);
          setResetParams(null);
        }}
      />
    );
  }

  if (loading) {
    // A browser with no signed-in hint is almost certainly a new visitor, so
    // show them the homepage now instead of a spinner while /api/auth/me
    // answers. If it turns out they are signed in, the app replaces it.
    const plainHomepageVisit = !adminRoute && !verifyParams && !authView && !showAbout && !legalView;
    if (plainHomepageVisit && !mightBeSignedIn()) {
      return (
        <HomePage
          onGetStarted={goGetStarted}
          onLogIn={goLogIn}
          onAbout={() => setShowAbout(true)}
          onPrivacy={() => setLegalView("privacy")}
          onTerms={() => setLegalView("terms")}
        />
      );
    }
    return <LoadingScreen />;
  }

  if (adminRoute && user?.isAdmin) {
    return <AdminDashboard onExit={exitAdmin} />;
  }

  if (showAbout) {
    return <AboutPage onBack={() => setShowAbout(false)} onGetStarted={goGetStarted} onLogIn={goLogIn} />;
  }

  if (legalView) {
    return <LegalPage variant={legalView} onBack={() => setLegalView(null)} />;
  }

  if (!user) {
    if (!authView) {
      return (
        <HomePage
          onGetStarted={goGetStarted}
          onLogIn={goLogIn}
          onAbout={() => setShowAbout(true)}
          onPrivacy={() => setLegalView("privacy")}
          onTerms={() => setLegalView("terms")}
        />
      );
    }
    return (
      <AuthScreen
        initialMode={authView}
        initialError={authError}
        onBack={() => setAuthView(null)}
        onPrivacy={() => setLegalView("privacy")}
        onTerms={() => setLegalView("terms")}
      />
    );
  }

  if (showHome) {
    return (
      <HomePage
        onGetStarted={goGetStarted}
        onLogIn={goLogIn}
        onAbout={() => setShowAbout(true)}
        onPrivacy={() => setLegalView("privacy")}
        onTerms={() => setLegalView("terms")}
      />
    );
  }

  if (brandKit && !brandKit.onboarded) return <OnboardingWizard />;

  let toolScreen;
  if (activeTool === "profile") toolScreen = <ProfilePage onSwitchTool={setActiveTool} onGoHome={() => setShowHome(true)} />;
  else if (activeTool === "help") toolScreen = <HelpPage onSwitchTool={setActiveTool} onGoHome={() => setShowHome(true)} />;
  else if (activeTool === "bio") toolScreen = <BioEditorPage onSwitchTool={setActiveTool} onGoHome={() => setShowHome(true)} />;
  else if (activeTool === "listings") toolScreen = <ListingTool onSwitchTool={setActiveTool} onGoHome={() => setShowHome(true)} />;
  else if (activeTool === "calendar") toolScreen = <ContentCalendar onSwitchTool={setActiveTool} onGoHome={() => setShowHome(true)} />;
  else if (activeTool === "description") toolScreen = <DescriptionTool onSwitchTool={setActiveTool} onGoHome={() => setShowHome(true)} />;
  else toolScreen = <CommunityTool onSwitchTool={setActiveTool} onGoHome={() => setShowHome(true)} />;

  return (
    <>
      <VerifyEmailBanner />
      {toolScreen}
      <ProfileReminder onNavigate={setActiveTool} />
    </>
  );
}

// The editor/bio fonts, for anyone who'll need them: a signed-in agent, a
// returning one whose session is still being checked (so the download starts
// before the canvas tools mount and call document.fonts.load()), or a public
// bio page, where the agent may have picked any script font for their name.
// Kept at the root so it stays mounted across screens rather than being
// dropped and re-added as the app moves from loading to a tool.
function ToolFontsWhenNeeded() {
  const { user, loading } = useAuth();
  const needed = !!user || (loading && mightBeSignedIn()) || !!getBioHandle();
  return needed ? <ToolFonts /> : null;
}

export default function App() {
  return (
    <AuthProvider>
      <GlobalStyles />
      <ToolFontsWhenNeeded />
      <ErrorBoundary>
        <Suspense fallback={<LoadingScreen />}>
          <AppShell />
        </Suspense>
      </ErrorBoundary>
    </AuthProvider>
  );
}
