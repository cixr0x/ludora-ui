import { ArrowLeft, ArrowRight, Search, SlidersHorizontal, Store, Tags } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { SiteHeader } from "../components/SiteHeader";

const guideSteps = [
  {
    icon: SlidersHorizontal,
    title: "Explora el catálogo",
    description: "Busca por nombre o filtra por número de jugadores, duración, complejidad, categoría y mecánica. Usamos la ficha de BoardGameGeek como referencia cuando existe y mantenemos fichas propias para los productos que no tienen una.",
  },
  {
    icon: Tags,
    title: "Compara precios y disponibilidad",
    description: "Abre la ficha de un juego para comparar las ofertas de tiendas mexicanas y consultar cuáles lo tienen disponible.",
  },
  {
    icon: Store,
    title: "Compra directamente en la tienda",
    description: "Abre la oferta que te interese. En el sitio de la tienda puedes confirmar el precio final, revisar las opciones de envío y completar tu compra.",
  },
];

export function AboutLudoRadar() {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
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
            <p className="mt-4 max-w-xl leading-7 text-neutral-300 max-[359px]:leading-6 sm:text-lg">
              Ludo Radar es una base de datos de juegos de mesa, una herramienta para descubrir qué jugar y un comparador
              de precios y disponibilidad en tiendas de México.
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
            <p className="mt-3 text-sm leading-6 text-neutral-300">
              El catálogo reúne <strong className="font-semibold text-white">alrededor de 11,000 productos</strong> y
              tenemos registradas <strong className="font-semibold text-white">89 tiendas activas</strong>.
            </p>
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

        <section aria-labelledby="about-ludo-radar-guide" className="mt-9 sm:mt-12">
          <h2 id="about-ludo-radar-guide" className="text-2xl font-semibold tracking-tight">
            Cómo usar Ludo Radar
          </h2>
          <ul className="mt-4 grid divide-y divide-white/10 border-y border-white/10 md:grid-cols-3 md:divide-x md:divide-y-0">
            {guideSteps.map(({ icon: Icon, title, description }) => (
              <li key={title} className="py-5 md:px-6 md:py-6 md:first:pl-0 md:last:pr-0">
                <Icon aria-hidden="true" className="size-5 text-fuchsia-300" />
                <h3 className="mt-3 text-base font-semibold">{title}</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-neutral-300">{description}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
