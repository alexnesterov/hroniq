interface UndoToastProps {
  onUndo: () => void;
  isRestoring: boolean;
}

// Плашка после удаления: пока она видна, запись можно вернуть. Время показа задаёт
// useDeleteBulletWithUndo — плашка исчезает вместе с его таймером.
export function UndoToast({ onUndo, isRestoring }: UndoToastProps) {
  return (
    <div className="undo-toast" role="status">
      <span>Запись удалена</span>
      <button type="button" className="undo-toast__action" onClick={onUndo} disabled={isRestoring}>
        {isRestoring ? "Восстанавливаем…" : "Вернуть"}
      </button>
    </div>
  );
}
