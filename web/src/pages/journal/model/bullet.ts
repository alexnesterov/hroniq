export type Kind =
  | 'KIND_TASK'
  | 'KIND_EVENT'
  | 'KIND_NOTE';

export type Signifier =
  | 'SIGNIFIER_OPEN'
  | 'SIGNIFIER_COMPLETED'
  | 'SIGNIFIER_CANCELLED';

export type MigrateTarget = 'today' | 'tomorrow' | 'backlog';

// Куда создаётся локальная запись прототипа future log.
export type LocalDestination = 'tomorrow' | 'backlog';

// Совпадает с entity.MaxBulletContentLength в journal.
export const MAX_CONTENT_LENGTH = 200;

export interface Bullet {
  id: string;
  kind: Kind;
  signifier: Signifier;
  content: string;
  // null — запись из бэклога (future log), не привязана к дню.
  scheduledDate: string | null;
  scheduledAt: string;
  createdAt: string;
  updatedAt: string;
  // Создана в UI-прототипе: живёт только в кэше и на сервер не уходит.
  local?: boolean;
}

// Правка открытой записи: текст и тип.
export interface BulletEdit {
  content: string;
  kind: Kind;
}

export interface CreateBulletRequest {
  content: string;
  kind?: Kind;
}

// GET /api/bullets отдаёт плоский список. listBullets в api/bulletsApi.ts группирует
// его по scheduledDate: новые дни первыми, внутри дня — по возрастанию scheduledAt.
export interface BulletDayGroup {
  day: string; // YYYY-MM-DD
  bullets: Bullet[];
}

// Кэш журнала: дни с датой и бэклог (future log) — записи без даты.
export interface BulletLog {
  days: BulletDayGroup[];
  backlog: Bullet[];
}
