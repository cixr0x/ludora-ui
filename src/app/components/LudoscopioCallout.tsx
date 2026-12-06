import { Search as SearchIcon, X } from "lucide-react";
import { Link } from "react-router";
import { RADAR_PATH } from "../utils/discoveryRoutes";

interface LudoscopioCalloutProps {
  className?: string;
  messageClassName?: string;
  onDismiss?: () => void;
}

export function LudoscopioCallout({
  className = "",
  messageClassName = "",
  onDismiss,
}: LudoscopioCalloutProps) {
  const action = (
    <Link
      to={RADAR_PATH}
      className={`${onDismiss ? "" : "mt-3 "}inline-flex h-9 items-center justify-center gap-2 rounded-md bg-fuchsia-500 px-4 text-sm font-medium text-white transition-colors hover:bg-fuchsia-400 focus:outline-none focus:ring-2 focus:ring-fuchsia-300`}
    >
      <SearchIcon aria-hidden="true" className="h-4 w-4" />
      Ludo Radar
    </Link>
  );

  return (
    <div className={`rounded-lg border border-fuchsia-500/20 bg-fuchsia-500/5 p-3 ${className}`}>
      <p className={`text-sm leading-relaxed text-neutral-300 ${messageClassName}`}>
        ¿Buscas algo nuevo para jugar? Prueba nuestro Ludo Radar y encuentra juegos de mesa que se ajusten al tipo de experiencia que buscas.
      </p>
      {onDismiss ? (
        <div className="mt-3 flex items-center gap-2 xl:mt-0 xl:flex-none">
          {action}
          <button
            type="button"
            aria-label="Cerrar sugerencia de Ludo Radar"
            onClick={onDismiss}
            className="flex h-9 w-9 flex-none items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-fuchsia-500/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-fuchsia-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : action}
    </div>
  );
}
