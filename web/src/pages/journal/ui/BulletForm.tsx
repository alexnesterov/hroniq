import { useCreateBulletMutation } from "../api/bulletsQueries";
import { ApiError } from "@/shared/api";
import { BulletEditor } from "./BulletEditor";

// expanded управляет страница: на ней открыта максимум одна карточка — создания или правки
export function BulletForm({ expanded, onExpandedChange }: { expanded: boolean; onExpandedChange: (expanded: boolean) => void }) {
  const createMutation = useCreateBulletMutation();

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
      submitting={createMutation.isPending}
      resetOnSubmit
      errorMessage={(err) => (err instanceof ApiError ? err.message : "не удалось создать запись")}
      onSubmit={async (content, kind) => {
        await createMutation.mutateAsync({ content, kind });
      }}
      onCancel={() => onExpandedChange(false)}
    />
  );
}
