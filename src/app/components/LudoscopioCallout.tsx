import { ArrowUpRight, Search as SearchIcon, X } from "lucide-react";
import { Link } from "react-router";
import { discoveryTools } from "../data/discoveryTools";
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
      className="inline-flex min-h-9 items-center gap-1.5 text-sm font-bold whitespace-nowrap text-fuchsia-300 hover:text-fuchsia-200"
    >
      {onDismiss ? <ArrowUpRight aria-hidden="true" className="order-last size-4" /> : <SearchIcon aria-hidden="true" className="size-4" />}
      {onDismiss && "Probar "}Ludo Radar
    </Link>
  );

  if (!onDismiss) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <p className="hidden text-sm text-neutral-300 lg:block">¿Buscas ideas?</p>
        {action}
      </div>
    );
  }

  return (
    <section aria-label="Descubrir juegos" className="relative flex flex-col border-b border-white/10 pb-3 lg:flex-row lg:items-center lg:gap-6 lg:pb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-2 pr-9 lg:block lg:shrink-0 lg:pr-6">
        <h2 className="text-lg font-extrabold max-[390px]:sr-only lg:text-2xl">¿Qué jugamos hoy?</h2>
        {action}
      </div>
      <ul className="grid flex-1 grid-cols-4 items-start gap-1 sm:items-center lg:border-l lg:border-white/15 lg:px-6">
        {discoveryTools.map(({ to, name, image, description }) => (
          <li key={to}>
            <Link
              to={to}
              title={description}
              className="group flex flex-col items-center justify-center rounded-lg text-center text-xs leading-tight font-semibold text-balance transition-colors hover:text-fuchsia-300 sm:gap-1 sm:text-sm lg:gap-2 xl:flex-row xl:text-left xl:text-base"
            >
              <img src={image} alt="" className="size-10 flex-none object-contain motion-safe:transition-transform motion-safe:group-hover:scale-110 md:size-12 xl:size-14" />
              {name}
            </Link>
          </li>
        ))}
      </ul>
      <button
        type="button"
        aria-label="Cerrar sugerencia de Ludo Radar"
        onClick={onDismiss}
        className="absolute -right-1 top-0 grid size-9 place-items-center rounded-full text-neutral-400 transition-colors hover:bg-white/10 hover:text-white lg:static"
      >
        <X className="size-4" />
      </button>
    </section>
  );
}
