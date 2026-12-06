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
    <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/5 px-4 py-2 sm:px-8">
      <button
        onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"))}
        className="flex items-center gap-2 text-neutral-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span className="text-sm">Volver</span>
      </button>
      <span className="text-neutral-700">|</span>
      <SlidersHorizontal className="w-4 h-4 text-fuchsia-400" />
      <span className="text-white text-sm">Encuentra tu próximo juego</span>
      {children}
      {radarActive !== undefined && <ExploreTabs radarActive={radarActive} />}
    </div>
  );
}
