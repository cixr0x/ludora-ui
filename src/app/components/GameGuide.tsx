import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { fetchGuide, guideSearchParams, type GuideAnswers, type GuideResult } from "../api/catalog";
import { mapApiItemToSearchResult } from "../data/catalog";
import { RADAR_PATH } from "../utils/discoveryRoutes";
import { formatStorePrice } from "../utils/priceFormat.js";
import { DISCOVERY_RESULT_LIST_CLASS, SearchResultCard } from "./SearchResultCard";

export const GUIDE_PATH = RADAR_PATH + "&tool=brujula";
const playerCounts = ["1", "2", "3", "4", "5", "6+"] as const;
const durations = {
  any: "Sin límite de tiempo", "15": "Hasta 15 minutos", "30": "Hasta 30 minutos", "45": "Hasta 45 minutos",
  "60": "Hasta una hora", "90": "Hasta hora y media", "120": "Hasta dos horas", "180": "Hasta tres horas",
};
const levels = {
  any: "Sin preferencia", light: "Reglas sencillas", medium: "Algo de estrategia", heavy: "Un reto de estrategia",
};
const styles = {
  any: "Sin preferencia", cooperative: "Jugar juntos", competitive: "Competir entre sí",
  teams: "Jugar por equipos", negotiation: "Negociar",
};
const moods = {
  any: "Sin preferencia", party: "Fiesta y risas", mystery: "Misterio", strategy: "Estrategia y combos",
  storytelling: "Contar historias", calm: "Una partida tranquila",
};
const readingLevels = {
  any: "Sin preferencia", none: "Sin texto necesario", little: "Poco texto", moderate: "Algo de texto",
};
const interactions = {
  any: "Sin preferencia", direct: "Interacción directa", indirect: "Interacción a través del tablero",
};
const optionalDefaults = { age: "any", reading: "any", budget: "any", interaction: "any" };
const defaults: GuideAnswers = { players: "2", minutes: "any", complexity: "any", style: "any", mood: "any", ...optionalDefaults };
const fieldClass = "mt-2 block min-h-11 w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-white";
const textLink = "inline-flex min-h-10 items-center gap-2 text-sm text-fuchsia-300 hover:underline";
const primary = "min-h-11 rounded-lg bg-fuchsia-500 px-4 py-2 font-medium text-white hover:bg-fuchsia-400";

const groupSteps = ["players", "minutes", "complexity", "style", "mood"] as const;
type CoreStep = (typeof groupSteps)[number];
type Step = CoreStep | "details";
const questions = {
  players: "¿Cuántas personas van a jugar?",
  minutes: "¿Cuánto tiempo tienen?",
  complexity: "¿Qué tipo de estrategia y reglas prefieren?",
  style: "¿Cómo quieren jugar?",
  mood: "¿Qué ambiente buscan?",
};
const choices = { minutes: durations, complexity: levels, style: styles, mood: moods };

function guidePath(answers: GuideAnswers, view?: "results" | "mood" | "details") {
  const params = guideSearchParams(answers);
  if (view === "results") params.set("ver", "resultados");
  if (view === "mood") params.set("paso", "ambiente");
  if (view === "details") params.set("paso", "detalles");
  return GUIDE_PATH + "&" + params;
}

function readAnswers(params: URLSearchParams): GuideAnswers {
  return {
    players: params.get("players") ?? defaults.players,
    minutes: params.get("minutes") ?? defaults.minutes,
    complexity: params.get("complexity") ?? defaults.complexity,
    style: params.get("style") ?? defaults.style,
    mood: params.get("mood") ?? defaults.mood,
    age: params.get("age") ?? defaults.age,
    reading: params.get("reading") ?? defaults.reading,
    budget: params.get("budget") ?? defaults.budget,
    interaction: params.get("interaction") ?? defaults.interaction,
  };
}

function validOptionalInteger(value: string, max: number) {
  return value === "any" || (/^[1-9]\d{0,6}$/.test(value) && Number(value) <= max);
}

