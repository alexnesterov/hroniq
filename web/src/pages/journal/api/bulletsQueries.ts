import { useCallback, useEffect, useRef, useState } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  cancelBullet,
  createBullet,
  deleteBullet as deleteBulletRequest,
  listBullets,
  markBulletDone,
  migrateBullet,
  restoreBullet as restoreBulletRequest,
} from "./bulletsApi";
import type {
  Bullet,
  BulletEdit,
  BulletLog,
  CreateBulletRequest,
  Kind,
  LocalDestination,
  MigrateTarget,
} from "../model/bullet";
import { todayIsoDate, tomorrowIsoDate } from "@/shared/lib";

export const bulletsQueryKey = ["bullets"] as const;

const EMPTY_LOG: BulletLog = { days: [], backlog: [] };

const byScheduledAt = (a: Bullet, b: Bullet) =>
  new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();

function ensureDay(days: BulletLog["days"], day: string): BulletLog["days"] {
  if (days.some((group) => group.day === day)) return days;
  // Дни идут от нового к старому.
  const at = days.findIndex((group) => group.day < day);
  const group = { day, bullets: [] };
  return at === -1 ? [...days, group] : [...days.slice(0, at), group, ...days.slice(at)];
}

function withToday(log: BulletLog): BulletLog {
  const today = todayIsoDate();
  const days = ensureDay(log.days, today);
  return days === log.days ? log : { ...log, days };
}

function replaceBullet(log: BulletLog, updated: Bullet): BulletLog {
  return {
    days: log.days.map((day) => ({
      ...day,
      bullets: day.bullets.map((b) => (b.id === updated.id ? updated : b)),
    })),
    backlog: log.backlog.map((b) => (b.id === updated.id ? updated : b)),
  };
}

function appendToDay(days: BulletLog["days"], day: string, bullet: Bullet): BulletLog["days"] {
  return ensureDay(days, day).map((group) =>
    group.day === day ? { ...group, bullets: [...group.bullets, bullet].sort(byScheduledAt) } : group,
  );
}

// Ставит запись на её место по scheduledDate: null — бэклог, дата — группа дня.
function appendBullet(log: BulletLog, bullet: Bullet): BulletLog {
  if (bullet.scheduledDate === null) {
    return { ...log, backlog: [...log.backlog, bullet].sort(byScheduledAt) };
  }
  return { ...log, days: appendToDay(log.days, bullet.scheduledDate, bullet) };
}

// Место удалённой записи: «Вернуть» вернёт её туда же.
type BulletLocation =
  | { kind: "day"; day: string; index: number }
  | { kind: "backlog"; index: number };

interface RemovedBullet {
  bullet: Bullet;
  location: BulletLocation;
}

function removeFromLog(log: BulletLog, id: string): { log: BulletLog; removed?: RemovedBullet } {
  const today = todayIsoDate();
  let removed: RemovedBullet | undefined;
  const days = log.days
    .map((group) => {
      const index = group.bullets.findIndex((b) => b.id === id);
      if (index === -1) return group;
      removed = { bullet: group.bullets[index], location: { kind: "day", day: group.day, index } };
      return { ...group, bullets: group.bullets.filter((b) => b.id !== id) };
    })
    // Пустой день, кроме сегодняшнего, убираем: сервер пустых групп не отдаёт.
    .filter((group) => group.day === today || group.bullets.length > 0);

  if (removed) {
    return { log: { ...log, days }, removed };
  }

  const index = log.backlog.findIndex((b) => b.id === id);
  if (index !== -1) {
    return {
      log: { ...log, days, backlog: log.backlog.filter((b) => b.id !== id) },
      removed: { bullet: log.backlog[index], location: { kind: "backlog", index } },
    };
  }

  return { log, removed: undefined };
}

function restoreToLog(log: BulletLog, { bullet, location }: RemovedBullet): BulletLog {
  if (location.kind === "backlog") {
    const backlog = [...log.backlog];
    backlog.splice(Math.min(location.index, backlog.length), 0, bullet);
    return { ...log, backlog };
  }

  const { day, index } = location;
  if (!log.days.some((group) => group.day === day)) {
    return {
      ...log,
      days: ensureDay(log.days, day).map((group) => (group.day === day ? { ...group, bullets: [bullet] } : group)),
    };
  }
  return {
    ...log,
    days: log.days.map((group) => {
      if (group.day !== day) return group;
      const bullets = [...group.bullets];
      bullets.splice(Math.min(index, bullets.length), 0, bullet);
      return { ...group, bullets };
    }),
  };
}

