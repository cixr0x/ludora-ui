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
      className="fixed left-[calc(1rem+env(safe-area-inset-left))] right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 max-w-sm rounded-2xl border border-neutral-700 bg-neutral-900 p-4 text-neutral-100 shadow-lg sm:right-auto sm:bottom-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <h2 id="cookie-notice-title" className="text-sm font-semibold">Uso de cookies</h2>
      <p className="mt-1 text-sm text-neutral-300">
        Usamos cookies y Google Analytics para entender cómo se usa Ludo Radar y mejorar el sitio.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
        <Link to="/privacidad" className="inline-flex min-h-11 items-center text-sm underline underline-offset-2 hover:text-white">
          Consulta el aviso de privacidad
        </Link>
        <button
          type="button"
          onClick={dismiss}
          className="min-h-11 cursor-pointer rounded-full bg-fuchsia-700 px-4 text-sm font-semibold text-white hover:bg-fuchsia-600 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-fuchsia-400"
        >
          Aceptar
        </button>
      </div>
    </section>
  );
}
