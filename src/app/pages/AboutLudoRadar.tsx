import { ArrowLeft, ArrowRight, CirclePlay, Compass, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { SiteHeader } from "../components/SiteHeader";

const API_BASE_URL = ((import.meta.env.VITE_LUDORA_API_URL as string | undefined) ?? "").replace(/\/$/, "");
const formatCount = new Intl.NumberFormat("es-MX");

interface FrontPageStats {
  catalogProductCount?: number;
  trackedStoreCount?: number;
}

function parseCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

async function loadFrontPageStats(signal: AbortSignal): Promise<FrontPageStats> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/front-page`, { signal });
    if (!response.ok) return {};

    const payload: { meta?: { catalog_product_count?: unknown; tracked_store_count?: unknown } } | null = await response.json();
    return {
      catalogProductCount: parseCount(payload?.meta?.catalog_product_count),
      trackedStoreCount: parseCount(payload?.meta?.tracked_store_count),
    };
  } catch {
    return {};
  }
}

const guideSteps = [
  {
    icon: Compass,
    title: "Descubre",
    quote: "«Busco algo para jugar»",
    description: "Encuentra juegos para una noche con amigos, una tarde en familia, una partida de estrategia o un plan en pareja. Explora por categorías o describe el tipo de partida que tienes en mente para recibir sugerencias.",
  },
  {
    icon: SlidersHorizontal,
    title: "Explora",
    quote: "«Este juego me llama la atención»",
    description: "Busca por nombre o filtra por mecánica, número de jugadores, duración y complejidad. Descubre títulos que aún no conoces y consulta de qué tratan y qué tipo de experiencia ofrecen.",
  },
  {
    icon: CirclePlay,
    title: "Conoce",
    quote: "«¿Será un juego para mí?»",
    description: "Consulta la ficha de un juego y mira videos y tutoriales cuando estén disponibles. Tomamos como referencia la ficha de BoardGameGeek cuando existe y mantenemos fichas propias para los productos que no tienen una.",
  },
];

export function AboutLudoRadar() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [{ catalogProductCount, trackedStoreCount }, setStats] = useState<FrontPageStats>({});

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadFrontPageStats(controller.signal).then(stats => {
      if (!controller.signal.aborted) setStats(stats);
    });
    return () => controller.abort();
  }, []);

  return (
    <div className="bg-neutral-950 text-white">
      <SiteHeader
        contextBar={
          <nav aria-label="Ruta de navegación" className="flex h-12 items-center gap-3 border-t border-white/5 px-4 text-sm sm:px-8">
            <Link to="/" className="flex items-center gap-2 text-neutral-400 transition-colors hover:text-white">
              <ArrowLeft aria-hidden="true" className="size-4" />
              Inicio
            </Link>
            <span aria-hidden="true" className="text-neutral-600">/</span>
            <span aria-current="page">¿Qué es Ludo Radar?</span>
          </nav>
        }
      />

      <main className="mx-auto max-w-6xl px-4 pt-8 pb-10 sm:px-6 sm:pt-12 sm:pb-14 lg:px-8">
        <section
          aria-labelledby="about-ludo-radar-title"
          className="grid items-center gap-8 rounded-2xl border border-fuchsia-400/20 bg-linear-to-br from-fuchsia-950/50 to-neutral-950 p-5 sm:p-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-12 lg:p-12"
        >
          <div>
            <h1 ref={headingRef} id="about-ludo-radar-title" tabIndex={-1} className="text-3xl font-bold tracking-tight max-[359px]:text-2xl sm:text-5xl">
              ¿Qué es <span className="text-fuchsia-200">Ludo Radar</span>?
            </h1>
            <p className="mt-4 max-w-xl text-2xl font-semibold leading-tight text-white sm:text-3xl">
              De «Busco algo para jugar» a «¡Lo quiero ya!»
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/search?ludoscopio=open"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-fuchsia-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-fuchsia-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
              >
                Probar el descubridor
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                to="/search"
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-white/20 px-4 text-sm font-semibold text-neutral-100 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300"
              >
                Explorar catálogo
              </Link>
            </div>
            <div className="mt-6 max-w-xl space-y-3 text-sm leading-6 text-neutral-300 sm:text-base sm:leading-7">
              <p>
                Creemos que detrás de cada juego de mesa hay una experiencia por descubrir, una historia por contar y grandes momentos por compartir.
                Con tantos juegos disponibles, encontrar el indicado puede tomar tiempo.
              </p>
              <p>
                Ludo Radar reúne una base de datos de juegos de mesa, herramientas para descubrir qué jugar y un comparador de precios y
                disponibilidad en México. Aquí puedes encontrar, conocer y elegir dónde comprar tu próximo juego.
              </p>
            </div>
          </div>

          <figure className="rounded-xl border border-fuchsia-400/20 bg-neutral-950/75 p-5 sm:p-6">
            <figcaption className="flex items-center gap-2 text-sm font-semibold text-fuchsia-200">
              <Search aria-hidden="true" className="size-4" />
              Ejemplo de búsqueda
            </figcaption>
            <blockquote className="mt-3 text-lg leading-relaxed text-neutral-100 sm:text-xl">
              «Busco un juego cooperativo para 4 personas que dure menos de una hora.»
            </blockquote>
            <p className="mt-3 text-sm leading-6 text-neutral-300">
              Describe con tus propias palabras lo que quieres jugar para recibir sugerencias del catálogo.
            </p>
          </figure>
        </section>

        <div className="mt-8 grid gap-4 sm:mt-10 md:grid-cols-3">
          {guideSteps.map(({ icon: Icon, title, quote, description }) => (
            <section key={title} className="rounded-xl border border-white/10 bg-neutral-900/50 p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <Icon aria-hidden="true" className="size-5 shrink-0 text-fuchsia-300" />
                <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
              </div>
              <p className="mt-3 text-sm font-medium text-fuchsia-200">{quote}</p>
              <p className="mt-2 text-sm leading-6 text-neutral-300">{description}</p>
            </section>
          ))}
        </div>

        <section
          aria-labelledby="about-ludo-radar-comparison"
          className="mt-8 grid items-center gap-6 rounded-2xl border border-fuchsia-400/25 bg-linear-to-br from-fuchsia-950/60 to-neutral-950 p-5 sm:mt-10 sm:p-8 lg:grid-cols-2 lg:gap-10"
        >
          <div>
            <h2 id="about-ludo-radar-comparison" className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Compara y encuentra
            </h2>
            <p className="mt-2 font-medium text-fuchsia-200">«¡Lo quiero ya!»</p>
            <p className="mt-3 max-w-xl text-sm leading-6 text-neutral-300 sm:text-base sm:leading-7">
              Ludo Radar es un comparador de precios de juegos de mesa en México. En la ficha del juego puedes ver qué tiendas especializadas
              lo ofrecen y consultar el precio y la disponibilidad de cada oferta.
              Abre la oferta que te interese y confirma el precio final y el envío al comprar directamente en la tienda.
            </p>
            <p className="mt-4 text-sm font-semibold text-white">Menos tiempo buscando. Más tiempo jugando.</p>
          </div>

          <dl className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-fuchsia-400/20 bg-neutral-950/75 p-3 sm:p-5">
              <dt className="order-2 text-sm leading-snug text-neutral-300">
                {trackedStoreCount === undefined ? "Tiendas activas registradas en México" : "Tiendas de México en seguimiento"}
              </dt>
              <dd className="text-2xl font-bold tracking-tight text-fuchsia-200 tabular-nums sm:text-4xl">
                {trackedStoreCount === undefined ? "80+" : formatCount.format(trackedStoreCount)}
              </dd>
            </div>
            <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-fuchsia-400/20 bg-neutral-950/75 p-3 sm:p-5">
              <dt className="order-2 text-sm leading-snug text-neutral-300">Productos en el catálogo</dt>
              <dd className="text-2xl font-bold tracking-tight text-fuchsia-200 tabular-nums sm:text-4xl">
                {catalogProductCount === undefined ? "≈11,000" : formatCount.format(catalogProductCount)}
              </dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="about-ludo-radar-mission" className="mt-8 border-t border-white/10 pt-6 sm:mt-10 sm:pt-8">
          <h2 id="about-ludo-radar-mission" className="text-2xl font-semibold tracking-tight">Nuestra misión</h2>
          <p className="mt-3 max-w-3xl leading-7 text-neutral-300">
            Nuestra misión es hacer que el mundo de los juegos de mesa sea más accesible, conectando a jugadores, nuevos aficionados y tiendas
            especializadas, y contribuyendo al crecimiento de la comunidad lúdica en México.
          </p>
          <p className="mt-4 font-semibold text-fuchsia-200">Ludo Radar. Tu próxima gran aventura comienza alrededor de una mesa.</p>
        </section>
      </main>
    </div>
  );
}