function scheduledDateFor(target: MigrateTarget): string | null {
  switch (target) {
    case "today":
      return todayIsoDate();
    case "tomorrow":
      return tomorrowIsoDate();
    case "backlog":
      return null;
  }
}

function movedBullet(bullet: Bullet, target: MigrateTarget, now: string): Bullet {
  return {
    ...bullet,
    scheduledDate: scheduledDateFor(target),
    scheduledAt: now,
    updatedAt: now,
  };
}

// Ставит запись на новое место по id — используется и для оптимистичного переноса.
function placeBullet(log: BulletLog, bullet: Bullet, target: MigrateTarget): BulletLog {
  const { log: without } = removeFromLog(log, bullet.id);
  return appendBullet(without, movedBullet(bullet, target, new Date().toISOString()));
}

function putBullet(log: BulletLog, bullet: Bullet): BulletLog {
  const { log: without } = removeFromLog(log, bullet.id);
  return appendBullet(without, bullet);
}

export const bulletsQuery = queryOptions({
  queryKey: bulletsQueryKey,
  queryFn: async () => withToday(await listBullets()),
});

export function useBulletsQuery() {
  return useQuery(bulletsQuery);
}

export function useCreateBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateBulletRequest) => createBullet(req),
    onSuccess: (created) => {
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) =>
        appendBullet(withToday(prev ?? EMPTY_LOG), created),
      );
    },
  });
}

// TODO(backend): записи «Завтра» и бэклога пока создаются только в кэше прототипа.
export function useCreateLocalBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, { content: string; kind: Kind; destination: LocalDestination }>({
    mutationFn: async ({ content, kind, destination }) => {
      const now = new Date().toISOString();
      return {
        id: crypto.randomUUID(),
        kind,
        signifier: "SIGNIFIER_OPEN",
        content,
        scheduledDate: destination === "tomorrow" ? tomorrowIsoDate() : null,
        scheduledAt: now,
        createdAt: now,
        updatedAt: now,
        local: true,
      };
    },
    onSuccess: (created) => {
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) =>
        appendBullet(withToday(prev ?? EMPTY_LOG), created),
      );
    },
  });
}

type BulletsSnapshot = { previous: BulletLog | undefined };

export function useCompleteBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, Bullet, BulletsSnapshot>({
    mutationFn: (bullet) =>
      bullet.local
        ? Promise.resolve<Bullet>({ ...bullet, signifier: "SIGNIFIER_COMPLETED", updatedAt: new Date().toISOString() })
        : markBulletDone(bullet.id),
    onMutate: async (bullet) => {
      await queryClient.cancelQueries({ queryKey: bulletsQueryKey });
      const previous = queryClient.getQueryData<BulletLog>(bulletsQueryKey);
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) =>
        prev ? replaceBullet(prev, { ...bullet, signifier: "SIGNIFIER_COMPLETED" }) : prev,
      );
      return { previous };
    },
    onError: (_err, _bullet, context) => {
      if (context) queryClient.setQueryData(bulletsQueryKey, context.previous);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) => (prev ? replaceBullet(prev, updated) : prev));
    },
  });
}

export function useCancelBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, Bullet, BulletsSnapshot>({
    mutationFn: (bullet) =>
      bullet.local
        ? Promise.resolve<Bullet>({ ...bullet, signifier: "SIGNIFIER_CANCELLED", updatedAt: new Date().toISOString() })
        : cancelBullet(bullet.id),
    onMutate: async (bullet) => {
      await queryClient.cancelQueries({ queryKey: bulletsQueryKey });
      const previous = queryClient.getQueryData<BulletLog>(bulletsQueryKey);
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) =>
        prev ? replaceBullet(prev, { ...bullet, signifier: "SIGNIFIER_CANCELLED" }) : prev,
      );
      return { previous };
    },
    onError: (_err, _bullet, context) => {
      if (context) queryClient.setQueryData(bulletsQueryKey, context.previous);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) => (prev ? replaceBullet(prev, updated) : prev));
    },
  });
}

