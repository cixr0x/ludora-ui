import { useEffect, useState } from "react";
import { Link } from "react-router";

const DISMISSAL_KEY = "ludora-cookie-notice-dismissed";

export function CookieNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(window.localStorage.getItem(DISMISSAL_KEY) !== "1");
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISSAL_KEY, "1");
    } catch {
      // The notice can still be dismissed for this visit when storage is unavailable.
    }
  }

  return (
    <section
      aria-labelledby="cookie-notice-title"
      className="fixed left-[calc(1rem+env(safe-area-inset-left))] right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 max-w-64 rounded-xl border border-neutral-700 bg-neutral-900 px-3 pt-2 pb-1 text-neutral-100 shadow-lg sm:right-auto sm:bottom-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <h2 id="cookie-notice-title" className="sr-only">Uso de cookies</h2>
      <p className="text-xs text-neutral-300">
        Usamos cookies y Google Analytics para medir el uso del sitio.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <Link to="/privacidad" className="inline-flex min-h-11 items-center text-xs underline underline-offset-2 hover:text-white">
          Más sobre privacidad
        </Link>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-xs font-semibold text-fuchsia-300 hover:bg-fuchsia-950 hover:text-fuchsia-100 focus-visible:outline-2 focus-visible:outline-fuchsia-400"
        >
          Aceptar
        </button>
      </div>
    </section>
  );
}
