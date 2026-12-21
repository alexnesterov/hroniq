// Какая карточка записи открыта на странице: форма создания, правка записи (её id) или никакая.
// Одна на всю страницу — открытие новой закрывает прежнюю.
export const NEW_BULLET = "new";

export type OpenEditor = typeof NEW_BULLET | string | null;

// у формы создания каждой зоны свой id, чтобы на одной странице («завтра» и «предстоящее»)
// раскрывалась только одна карточка
export function newBulletId(zone: string): string {
  return `${NEW_BULLET}:${zone}`;
}

export function isNewBullet(editor: OpenEditor): boolean {
  return editor !== null && (editor === NEW_BULLET || editor.startsWith(`${NEW_BULLET}:`));
}
