// Какая карточка открыта на странице: форма создания, правка записи (её id) или никакая.
// На всю страницу открыта одна карточка: новая закрывает прежнюю.
export const NEW_BULLET = "new";

export type OpenEditor = typeof NEW_BULLET | string | null;

// У формы создания каждой зоны свой id: на одной странице («завтра» и «предстоящее»)
// раскрывается только одна карточка.
export function newBulletId(zone: string): string {
  return `${NEW_BULLET}:${zone}`;
}

export function isNewBullet(editor: OpenEditor): boolean {
  return editor !== null && (editor === NEW_BULLET || editor.startsWith(`${NEW_BULLET}:`));
}
