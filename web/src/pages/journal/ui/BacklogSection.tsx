import type { Bullet, BulletEdit, MigrateTarget } from "../model/bullet";
import { BulletForm } from "./BulletForm";
import { BulletList } from "./BulletList";
import { isNewBullet, newBulletId, type OpenEditor } from "./openEditor";

const MIGRATE_TARGETS: MigrateTarget[] = ["today", "tomorrow"];
const FORM_ID = newBulletId("backlog");

interface BacklogSectionProps {
  bullets: Bullet[];
  onComplete: (bullet: Bullet) => void;
  onMigrate: (bullet: Bullet, target: MigrateTarget) => void;
  onCancel: (bullet: Bullet) => void;
  onEdit: (bullet: Bullet, edit: BulletEdit) => void;
  onDelete: (bullet: Bullet) => void;
  openEditor: OpenEditor;
  onOpenEditorChange: (editor: OpenEditor) => void;
  animationDelay: number;
}

// Бессрочный список «предстоящее» (Future Log): записи без даты.
export function BacklogSection({
  bullets,
  onComplete,
  onMigrate,
  onCancel,
  onEdit,
  onDelete,
  openEditor,
  onOpenEditorChange,
  animationDelay,
}: BacklogSectionProps) {
  return (
    <section className="day day--future" style={{ animationDelay: `${animationDelay}ms` }}>
      <header className="day__head">
        <span className="day__head-day">предстоящее</span>
      </header>
      <BulletList
        bullets={bullets}
        migrateTargets={MIGRATE_TARGETS}
        allowComplete={false}
        emptyText="пока пусто — отложи что-нибудь на потом"
        onComplete={onComplete}
        onMigrate={onMigrate}
        onCancel={onCancel}
        onEdit={onEdit}
        onDelete={onDelete}
        editingId={isNewBullet(openEditor) ? null : openEditor}
        onEditingChange={onOpenEditorChange}
      />
      <BulletForm
        destination="backlog"
        expanded={openEditor === FORM_ID}
        onExpandedChange={(expanded) => onOpenEditorChange(expanded ? FORM_ID : null)}
      />
    </section>
  );
}
