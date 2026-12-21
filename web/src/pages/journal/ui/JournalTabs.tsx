import { Link } from "@tanstack/react-router";

// Вкладки над лентой журнала: «сегодня» — текущая лента, «завтра» — future log.
export function JournalTabs() {
  return (
    <nav className="journal-tabs" aria-label="Разделы журнала">
      <Link
        to="/today"
        className="journal-tab"
        activeProps={{ className: "journal-tab is-active" }}
        activeOptions={{ exact: true }}
      >
        сегодня
      </Link>
      <Link to="/tomorrow" className="journal-tab" activeProps={{ className: "journal-tab is-active" }}>
        завтра
      </Link>
    </nav>
  );
}
