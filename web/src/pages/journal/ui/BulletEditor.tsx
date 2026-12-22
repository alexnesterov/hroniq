import { useEffect, useRef, useState, type FormEvent } from "react";
import { MAX_CONTENT_LENGTH, type Kind } from "../model/bullet";
import { KIND_LABELS, KIND_MARKS } from "./bulletMarks";

const KINDS: Kind[] = ["KIND_TASK", "KIND_EVENT", "KIND_NOTE"];

interface BulletEditorProps {
  initialContent?: string;
  initialKind?: Kind;
  placeholder?: string;
  inputLabel: string;
  submitLabel: string;
  submitting?: boolean;
  // После успешной отправки вернуть поля к начальным значениям (форма создания остаётся открытой).
  resetOnSubmit?: boolean;
  errorMessage: (err: unknown) => string;
  onSubmit: (content: string, kind: Kind) => void | Promise<void>;
  onCancel: () => void;
}

// Карточка записи: строка текста, выбор типа и кнопки «отменить»/«отправить».
// Одна карточка для создания (BulletForm) и правки строки (BulletList).
export function BulletEditor({
  initialContent = "",
  initialKind = "KIND_TASK",
  placeholder,
  inputLabel,
  submitLabel,
  submitting = false,
  resetOnSubmit = false,
  errorMessage,
  onSubmit,
  onCancel,
}: BulletEditorProps) {
  const [title, setTitle] = useState(initialContent);
  const [kind, setKind] = useState<Kind>(initialKind);
  const [typeOpen, setTypeOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Растёт после каждой успешной отправки: локальная мутация завершается в микротасках,
  // submitting не успевает отрендериться, и эффект фокуса сам не перезапустится.
  const [submittedTick, setSubmittedTick] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const typeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!typeOpen) return;

    function onPointerDown(e: PointerEvent) {
      if (typeRef.current && !typeRef.current.contains(e.target as Node)) {
        setTypeOpen(false);
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setTypeOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [typeOpen]);

  // Фокус при открытии и после отправки (пока идёт запрос, поле выключено).
  useEffect(() => {
    if (submitting) return;
    inputRef.current?.focus();
  }, [submitting, submittedTick]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const content = title.trim();
    if (content.length === 0) {
      setError("нужно название");
      return;
    }

    try {
      await onSubmit(content, kind);
      if (resetOnSubmit) {
        setTitle(initialContent);
        setKind(initialKind);
        setSubmittedTick((n) => n + 1);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const CurrentKindMark = KIND_MARKS[kind];

  return (
    <form
      className={`scribble-card ${typeOpen ? "scribble-card--type-open" : ""}`}
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !typeOpen) onCancel();
      }}
    >
      <input
        ref={inputRef}
        className="scribble-card__input"
        type="text"
        placeholder={placeholder}
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          if (error) setError(null);
        }}
        maxLength={MAX_CONTENT_LENGTH}
        disabled={submitting}
        aria-label={inputLabel}
      />
      <div className="scribble-card__footer">
        <div className="scribble-card__type" ref={typeRef}>
          <button
            type="button"
            className="scribble-card__type-trigger"
            onClick={() => setTypeOpen((v) => !v)}
            disabled={submitting}
            aria-haspopup="listbox"
            aria-expanded={typeOpen}
            aria-label={`Тип записи: ${KIND_LABELS[kind]}`}
          >
            <span className="scribble-card__type-mark">
              <CurrentKindMark />
            </span>
            {KIND_LABELS[kind]}
          </button>
          {typeOpen && (
            <ul className="scribble__type-menu" role="listbox" aria-label="Тип записи">
              {KINDS.map((t) => {
                const OptionMark = KIND_MARKS[t];
                return (
                  <li
                    key={t}
                    role="option"
                    aria-selected={t === kind}
                    className={`scribble__type-option ${t === kind ? "scribble__type-option--selected" : ""}`}
                    onClick={() => {
                      setKind(t);
                      setTypeOpen(false);
                      inputRef.current?.focus();
                    }}
                  >
                    <span className="scribble__type-option-mark">
                      <OptionMark />
                    </span>
                    <span className="scribble__type-option-label">{KIND_LABELS[t]}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="scribble-card__actions">
          <button type="button" className="scribble-card__cancel" onClick={onCancel} aria-label="Отменить" data-tooltip="Отменить">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            className="scribble-card__submit"
            type="submit"
            disabled={submitting || title.trim().length === 0}
            aria-label={submitLabel}
            data-tooltip={submitLabel}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 13V3M8 3L3 8M8 3L13 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
      {error && <span className="scribble-card__error">{error}</span>}
    </form>
  );
}
