import { useCreateBulletMutation } from "../api/bulletsQueries";
import { ApiError } from "@/shared/api";
import { todayIsoDate, tomorrowIsoDate } from "@/shared/lib";
import { BulletEditor } from "./BulletEditor";

type BulletDestination = "today" | "tomorrow" | "backlog";

interface BulletFormProps {
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  // Куда попадёт запись: «сегодня» и «завтра» — дата дня, «предстоящее» — без даты (бэклог).
  destination?: BulletDestination;
}

function scheduledDateForCreate(destination: BulletDestination): string | null {
  switch (destination) {
    case "today":
      return todayIsoDate();
    case "tomorrow":
      return tomorrowIsoDate();
    case "backlog":
      return null;
  }
}

// expanded задаёт страница: открыта может быть только одна карточка — создания или правки.
export function BulletForm({ expanded, onExpandedChange, destination = "today" }: BulletFormProps) {
  const createMutation = useCreateBulletMutation();
  const submitting = createMutation.isPending;

  if (!expanded) {
    return (
      <button type="button" className="scribble-trigger" onClick={() => onExpandedChange(true)}>
        <span className="scribble-trigger__mark">+</span>
        Добавить запись
      </button>
    );
  }

  return (
    <BulletEditor
      placeholder="записать новое…"
      inputLabel="Название новой записи"
      submitLabel="Добавить запись"
      submitting={submitting}
      resetOnSubmit
      errorMessage={(err) => (err instanceof ApiError ? err.message : "не удалось создать запись")}
      onSubmit={async (content, kind) => {
        await createMutation.mutateAsync({
          content,
          kind,
          scheduledDate: scheduledDateForCreate(destination),
        });
      }}
      onCancel={() => onExpandedChange(false)}
    />
  );
}
