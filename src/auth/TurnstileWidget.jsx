import { useEffect, useRef } from "react";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading = null;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => { script.remove(); loading = null; reject(new Error("Turnstile didn't load")); };
      document.head.appendChild(script);
    });
  }
  return loading;
}

// Calls onToken with a fresh token, or "" when there is no usable one. A token
// works once, so the parent remounts this (new `key`) after a failed submit.
export function TurnstileWidget({ siteKey, action, onToken, onError }) {
  const box = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let widgetId;
    loadTurnstile()
      .then(() => {
        if (cancelled) return;
        widgetId = window.turnstile.render(box.current, {
          sitekey: siteKey,
          action,
          callback: onToken,
          "expired-callback": () => onToken(""),
          "error-callback": () => onToken(""),
        });
      })
      .catch(() => { if (!cancelled) onError(); });
    return () => {
      cancelled = true;
      if (widgetId !== undefined) window.turnstile.remove(widgetId);
    };
  }, [siteKey, action, onToken, onError]);

  return <div ref={box} className="flex justify-center" />;
}
