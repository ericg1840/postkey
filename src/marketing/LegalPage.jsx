import { ArrowLeft } from "lucide-react";
import { AUTH } from "../auth/AuthShell.jsx";
import { ACCENT_PRESETS, Logo } from "../shared.jsx";
import { SUPPORT_EMAIL } from "../lib/contact.mjs";

const PRIMARY = ACCENT_PRESETS[1];

function Section({ title, children }) {
  return (
    <div className="mt-8">
      <h2 className="font-display font-bold text-lg" style={{ color: AUTH.ink }}>{title}</h2>
      <div className="font-body text-sm mt-2 space-y-3" style={{ color: AUTH.muted, lineHeight: 1.7 }}>
        {children}
      </div>
    </div>
  );
}

const PRIVACY_DATE = "December 21, 2026";
const TERMS_DATE = "August 31, 2026";

function PrivacyBody() {
  return (
    <>
      <Section title="What we collect">
        <p>
          <strong>What you give us:</strong> your name, email address and password (we store only a salted hash of
          it), your brand kit (contact details, license number, brokerage, headshot, logo, colors and fonts), your
          public bio page, your planner entries and saved drafts, and anything you type into a post or caption,
          which can include names or quotes from your clients.
        </p>
        <p>
          <strong>If you sign in with Google:</strong> Google sends us your name, email address and Google account
          ID. We don't receive your Google password.
        </p>
        <p>
          <strong>Your posts:</strong> photos are edited on your device. When you download or share a post, we also
          save a copy of the finished image, including its photos, to your Post Library.
        </p>
        <p>
          <strong>Collected automatically:</strong> your IP address (used to limit abuse), a log of account activity
          such as sign-ins and saved posts, visits to public bio pages, and, on our marketing pages, the page
          viewed, the referring site and a random visitor ID kept in your browser.
        </p>
      </Section>
      <Section title="Cookies and browser storage">
        <p>
          We set one cookie to keep you signed in, for up to 30 days. We also keep drafts, preferences and the
          visitor ID in your browser's storage. We don't use advertising cookies.
        </p>
      </Section>
      <Section title="How we use it">
        <p>
          We use your information to run your account, make the content you ask for, keep the service secure,
          understand which features are used, and email you about your account. We do not sell your personal
          information.
        </p>
      </Section>
      <Section title="What's public">
        <p>
          If you publish a bio page, anyone with the link can see what's on it. Your phone, email and license
          number appear only if you turn them on.
        </p>
      </Section>
      <Section title="Services we use">
        <p>We share data only as needed to run PostKey:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Cloudflare hosts the site and may check that sign-ups come from a person (Turnstile).</li>
          <li>Neon stores our database.</li>
          <li>Resend delivers our email, including error reports sent to us.</li>
          <li>Google Fonts serves our fonts, so Google receives your IP address when a page loads.</li>
          <li>
            Zillow: when you paste a listing link, we fetch that page. Listing photos may then load from Zillow in
            visitors' browsers.
          </li>
        </ul>
        <p>We do not share your data with third parties for their own marketing.</p>
      </Section>
      <Section title="Keeping and deleting data">
        <p>
          We keep your data while your account is open. You can edit your brand kit and delete saved posts, drafts
          and planner entries yourself. To delete your account, email us at{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold" style={{ color: PRIMARY }}>{SUPPORT_EMAIL}</a>. Deleting it removes your content and strips identifying details from our activity log. Backup copies
          expire on their own schedule.
        </p>
      </Section>
      <Section title="Contact">
        <p>
          Questions about this policy? Reach out at{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold" style={{ color: PRIMARY }}>{SUPPORT_EMAIL}</a>.
        </p>
      </Section>
    </>
  );
}

function TermsBody() {
  return (
    <>
      <Section title="Using PostKey">
        <p>
          PostKey is a tool for creating on-brand social media content for real estate agents. By using PostKey,
          you agree to use it lawfully and not to upload content you don't have the rights to use, including
          listing photos, headshots, or client images.
        </p>
      </Section>
      <Section title="Your account">
        <p>
          You're responsible for keeping your login credentials secure and for the activity that happens under
          your account. Let us know right away if you suspect unauthorized access.
        </p>
      </Section>
      <Section title="Your content">
        <p>
          You retain ownership of the photos, brand assets, and posts you create with PostKey. You grant us the
          limited right to process and store that content solely to provide the service to you.
        </p>
      </Section>
      <Section title="Availability">
        <p>
          We aim to keep PostKey available and reliable, but the service is provided "as is" without warranties
          of any kind. We may update or change features from time to time.
        </p>
      </Section>
      <Section title="Changes to these terms">
        <p>
          We may update these terms occasionally. If we make material changes, we'll let you know by posting the
          updated terms with a new effective date.
        </p>
      </Section>
      <Section title="Contact">
        <p>
          Questions about these terms? Reach out at{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold" style={{ color: PRIMARY }}>{SUPPORT_EMAIL}</a>.
        </p>
      </Section>
    </>
  );
}

export function LegalPage({ variant, onBack }) {
  const isPrivacy = variant === "privacy";
  const title = isPrivacy ? "Privacy Policy" : "Terms of Service";

  return (
    <div style={{ background: "#FDFBF7" }} className="min-h-dvh">
      <header style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-1">
          <button onClick={onBack} className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-shrink-0">
            <Logo size={26} />
            <span className="font-display font-bold text-base sm:text-lg whitespace-nowrap" style={{ color: AUTH.ink }}>PostKey</span>
          </button>
          <button onClick={onBack} className="press-fx flex items-center gap-1.5 font-body text-sm font-semibold px-1" style={{ color: AUTH.muted, minHeight: 44 }}>
            <ArrowLeft size={15} /> Back to home
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 pt-6 pb-20">
        <h1 className="font-display font-bold" style={{ color: AUTH.ink, fontSize: "2rem" }}>{title}</h1>
        <p className="font-body text-xs mt-2" style={{ color: AUTH.muted }}>Effective {isPrivacy ? PRIVACY_DATE : TERMS_DATE}</p>
        {isPrivacy ? <PrivacyBody /> : <TermsBody />}
      </main>

      <footer className="max-w-6xl mx-auto px-6 pt-10 pb-8 border-t" style={{ borderColor: AUTH.border }}>
        <button onClick={onBack} className="press-fx font-body text-xs font-semibold flex items-center gap-1.5 -ml-1 px-1" style={{ color: AUTH.muted, minHeight: 44 }}>
          <ArrowLeft size={13} /> Back to home
        </button>
        <p className="font-body text-xs mt-6" style={{ color: AUTH.muted }}>© {new Date().getFullYear()} PostKey. All rights reserved.</p>
      </footer>
    </div>
  );
}
