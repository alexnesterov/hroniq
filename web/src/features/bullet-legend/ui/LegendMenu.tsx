import { useState } from "react";
import { CompletedMark, EventMark, NoteMark, StrikeLine, TaskMark } from "@/pages/journal/ui/bulletIcons";
import { useFloatingMenu } from "@/shared/lib";
import "./LegendMenu.css";

// Справка по обозначениям журнала в выпадающем меню.
export function LegendMenu() {
  const [open, setOpen] = useState(false);
  const {
    refs: { setReference, setFloating },
    floatingStyles,
  } = useFloatingMenu({
    open,
    onOpenChange: setOpen,
    placement: "bottom-end",
    gap: 8,
  });

  return (
    <>
      <button
        type="button"
        ref={setReference}
        className="legend-menu__toggle"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Обозначения буллетов"
      >
        <svg className="legend-menu__ring" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M15.6 3.6c6.9-.5 12.6 4.5 12.6 11.6 0 7-5.6 12.6-12.6 12.3C9 27.2 4 22 4.1 15.6 4.3 9.3 9.2 4 15.6 3.6z" />
        </svg>
        <span aria-hidden="true">?</span>
      </button>
      {open && (
        <div ref={setFloating} style={floatingStyles} className="legend-menu__menu" role="list">
          <span role="listitem" className="legend-menu__item"><TaskMark /> невыполненная задача</span>
          <span role="listitem" className="legend-menu__item"><CompletedMark /> выполненная задача</span>
          <span role="listitem" className="legend-menu__item"><EventMark /> событие</span>
          <span role="listitem" className="legend-menu__item"><NoteMark /> заметка</span>
          <span role="listitem" className="legend-menu__item legend-menu__cancelled">
            <TaskMark />
            <span>отменённая запись</span>
            <StrikeLine />
          </span>
        </div>
      )}
    </>
  );
}
