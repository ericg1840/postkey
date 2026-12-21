import { AUTH } from "../auth/AuthShell.jsx";
import { Logo } from "../shared.jsx";

export function NotFoundPage({ onHome }) {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: "#FDFBF7" }}>
      <Logo size={40} />
      <h1 className="font-display font-bold text-2xl mt-2" style={{ color: AUTH.ink }}>Page not found</h1>
      <p className="font-body text-sm" style={{ color: AUTH.muted }}>There's nothing at this address.</p>
      <button type="button" onClick={onHome} className="press-fx font-body text-sm font-semibold underline px-2" style={{ color: AUTH.ink, minHeight: 44 }}>
        Go to the homepage
      </button>
    </main>
  );
}
