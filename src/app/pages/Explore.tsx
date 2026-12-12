import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { SearchContextBar } from "../components/SearchContextBar";
import { RADAR_PATH } from "../utils/discoveryRoutes";
import { GameDiscovery } from "../components/GameDiscovery";
import { GameGuide } from "../components/GameGuide";
import { SiteHeader } from "../components/SiteHeader";
import { discoveryTools } from "../data/discoveryTools";
import { Search } from "./Search";

function FreeTextSearch() {
  const location = useLocation();
  const [prompt, setPrompt] = useState(() => String(location.state?.radarDraft ?? ""));
  const navigate = useNavigate();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!prompt.trim()) return;
    await navigate(location.pathname + location.search, { replace: true, state: { radarDraft: prompt } });
    navigate(`/search?${new URLSearchParams({ ludoscopioPrompt: prompt.trim() })}`);
  };
  return (
    <>
      <Link to={RADAR_PATH} className="inline-flex items-center gap-2 text-sm text-fuchsia-300 hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" /> Volver a Ludo Radar
      </Link>
      <h1 className="mt-5 text-3xl font-bold">En tus palabras</h1>
      <form className="mt-5 max-w-xl space-y-3" onSubmit={submit}>
        <label htmlFor="radar-prompt" className="block text-sm text-neutral-300">Describe la experiencia</label>
        <textarea id="radar-prompt" maxLength={500} rows={3} value={prompt} onChange={e => setPrompt(e.target.value)}
          placeholder="Un juego cooperativo para dos que dure media hora"
          className="w-full rounded-lg border border-neutral-700 bg-neutral-900 p-3 text-white focus:border-fuchsia-400" />
        <button type="submit" disabled={!prompt.trim()} className="radar-action">Buscar juegos</button>
      </form>
    </>
  );
}

export function Explore() {
  const [params] = useSearchParams();
  if (params.get("tab") !== "radar") {
    if (params.get("ludoscopio")?.trim() === "open" && !params.get("ludoscopioPrompt")?.trim()) {
      return <Navigate to={RADAR_PATH} replace />;
    }
    return <Search showExploreTabs />;
  }
  const tool = params.get("tool");
  let content = <DiscoveryHub />;
  if (tool === "palabras") content = <FreeTextSearch />;
  if (tool === "brujula") content = <GameGuide />;
  if (tool === "mezcla" || tool === "similares") content = <GameDiscovery mode={tool === "mezcla" ? "mix" : "similar"} />;
  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <SiteHeader contextBar={<SearchContextBar radarActive />} />
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
        {content}
      </main>
    </div>
  );
}

function DiscoveryHub() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Ludo Radar</h1>
      <p className="mt-2 text-neutral-300">Elige cómo quieres descubrir tu próximo juego.</p>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5">
        {discoveryTools.map(({ to, image, name, description }) => (
          <li key={to}>
            <Link
              to={to}
              className="group relative flex h-full flex-col items-start gap-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-3 transition-colors hover:border-fuchsia-400/70 hover:bg-neutral-800/60 sm:p-5 md:flex-row md:items-center md:gap-5"
            >
              <img src={image} alt="" className="size-18 shrink-0 rounded-xl object-cover sm:size-24 lg:size-28" />
              <ArrowUpRight aria-hidden="true" className="absolute top-3 right-3 size-4 text-fuchsia-300 transition-colors group-hover:text-white sm:top-4 sm:right-4" />
              <div className="min-w-0 flex-1">
                <h2 className="text-base leading-tight font-bold sm:text-xl">{name}</h2>
                <p className="mt-1 text-sm text-neutral-300 sm:text-base">{description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
