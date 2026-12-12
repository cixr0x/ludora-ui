import { Radar, Search } from "lucide-react";
import { Link } from "react-router";
import { RADAR_PATH } from "../utils/discoveryRoutes";

export function ExploreTabs({ radarActive }: { radarActive: boolean }) {
  const baseClass = "flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:-outline-offset-2 max-[360px]:text-xs sm:px-3";
  const selected = "bg-fuchsia-500/20 text-fuchsia-200 hover:bg-fuchsia-500/30";
  const idle = "text-neutral-300 hover:bg-neutral-800 hover:text-white";

  return (
    <nav aria-label="Secciones de Explorar" className="ml-auto w-full sm:w-auto">
      <div className="flex gap-1 rounded-xl border border-white/10 bg-neutral-900 p-1">
        <Link
          to="/search"
          state={{ exploreResultMode: "ordinary" }}
          aria-current={radarActive ? undefined : "page"}
          className={`${baseClass} ${radarActive ? idle : selected}`}
        >
          <Search aria-hidden="true" className="size-4 shrink-0" />
          Búsqueda manual
        </Link>
        <Link
          to={RADAR_PATH}
          aria-current={radarActive ? "page" : undefined}
          className={`${baseClass} ${radarActive ? selected : idle}`}
        >
          <Radar aria-hidden="true" className="size-4 shrink-0" />
          Ludo Radar
        </Link>
      </div>
    </nav>
  );
}
