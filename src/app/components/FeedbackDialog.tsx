import { ArrowLeft, ChevronRight, Flag, Lightbulb, MessageCircle, MessageSquareHeart } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { submitContactForm } from "../api/catalog";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Label } from "./ui/label";

export type FeedbackGame = { id: number; name: string };

const FEEDBACK_REQUEST_TIMEOUT_MS = 15_000;
const FEEDBACK_CONFIRMATION_DURATION_MS = 5_000;

const feedbackOptions = [
  {
    email: "correccion@ludoradar.mx",
    title: "Reportar información incorrecta",
    subtitle: "Datos de juegos, precios, tiendas o enlaces.",
    starter: (game?: FeedbackGame) => game
      ? `Encontré el siguiente error sobre el juego «${game.name}» (ID ${game.id}):\n`
      : "La información que encontré incorrecta es:\n",
    icon: Flag,
  },
  {
    email: "sugerencia@ludoradar.mx",
    title: "Sugerir una funcionalidad",
    subtitle: "Comparte tus ideas para mejorar la plataforma.",
    starter: () => "Me gustaría que Ludo Radar ",
    icon: Lightbulb,
  },
  {
    email: "comentario@ludoradar.mx",
    title: "Enviar un comentario",
    subtitle: "Cuéntanos tu experiencia con Ludo Radar.",
    starter: () => "Quiero compartir que ",
    icon: MessageCircle,
  },
];

type FeedbackOption = (typeof feedbackOptions)[number];
type FeedbackSelection = { option: FeedbackOption; starter: string };
type FeedbackStatus = "idle" | "empty" | "submitting" | "failed" | "success";

