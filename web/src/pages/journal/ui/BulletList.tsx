import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import type { Bullet, BulletEdit, MigrateTarget } from "../model/bullet";
import { BulletEditor } from "./BulletEditor";
import { MIGRATE_GROUP_LABEL, MIGRATE_TARGET_LABELS, SIGNIFIER_MARKS, KIND_MARKS } from "./bulletMarks";
import { StrikeLine } from "./bulletIcons";
import { features } from "@/shared/config";
import { linkifyText } from "@/shared/lib";

function MoreIcon() {
  return (
    <svg className="log-line__menu-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="3" cy="8" r="1.3" />
      <circle cx="8" cy="8" r="1.3" />
      <circle cx="13" cy="8" r="1.3" />
    </svg>
  );
}

type LineAction =
  | { key: string; label: string; onSelect: () => void; danger?: boolean; nested?: boolean }
  | { key: string; label: string; heading: true };

interface LineStrike {
  left: number;
  top: number;
  width: number;
}

// Открытые и выполненные строки: знак (иконка или кнопка выполнения) и текст.
// Знак — обычный flex-сосед текста; align-items: flex-start в .log-line__entry
// прижимает его к верху строки, то есть к первой строке текста, сколько бы
// строк ни было. Измерять ничего не нужно.
function OpenEntry({
  content,
  Mark,
  interactive,
  onMarkClick,
  markAriaLabel,
}: {
  content: string;
  Mark: () => ReactElement;
  interactive: boolean;
  onMarkClick?: () => void;
  markAriaLabel?: string;
}) {
  return (
    <span className="log-line__entry">
      {interactive ? (
        <button type="button" className="log-line__mark" onClick={onMarkClick} aria-label={markAriaLabel}>
          <Mark />
        </button>
      ) : (
        <span className="log-line__mark" aria-hidden="true">
          <Mark />
        </span>
      )}
      <span className="log-line__title">{linkifyText(content)}</span>
    </span>
  );
}

