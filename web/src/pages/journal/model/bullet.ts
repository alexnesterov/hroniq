export type Kind =
  | 'KIND_TASK'
  | 'KIND_EVENT'
  | 'KIND_NOTE';

export type Signifier =
  | 'SIGNIFIER_OPEN'
  | 'SIGNIFIER_COMPLETED'
  | 'SIGNIFIER_CANCELLED';

export type MigrateTarget = 'today' | 'tomorrow' | 'backlog';

// куда создаётся локальный булет прототипа future log
export type LocalDestination = 'tomorrow' | 'backlog';

// как entity.MaxBulletContentLength в journal
export const MAX_CONTENT_LENGTH = 200;

export interface Bullet {
  id: string;
  kind: Kind;
  signifier: Signifier;
  content: string;
  // null — булет из бэклога (future log), не привязан к дню
  scheduledDate: string | null;
  scheduledAt: string;
  createdAt: string;
  updatedAt: string;
  // создан в UI-прототипе и живёт только в кэше, на сервер не уходит
  local?: boolean;
}

// правка открытой записи: текст и тип
export interface BulletEdit {
  content: string;
  kind: Kind;
}

export interface CreateBulletRequest {
  content: string;
  kind?: Kind;
}

// GET /api/bullets отдаёт плоский список; группировку по дню делает listBullets
// в api/bulletsApi.ts — по scheduledDate, новый день первым, bullets внутри дня
// по возрастанию scheduledAt.
export interface BulletDayGroup {
  day: string; // YYYY-MM-DD
  bullets: Bullet[];
}

// Кэш журнала: дни с датой и бэклог (future log) — булеты без даты.
export interface BulletLog {
  days: BulletDayGroup[];
  backlog: Bullet[];
}
