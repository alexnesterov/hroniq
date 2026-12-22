import { useCreateBulletMutation, useCreateLocalBulletMutation } from "../api/bulletsQueries";
import type { LocalDestination } from "../model/bullet";
import { ApiError } from "@/shared/api";
import { BulletEditor } from "./BulletEditor";

type BulletDestination = "today" | LocalDestination;

interface BulletFormProps {
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  // Куда попадёт запись: «сегодня» — через API, «Завтра» и предстоящее — локально, в кэш прототипа.
  destination?: BulletDestination;
}

// expanded задаёт страница: открыта может быть только одна карточка — создания или правки.
export function BulletForm({ expanded, onExpandedChange, destination = "today" }: BulletFormProps) {
  const createMutation = useCreateBulletMutation();
  const createLocalMutation = useCreateLocalBulletMutation();
  const submitting = destination === "today" ? createMutation.isPending : createLocalMutation.isPending;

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
        if (destination === "today") {
          await createMutation.mutateAsync({ content, kind });
        } else {
          await createLocalMutation.mutateAsync({ content, kind, destination });
        }
      }}
      onCancel={() => onExpandedChange(false)}
    />
  );
}
