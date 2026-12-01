// Какая карточка записи открыта на странице: форма создания, правка записи (её id) или никакая.
// Одна на всю страницу — открытие новой закрывает прежнюю.
export const NEW_BULLET = "new";

export type OpenEditor = typeof NEW_BULLET | string | null;