export function FeedbackDialog({ game }: { game?: FeedbackGame }) {
  const [isOpen, setIsOpen] = useState(false);
  const [selection, setSelection] = useState<FeedbackSelection | null>(null);
  const [status, setStatus] = useState<FeedbackStatus>("idle");
  const contentRef = useRef<HTMLDivElement>(null);
  const returnFocusTo = useRef<FeedbackOption>();
  const isSubmitting = status === "submitting";
  const showConfirmation = status === "success";

  useEffect(() => {
    if (!isOpen || !showConfirmation) return;
    contentRef.current?.focus();
    const timeout = setTimeout(() => setIsOpen(false), FEEDBACK_CONFIRMATION_DURATION_MS);
    return () => clearTimeout(timeout);
  }, [isOpen, showConfirmation]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open && isSubmitting) return;
      if (open) {
        returnFocusTo.current = undefined;
        setSelection(null);
        setStatus("idle");
      }
      setIsOpen(open);
    }}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="fixed right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-fuchsia-300/35 bg-neutral-900 p-2 text-sm font-semibold text-neutral-100 shadow-lg transition-colors hover:border-fuchsia-300 hover:bg-neutral-800 sm:px-4"
        >
          <MessageSquareHeart className="size-5 text-fuchsia-300 sm:size-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Ayúdanos a mejorar</span>
        </button>
      </DialogTrigger>
      <DialogContent
        ref={contentRef}
        closeDisabled={isSubmitting}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border-neutral-700 bg-neutral-950 p-4 text-neutral-100 sm:max-w-lg sm:p-6"
      >
        <DialogHeader className="pr-7 text-left">
          <DialogTitle className="flex items-center gap-2 text-base leading-snug sm:text-lg">
            {!showConfirmation && <MessageSquareHeart className="size-4 shrink-0 translate-y-px text-fuchsia-400" aria-hidden="true" />}
            {showConfirmation ? "Mensaje enviado" : selection?.option.title ?? "Ayúdanos a mejorar"}
          </DialogTitle>
          <DialogDescription className="text-neutral-300">
            {showConfirmation ? "¡Gracias por ayudarnos a mejorar Ludo Radar!"
              : selection?.option.subtitle ?? "¿Encontraste información incorrecta o tienes una idea para mejorar Ludo Radar? ¡Queremos escucharte!"}
          </DialogDescription>
        </DialogHeader>

        {selection ? (
          <FeedbackForm selection={selection} status={status} onStatusChange={setStatus} onBack={() => setSelection(null)} />
        ) : (
          <div className="grid gap-3">
            {feedbackOptions.map((option) => (
              <button
                key={option.email}
                type="button"
                autoFocus={returnFocusTo.current === option}
                className="grid cursor-pointer grid-cols-[1rem_minmax(0,1fr)_1rem] items-center gap-x-2.5 rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-left transition-colors hover:border-fuchsia-500 hover:bg-neutral-800/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-400"
                onClick={() => {
                  returnFocusTo.current = option;
                  setStatus("idle");
                  setSelection({ option, starter: option.starter(game) });
                }}
              >
                <option.icon className="size-4 translate-y-px text-neutral-300" aria-hidden="true" />
                <span className="text-sm leading-snug font-semibold sm:text-base">{option.title}</span>
                <ChevronRight className="size-4 translate-y-px text-neutral-400" aria-hidden="true" />
                <span className="col-span-3 mt-1.5 text-sm font-normal text-neutral-300">{option.subtitle}</span>
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FeedbackForm({ selection, status, onStatusChange, onBack }: {
  selection: FeedbackSelection;
  status: FeedbackStatus;
  onStatusChange: (status: FeedbackStatus) => void;
  onBack: () => void;
}) {
  const messageId = useId();
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const submissionStarted = useRef(false);
  const [message, setMessage] = useState(selection.starter);
  const isSubmitting = status === "submitting";

  useEffect(() => {
    const field = messageRef.current;
    if (!field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionStarted.current) return;
    if (!message.trim()) {
      onStatusChange("empty");
      messageRef.current?.focus();
      return;
    }

    // Guard a second submit event before React renders the pending state.
    submissionStarted.current = true;
    onStatusChange("submitting");
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort(new DOMException("Feedback request timed out", "TimeoutError"));
    }, FEEDBACK_REQUEST_TIMEOUT_MS);
    try {
      await submitContactForm({ name: "Ludo Radar", email: selection.option.email, message }, controller.signal);
      onStatusChange("success");
    } catch {
      submissionStarted.current = false;
      onStatusChange("failed");
    } finally {
      clearTimeout(timeout);
    }
  }

  if (status === "success") return null;

  return (
    <form className="grid gap-3" onSubmit={handleSubmit}>
      <div className="grid gap-2">
        <Label htmlFor={messageId}>Mensaje</Label>
        <textarea
          ref={messageRef}
          id={messageId}
          name="message"
          rows={5}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            if (status === "empty") onStatusChange("idle");
          }}
          readOnly={isSubmitting}
          aria-invalid={status === "empty"}
          className="w-full resize-y rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-base text-neutral-100 focus-visible:outline-2 focus-visible:outline-fuchsia-400"
        />
      </div>
      {status === "empty" && (
        <p role="alert" className="text-sm text-red-300">Escribe un mensaje antes de enviarlo.</p>
      )}
      {status === "failed" && (
        <p role="alert" className="text-sm text-red-300">No pudimos enviar el mensaje. Intenta de nuevo.</p>
      )}
      <DialogFooter className="flex-row justify-between sm:justify-between">
        <Button type="button" variant="ghost" onClick={onBack} disabled={isSubmitting} className="cursor-pointer text-neutral-300 hover:bg-neutral-800 hover:text-white focus-visible:ring-fuchsia-400/70">
          <ArrowLeft aria-hidden="true" />
          Volver
        </Button>
        <Button type="submit" disabled={isSubmitting} className="cursor-pointer bg-fuchsia-700 text-white hover:bg-fuchsia-600 focus-visible:ring-fuchsia-400/70">
          {isSubmitting ? "Enviando…" : "Enviar"}
        </Button>
      </DialogFooter>
    </form>
  );
}
