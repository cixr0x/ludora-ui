import type { ReactNode } from "react";
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router";
import { ExploreTabs } from "./ExploreTabs";

interface SearchContextBarProps {
  children?: ReactNode;
  radarActive?: boolean;
}

export function SearchContextBar({ children, radarActive }: SearchContextBarProps) {
  const navigate = useNavigate();

  return (
    <div className="mx-auto flex min-h-12 max-w-catalog flex-wrap items-center gap-x-2 gap-y-2 border-t border-white/5 px-4 py-2 sm:gap-x-4 sm:px-8 xl:px-14">
      <button
        onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"))}
        className="flex min-h-8 items-center gap-1 text-neutral-400 hover:text-white transition-colors sm:gap-2"
      >
        <ArrowLeft className="w-4 h-4" />
        <span className="text-sm">Volver</span>
      </button>
      <span aria-hidden="true" className={`h-4 w-px bg-neutral-700 ${children ? "max-lg:hidden" : ""}`} />
      <SlidersHorizontal aria-hidden="true" className="hidden size-4 text-fuchsia-400 lg:block" />
      <span className={`text-sm font-semibold text-white ${children ? "max-lg:sr-only" : ""}`}>Encuentra tu próximo juego</span>
      {children}
      {radarActive !== undefined && <ExploreTabs radarActive={radarActive} />}
    </div>
  );
}
