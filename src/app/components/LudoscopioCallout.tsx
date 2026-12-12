import { Search as SearchIcon, X } from "lucide-react";
import { Link } from "react-router";
import { RADAR_PATH } from "../utils/discoveryRoutes";

interface LudoscopioCalloutProps {
  onDismiss?: () => void;
}

export function LudoscopioCallout({
  onDismiss,
}: LudoscopioCalloutProps) {
  const action = (
    <Link
      to={RADAR_PATH}
      className={onDismiss ? "radar-action mt-5 px-5" : "inline-flex min-h-10 items-center gap-2 font-bold text-fuchsia-300 hover:text-fuchsia-200"}
    >
      <SearchIcon aria-hidden="true" className="size-4" />
      {onDismiss && "Probar "}Ludo Radar
    </Link>
  );

  if (!onDismiss) {
    return (
      <div className="flex items-center gap-2 text-sm lg:justify-between lg:rounded-xl lg:border lg:border-fuchsia-500/20 lg:bg-fuchsia-500/5 lg:px-3 lg:py-1">
        <p className="hidden text-neutral-300 lg:block">¿Buscas ideas?</p>
        {action}
      </div>
    );
  }

  return (
    <section className="radar-banner rounded-2xl px-5 py-6 outline-1 -outline-offset-1 outline-white/10 sm:rounded-3xl sm:px-8 sm:py-8 lg:px-10">
      <h1 className="text-[1.6rem] leading-[1.1] font-extrabold tracking-tight max-[360px]:text-[1.4rem] sm:text-3xl lg:text-[2.5rem]">
        ¿Qué jugamos <span className="block sm:inline">hoy?</span>
      </h1>
      <p className="mt-2 max-w-[57%] text-sm leading-relaxed text-balance text-neutral-100 sm:max-w-[48%] sm:text-base lg:max-w-[25rem]">
        <span className="sm:hidden">Busca por gustos, jugadores y duración.</span>
        <span className="hidden sm:inline">Encuentra juegos según tus gustos, el tamaño de tu grupo y el tiempo disponible.</span>
      </p>
      {action}
      <button
        type="button"
        aria-label="Cerrar sugerencia de Ludo Radar"
        onClick={onDismiss}
        className="absolute top-2 right-2 grid size-10 place-items-center rounded-full bg-neutral-950/50 text-white backdrop-blur-sm transition-colors hover:bg-neutral-950/80 sm:top-4 sm:right-4"
      >
        <X className="size-4" />
      </button>
    </section>
  );
}