function AnswersForm({ initial, initialStep }: { initial: GuideAnswers; initialStep: Step }) {
  const [answers, setAnswers] = useState(initial);
  const [step, setStep] = useState(initialStep);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const navigate = useNavigate();
  const playerChoice = Number(answers.players) >= 6 ? "6+" : answers.players;
  const steps: readonly CoreStep[] = answers.players === "1" ? groupSteps.filter(value => value !== "style") : groupSteps;
  const index = step === "details" ? -1 : steps.indexOf(step);
  const change = (name: keyof GuideAnswers, value: string) => {
    setAnswers(current => ({ ...current, [name]: value }));
  };

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  async function showResults(next: GuideAnswers) {
    await navigate(guidePath(next, step === "details" ? "details" : "mood"), { replace: true });
    navigate(guidePath(next, "results"));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === "details" || step === "mood") {
      void showResults(answers);
      return;
    }
    if (step === "players") {
      setAnswers(current => ({ ...current, players: playerChoice, style: playerChoice === "1" ? "any" : current.style }));
    }
    setStep(steps[index + 1]);
  }

  const select = (name: keyof GuideAnswers, options: Record<string, string>, id: string) => (
    <select id={id} className={fieldClass} value={answers[name]} onChange={event => change(name, event.target.value)}>
      <option value="any">{options.any}</option>
      {Object.entries(options).filter(([value]) => value !== "any" && (value !== "negotiation" || answers.style === value))
        .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  );

  return <>
    <h1 className="mt-3 text-3xl font-bold">Partida a la medida</h1>
    <p className="mt-2 text-neutral-300">Cuéntanos cómo será la próxima partida y te sugeriremos hasta tres juegos.</p>
    <form onSubmit={submit} className="mt-6 max-w-xl space-y-4">
      {step === "details" ? <>
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold">Detalles opcionales</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-neutral-300">Edad de la persona más joven, si juegan niñas o niños
            <input className={fieldClass} type="number" inputMode="numeric" min={1} max={99}
              value={answers.age === "any" ? "" : answers.age}
              onChange={event => change("age", event.target.value === "" ? "any" : String(Number(event.target.value)))} />
          </label>
          <div>
            <label htmlFor="guide-reading" className="text-sm text-neutral-300">¿Cuánto texto en el juego está bien?</label>
            {select("reading", readingLevels, "guide-reading")}
          </div>
          <label className="text-sm text-neutral-300">Presupuesto máximo en pesos mexicanos
            <input className={fieldClass} type="number" inputMode="numeric" min={1} max={1000000}
              value={answers.budget === "any" ? "" : answers.budget}
              onChange={event => change("budget", event.target.value === "" ? "any" : String(Number(event.target.value)))} />
          </label>
          <div>
            <label htmlFor="guide-interaction" className="text-sm text-neutral-300">¿Cómo prefieren interactuar?</label>
            {select("interaction", interactions, "guide-interaction")}
          </div>
        </div>
      </> : <>
        <p className="text-sm text-neutral-400">Pregunta {index + 1} de {steps.length}</p>
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold">
          <label htmlFor="guide-answer">{questions[step]}</label>
        </h2>
        {step === "players"
          ? <select id="guide-answer" className={fieldClass} value={playerChoice} onChange={event => change("players", event.target.value)}>
              {playerCounts.map(count => <option key={count} value={count}>{count} {count === "1" ? "persona" : "personas"}</option>)}
            </select>
          : select(step, choices[step], "guide-answer")}
      </>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" className={primary}>{step === "mood" || step === "details" ? "Encontrar juegos" : "Siguiente"}</button>
        {step === "mood" && <button type="button" className={textLink} onClick={() => setStep("details")}>Añadir detalles opcionales</button>}
        {step === "details" && <button type="button" className={textLink} onClick={() => void showResults({ ...answers, ...optionalDefaults })}>Omitir detalles</button>}
        {step !== "players" && <button type="button" className={textLink} onClick={() => setStep(step === "details" ? "mood" : steps[index - 1])}>Atrás</button>}
      </div>
    </form>
  </>;
}

function GuideResults({ answers }: { answers: GuideAnswers }) {
  const [games, setGames] = useState<GuideResult[]>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { players, minutes, complexity, style, mood, age, reading, budget, interaction } = answers;
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    fetchGuide(answers, controller.signal)
      .then(items => { if (!controller.signal.aborted) setGames(items); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [answers, attempt]);

  const summary = [players === "6+" ? "6 o más personas" : players + (players === "1" ? " persona" : " personas")];
  if (minutes !== "any") summary.push("hasta " + minutes + " minutos");
  if (complexity !== "any") summary.push(levels[complexity as keyof typeof levels]);
  if (style !== "any") summary.push(styles[style as keyof typeof styles]);
  if (mood !== "any") summary.push(moods[mood as keyof typeof moods]);
  if (age !== "any") summary.push("edad mínima del grupo: " + age + " años");
  if (reading !== "any") summary.push(readingLevels[reading as keyof typeof readingLevels]);
  if (budget !== "any") summary.push("hasta " + formatStorePrice(budget) + " MXN");
  if (interaction !== "any") summary.push(interactions[interaction as keyof typeof interactions]);
  return <>
    <h1 ref={headingRef} tabIndex={-1} className="mt-3 text-3xl font-bold">Juegos para tu mesa</h1>
    <div className="mb-5 mt-2 flex flex-wrap items-center justify-between gap-2">
      <p className="text-neutral-300">{summary.join(" · ")}</p>
      <div className="flex flex-wrap gap-x-4">
        <Link className={textLink} to={guidePath(answers)}>Cambiar respuestas</Link>
        <Link className={textLink} to={guidePath(answers, "details")}>Ajustar detalles opcionales</Link>
      </div>
    </div>
    {error ? <div role="alert">No pudimos consultar las sugerencias. <button type="button" className={textLink} onClick={() => setAttempt(i => i + 1)}>Reintentar</button></div>
      : !games ? <p role="status">Buscando juegos…</p>
      : !games.length ? <p className="text-neutral-300">No encontramos juegos que cumplan todas tus preferencias. Puedes cambiar las respuestas para ampliar la búsqueda.</p>
      : <div className={DISCOVERY_RESULT_LIST_CLASS}>{games.map(item => {
        const game = mapApiItemToSearchResult(item);
        const reasons = [];
        if (item.min_players && item.max_players) {
          if (players === "6+") {
            const minimum = Math.max(6, item.min_players);
            const maximum = item.max_players;
            if (minimum <= maximum) reasons.push(`Admite ${minimum === maximum ? maximum : `${minimum}–${maximum}`} jugadores`);
          } else {
            reasons.push("Admite " + players + (players === "1" ? " persona" : " personas") +
              " (" + item.min_players + "–" + item.max_players + " jugadores)");
          }
        }
        if (minutes !== "any" && item.max_minutes) reasons.push("Hasta " + item.max_minutes + " min");
        if (complexity !== "any" && item.complexity) {
          reasons.push("Complejidad " + Number(item.complexity).toLocaleString("es-MX", { maximumFractionDigits: 2 }) + "/5");
        }
        if (item.matched_style) reasons.push(style === "competitive" ? "Mecánica: " + item.matched_style : item.matched_style);
        if (item.matched_mood) reasons.push("Ambiente: " + item.matched_mood);
        if (age !== "any" && item.min_age) reasons.push("Edad recomendada: " + item.min_age + "+");
        if (reading !== "any" && item.language_dependence) {
          const label = [null, readingLevels.none, readingLevels.little, readingLevels.moderate][item.language_dependence];
          if (label) reasons.push(label);
        }
        if (budget !== "any" && Number(item.minimum_price_mxn) > 0) {
          reasons.push("Oferta desde " + formatStorePrice(item.minimum_price_mxn) + " MXN");
        }
        if (item.matched_interaction) reasons.push("Interacción: " + item.matched_interaction);
        return <SearchResultCard key={game.id} game={game} description={game.shortDescription} variant="discovery">
          {reasons.length > 0 && <p className="mt-2 text-sm text-neutral-300">{reasons.join(" · ")}</p>}
        </SearchResultCard>;
      })}</div>}
  </>;
}

export function GameGuide() {
  const [params] = useSearchParams();
  const answers = useMemo(() => readAnswers(params), [params]);
  const valid = (answers.players === "6+" || /^[1-9]\d?$/.test(answers.players)) && Object.hasOwn(durations, answers.minutes) &&
    Object.hasOwn(levels, answers.complexity) && Object.hasOwn(styles, answers.style) && Object.hasOwn(moods, answers.mood) &&
    validOptionalInteger(answers.age, 99) && validOptionalInteger(answers.budget, 1_000_000) &&
    Object.hasOwn(readingLevels, answers.reading) && Object.hasOwn(interactions, answers.interaction);
  const initialStep = params.get("paso") === "detalles" ? "details" : params.get("paso") === "ambiente" ? "mood" : "players";
  return <>
    <Link className={textLink} to={RADAR_PATH}><ArrowLeft aria-hidden="true" className="size-4" /> Volver a Ludo Radar</Link>
    {!valid ? <div role="alert">Las respuestas del enlace no son válidas. <Link className={textLink} to={GUIDE_PATH}>Responder de nuevo</Link></div>
      : params.get("ver") === "resultados" ? <GuideResults key={params.toString()} answers={answers} />
      : <AnswersForm key={params.toString()} initial={answers} initialStep={initialStep} />}
  </>;
}