// В отменённых строках нужно зачеркнуть каждую строку заголовка: одна
// абсолютно спозиционированная линия не повторяет переносы текста. Поэтому,
// в отличие от OpenEntry, здесь приходится измерять строки текста через
// Range.getClientRects().
function CancelledEntry({ content, KindMark }: { content: string; KindMark: () => ReactElement }) {
  const entryRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [strikes, setStrikes] = useState<LineStrike[]>([]);

  useLayoutEffect(() => {
    const entry = entryRef.current;
    const text = textRef.current;
    if (!entry || !text) return;

    function measure() {
      if (!entry || !text) return;
      const entryRect = entry.getBoundingClientRect();

      const range = document.createRange();
      range.selectNodeContents(text);
      const lineRects = Array.from(range.getClientRects());
      if (lineRects.length === 0) return;

      setStrikes(
        lineRects.map((rect, i) => {
          // Первая линия идёт от знака; продолжения — от начала текста.
          const left = i === 0 ? 0 : rect.left - entryRect.left;
          const right = rect.right - entryRect.left;
          return {
            left: left - 3,
            top: rect.top - entryRect.top + rect.height / 2,
            width: right - left + 6,
          };
        }),
      );
    }

    measure();
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(entry);
    return () => {
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, [content]);

  return (
    <span className="log-line__entry" ref={entryRef}>
      <span className="log-line__mark" aria-hidden="true">
        <KindMark />
      </span>
      <span className="log-line__title" ref={textRef}>
        {linkifyText(content)}
      </span>
      {strikes.map((strike, i) => (
        <StrikeLine key={i} style={{ left: strike.left, top: strike.top, width: strike.width }} />
      ))}
    </span>
  );
}

interface BulletListProps {
  bullets: Bullet[];
  migrateTargets: MigrateTarget[];
  // В «Завтра» и бэклоге завершать задачи нельзя: сначала запись переносят в «сегодня».
  allowComplete?: boolean;
  emptyText?: string;
  onComplete: (bullet: Bullet) => void;
  onMigrate: (bullet: Bullet, target: MigrateTarget) => void;
  onCancel: (bullet: Bullet) => void;
  onEdit: (bullet: Bullet, edit: BulletEdit) => void;
  onDelete: (bullet: Bullet) => void;
  // id записи в правке. Управляет страница: так открыта только одна карточка.
  editingId: string | null;
  onEditingChange: (id: string | null) => void;
}

export function BulletList({
  bullets,
  migrateTargets,
  allowComplete = true,
  emptyText = "новый день — с чего начнёшь?",
  onComplete,
  onMigrate,
  onCancel,
  onEdit,
  onDelete,
  editingId,
  onEditingChange,
}: BulletListProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openId) return;

    function onPointerDown(e: PointerEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpenId(null);
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenId(null);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openId]);

  if (bullets.length === 0) {
    return <p className="log-state log-state--empty">{emptyText}</p>;
  }

  return (
    <ul className="log-lines">
      {bullets.map((bullet) => {
        // Приглушаем только отменённые строки — под их зачёркиванием. Выполненные
        // остаются полным цветом: крестик сам говорит, что дело сделано.
        const cancelled = bullet.signifier === "SIGNIFIER_CANCELLED";
        const isOpen = bullet.signifier === "SIGNIFIER_OPEN";
        const canComplete = allowComplete && bullet.kind === "KIND_TASK" && isOpen;
        const showMigrate = isOpen && migrateTargets.length > 0;
        const canCancel = isOpen;
        const pickerOpen = openId === bullet.id;
        const ClosedMark = SIGNIFIER_MARKS[bullet.signifier];
        const KindMark = KIND_MARKS[bullet.kind];

        const editing = editingId === bullet.id;

        const actions: LineAction[] = [];
        // Изменять можно только открытую запись: выполненная и отменённая — уже история.
        if (features.bulletEdit && canCancel) {
          actions.push({ key: "edit", label: "Изменить", onSelect: () => onEditingChange(bullet.id) });
        }
        // Изменить и отменить — прямые действия над записью, перенос — отдельная группа.
        if (canCancel) {
          actions.push({ key: "cancel", label: "Отменить запись", onSelect: () => onCancel(bullet) });
        }
        if (showMigrate) {
          actions.push({ key: "migrate-heading", label: MIGRATE_GROUP_LABEL, heading: true });
          for (const target of migrateTargets) {
            actions.push({
              key: `migrate-${target}`,
              label: MIGRATE_TARGET_LABELS[target],
              nested: true,
              onSelect: () => onMigrate(bullet, target),
            });
          }
        }
        actions.push({ key: "delete", label: "Удалить", danger: true, onSelect: () => onDelete(bullet) });

        return (
          <li
            className={`log-line ${cancelled ? "is-cancelled" : ""} ${pickerOpen ? "is-picking" : ""} ${editing ? "is-editing" : ""}`}
            key={bullet.id}
          >
            {editing ? (
              <BulletEditor
                initialContent={bullet.content}
                initialKind={bullet.kind}
                inputLabel="Текст записи"
                submitLabel="Сохранить"
                errorMessage={() => "не удалось изменить запись"}
                onSubmit={(content, kind) => {
                  onEditingChange(null);
                  if (content !== bullet.content || kind !== bullet.kind) onEdit(bullet, { content, kind });
                }}
                onCancel={() => onEditingChange(null)}
              />
            ) : cancelled ? (
              <CancelledEntry content={bullet.content} KindMark={KindMark} />
            ) : (
              <OpenEntry
                content={bullet.content}
                Mark={ClosedMark ?? KindMark}
                interactive={canComplete}
                onMarkClick={() => onComplete(bullet)}
                markAriaLabel="Отметить выполненным"
              />
            )}
            {!editing && (
            <div className="log-line__menu" ref={pickerOpen ? pickerRef : undefined}>
              {actions.length > 0 && (
                <button
                  type="button"
                  className="log-line__menu-trigger"
                  onClick={() => setOpenId(pickerOpen ? null : bullet.id)}
                  aria-haspopup="menu"
                  aria-expanded={pickerOpen}
                  aria-label="Действия с записью"
                  title="Действия с записью"
                >
                  <MoreIcon />
                </button>
              )}
              {pickerOpen && (
                <ul className="log-line__menu-list" role="menu" aria-label="Действия с записью">
                  {actions.map((action, i) =>
                    "heading" in action ? (
                      <li key={action.key} role="presentation" className="log-line__menu-heading">
                        {action.label}
                      </li>
                    ) : (
                      <Fragment key={action.key}>
                        {/* Разрушительное действие — отдельной группой под линией. */}
                        {action.danger && i > 0 && <li role="separator" className="log-line__menu-separator" />}
                        <li
                          role="menuitem"
                          className={`log-line__menu-option ${action.nested ? "log-line__menu-option--nested" : ""} ${action.danger ? "log-line__menu-option--danger" : ""}`}
                          onClick={() => {
                            setOpenId(null);
                            action.onSelect();
                          }}
                        >
                          {action.label}
                        </li>
                      </Fragment>
                    ),
                  )}
                </ul>
              )}
            </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