export function useMigrateBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, { bullet: Bullet; target: MigrateTarget }, BulletsSnapshot>({
    mutationFn: (vars: { bullet: Bullet; target: MigrateTarget }) => migrateBullet(vars.bullet.id),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: bulletsQueryKey });
      const previous = queryClient.getQueryData<BulletLog>(bulletsQueryKey);
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) =>
        prev ? placeBullet(prev, vars.bullet, vars.target) : prev,
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context) queryClient.setQueryData(bulletsQueryKey, context.previous);
    },
    onSuccess: (migrated) => {
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) => (prev ? putBullet(prev, migrated) : prev));
    },
  });
}

// TODO(backend): переносы в «Завтра» и предстоящее и обратно пока живут только в кэше прототипа.
export function useLocalMoveBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, { bullet: Bullet; target: MigrateTarget }>({
    mutationFn: async ({ bullet, target }) => movedBullet(bullet, target, new Date().toISOString()),
    onSuccess: (moved) => {
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) => (prev ? putBullet(prev, moved) : prev));
    },
  });
}

// TODO(backend): правка пока живёт только в кэше, запросов к серверу нет.

export function useUpdateBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, { bullet: Bullet; edit: BulletEdit }, BulletsSnapshot>({
    mutationFn: async ({ bullet, edit }) => ({ ...bullet, ...edit, updatedAt: new Date().toISOString() }),
    onMutate: async ({ bullet, edit }) => {
      await queryClient.cancelQueries({ queryKey: bulletsQueryKey });
      const previous = queryClient.getQueryData<BulletLog>(bulletsQueryKey);
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) =>
        prev ? replaceBullet(prev, { ...bullet, ...edit }) : prev,
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context) queryClient.setQueryData(bulletsQueryKey, context.previous);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) => (prev ? replaceBullet(prev, updated) : prev));
    },
  });
}

interface PendingRemoval extends RemovedBullet {
  deletePromise: Promise<boolean>;
}

const UNDO_DELAY_MS = 5000;

// Удаление сразу уходит на сервер, а Undo в течение нескольких секунд может отправить
// отдельный запрос на восстановление. Новое удаление закрывает окно Undo для предыдущей записи.
// Локальные записи прототипа удаляются и возвращаются только в кэше.
export function useDeleteBulletWithUndo() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<PendingRemoval | null>(null);
  const [error, setError] = useState<"delete" | "restore" | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const pendingRef = useRef<PendingRemoval | null>(null);
  const restoringRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const settle = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pendingRef.current = null;
    setPending(null);
  }, []);

  const remove = useCallback(
    (bullet: Bullet) => {
      settle();
      setError(null);

      void queryClient.cancelQueries({ queryKey: bulletsQueryKey });
      const log = queryClient.getQueryData<BulletLog>(bulletsQueryKey);
      if (!log) return;
      const { log: next, removed } = removeFromLog(log, bullet.id);
      if (!removed) return;
      queryClient.setQueryData(bulletsQueryKey, next);

      const pendingRemoval: PendingRemoval = { ...removed, deletePromise: Promise.resolve(false) };
      pendingRef.current = pendingRemoval;
      setPending(pendingRemoval);
      pendingRemoval.deletePromise = removed.bullet.local
        ? Promise.resolve(true)
        : deleteBulletRequest(bullet.id)
            .then(() => true)
            .catch(() => {
              queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) =>
                prev ? restoreToLog(prev, pendingRemoval) : prev,
              );
              setError("delete");
              if (pendingRef.current === pendingRemoval) settle();
              return false;
            });
      timerRef.current = setTimeout(settle, UNDO_DELAY_MS);
    },
    [queryClient, settle],
  );

  const undo = useCallback(() => {
    const removed = pendingRef.current;
    if (!removed || restoringRef.current) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setError(null);
    restoringRef.current = true;
    setIsRestoring(true);
    void (async () => {
      try {
        if (!(await removed.deletePromise)) return;
        if (!removed.bullet.local) {
          await restoreBulletRequest(removed.bullet.id);
        }
        queryClient.setQueryData<BulletLog>(bulletsQueryKey, (prev) =>
          prev ? restoreToLog(prev, removed) : prev,
        );
        settle();
      } catch {
        setError("restore");
      } finally {
        restoringRef.current = false;
        setIsRestoring(false);
      }
    })();
  }, [queryClient, settle]);

  // Удаление уже отправлено, поэтому при уходе со страницы закрываем только окно Undo.
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      pendingRef.current = null;
    },
    [],
  );

  return { remove, undo, hasPending: pending !== null, error, isRestoring };
}
