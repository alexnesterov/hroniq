import type { Bullet, BulletEdit, MigrateTarget } from "../model/bullet";
import { dayMonth, weekday } from "@/shared/lib";
import { BulletForm } from "./BulletForm";
import { BulletList } from "./BulletList";
import { isNewBullet, newBulletId, type OpenEditor } from "./openEditor";

type FormDestination = "today" | "tomorrow";

interface DaySectionProps {
  date: string;
  bullets: Bullet[];
  migrateTargets: MigrateTarget[];
  allowComplete?: boolean;
  // Если задано, под списком показывается форма создания записи в эту зону.
  formDestination?: FormDestination;
  emptyText?: string;
  onComplete: (bullet: Bullet) => void;
  onMigrate: (bullet: Bullet, target: MigrateTarget) => void;
  onCancel: (bullet: Bullet) => void;
  onEdit: (bullet: Bullet, edit: BulletEdit) => void;
  onDelete: (bullet: Bullet) => void;
  openEditor: OpenEditor;
  onOpenEditorChange: (editor: OpenEditor) => void;
  animationDelay: number;
}

export function DaySection({
  date,
  bullets,
  migrateTargets,
  allowComplete = true,
  formDestination,
  emptyText,
  onComplete,
  onMigrate,
  onCancel,
  onEdit,
  onDelete,
  openEditor,
  onOpenEditorChange,
  animationDelay,
}: DaySectionProps) {
  const formId = formDestination ? newBulletId(formDestination) : null;

  return (
    <section className="day" style={{ animationDelay: `${animationDelay}ms` }}>
      <header className="day__head">
        <span className="day__head-day">{dayMonth(date)}</span>
        <span className="day__head-weekday">{weekday(date)}</span>
      </header>
      <BulletList
        bullets={bullets}
        migrateTargets={migrateTargets}
        allowComplete={allowComplete}
        emptyText={emptyText}
        onComplete={onComplete}
        onMigrate={onMigrate}
        onCancel={onCancel}
        onEdit={onEdit}
        onDelete={onDelete}
        editingId={isNewBullet(openEditor) ? null : openEditor}
        onEditingChange={onOpenEditorChange}
      />
      {formDestination && formId && (
        <BulletForm
          destination={formDestination}
          expanded={openEditor === formId}
          onExpandedChange={(expanded) => onOpenEditorChange(expanded ? formId : null)}
        />
      )}
    </section>
  );
}
