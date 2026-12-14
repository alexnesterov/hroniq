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
import type { Bullet, BulletDayGroup, BulletEdit, CreateBulletRequest, MigrateTarget } from "../model/bullet";
import { todayIsoDate } from "@/shared/lib";

export const bulletsQueryKey = ["bullets"] as const;

function withToday(days: BulletDayGroup[]): BulletDayGroup[] {
  const today = todayIsoDate();
  if (days.some((day) => day.day === today)) return days;
  return [{ day: today, bullets: [] }, ...days];
}

function replaceBullet(days: BulletDayGroup[], updated: Bullet): BulletDayGroup[] {
  return days.map((day) => ({
    ...day,
    bullets: day.bullets.map((b) => (b.id === updated.id ? updated : b)),
  }));
}

function appendToToday(days: BulletDayGroup[], bullet: Bullet): BulletDayGroup[] {
  const today = todayIsoDate();
  return withToday(days).map((day) => (day.day === today ? { ...day, bullets: [...day.bullets, bullet] } : day));
}

// Перенос не создаёт новую запись: тот же bullet уезжает в сегодняшний день.
// Опустевший прошлый день убираем — сервер пустых групп не отдаёт.
function moveToToday(days: BulletDayGroup[], bullet: Bullet): BulletDayGroup[] {
  const today = todayIsoDate();
  const without = days
    .map((day) => ({ ...day, bullets: day.bullets.filter((b) => b.id !== bullet.id) }))
    .filter((day) => day.day === today || day.bullets.length > 0);
  return appendToToday(without, bullet);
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
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) => appendToToday(prev ?? [], created));
    },
  });
}

type BulletsSnapshot = { previous: BulletDayGroup[] | undefined };

export function useCompleteBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, Bullet, BulletsSnapshot>({
    mutationFn: (bullet: Bullet) => markBulletDone(bullet.id),
    onMutate: async (bullet) => {
      await queryClient.cancelQueries({ queryKey: bulletsQueryKey });
      const previous = queryClient.getQueryData<BulletDayGroup[]>(bulletsQueryKey);
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) =>
        prev ? replaceBullet(prev, { ...bullet, signifier: "SIGNIFIER_COMPLETED" }) : prev,
      );
      return { previous };
    },
    onError: (_err, _bullet, context) => {
      if (context) queryClient.setQueryData(bulletsQueryKey, context.previous);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) => (prev ? replaceBullet(prev, updated) : prev));
    },
  });
}

export function useCancelBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, Bullet, BulletsSnapshot>({
    mutationFn: (bullet: Bullet) => cancelBullet(bullet.id),
    onMutate: async (bullet) => {
      await queryClient.cancelQueries({ queryKey: bulletsQueryKey });
      const previous = queryClient.getQueryData<BulletDayGroup[]>(bulletsQueryKey);
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) =>
        prev ? replaceBullet(prev, { ...bullet, signifier: "SIGNIFIER_CANCELLED" }) : prev,
      );
      return { previous };
    },
    onError: (_err, _bullet, context) => {
      if (context) queryClient.setQueryData(bulletsQueryKey, context.previous);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) => (prev ? replaceBullet(prev, updated) : prev));
    },
  });
}

export function useMigrateBulletMutation() {
  const queryClient = useQueryClient();
  return useMutation<Bullet, unknown, { bullet: Bullet; target: MigrateTarget }, BulletsSnapshot>({
    mutationFn: (vars: { bullet: Bullet; target: MigrateTarget }) => migrateBullet(vars.bullet.id),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: bulletsQueryKey });
      const previous = queryClient.getQueryData<BulletDayGroup[]>(bulletsQueryKey);
      const now = new Date().toISOString();
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) =>
        prev
          ? moveToToday(prev, {
              ...vars.bullet,
              scheduledDate: todayIsoDate(),
              scheduledAt: now,
              updatedAt: now,
            })
          : prev,
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context) queryClient.setQueryData(bulletsQueryKey, context.previous);
    },
    onSuccess: (migrated) => {
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) => (prev ? moveToToday(prev, migrated) : prev));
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
      const previous = queryClient.getQueryData<BulletDayGroup[]>(bulletsQueryKey);
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) =>
        prev ? replaceBullet(prev, { ...bullet, ...edit }) : prev,
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context) queryClient.setQueryData(bulletsQueryKey, context.previous);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) => (prev ? replaceBullet(prev, updated) : prev));
    },
  });
}

// Где стояла удалённая запись — чтобы «Вернуть» поставил её на то же место.
interface RemovedBullet {
  bullet: Bullet;
  day: string;
  index: number;
}

interface PendingRemoval extends RemovedBullet {
  deletePromise: Promise<boolean>;
}

const UNDO_DELAY_MS = 5000;

function removeBullet(days: BulletDayGroup[], id: string): { days: BulletDayGroup[]; removed?: RemovedBullet } {
  const today = todayIsoDate();
  let removed: RemovedBullet | undefined;
  const next = days
    .map((day) => {
      const index = day.bullets.findIndex((b) => b.id === id);
      if (index === -1) return day;
      removed = { bullet: day.bullets[index], day: day.day, index };
      return { ...day, bullets: day.bullets.filter((b) => b.id !== id) };
    })
    // опустевший прошлый день убираем, как при переносе — сервер пустых групп не отдаёт
    .filter((day) => day.day === today || day.bullets.length > 0);
  return { days: next, removed };
}

function restoreBullet(days: BulletDayGroup[], removed: RemovedBullet): BulletDayGroup[] {
  if (!days.some((day) => day.day === removed.day)) {
    // дни идут от нового к старому
    const at = days.findIndex((day) => day.day < removed.day);
    const group = { day: removed.day, bullets: [removed.bullet] };
    return at === -1 ? [...days, group] : [...days.slice(0, at), group, ...days.slice(at)];
  }
  return days.map((day) => {
    if (day.day !== removed.day) return day;
    const bullets = [...day.bullets];
    bullets.splice(Math.min(removed.index, bullets.length), 0, removed.bullet);
    return { ...day, bullets };
  });
}

// Удаление сразу уходит на сервер; несколько секунд Undo может отправить отдельный запрос
// восстановления. При новом удалении окно Undo для предыдущей записи закрывается.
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
      const days = queryClient.getQueryData<BulletDayGroup[]>(bulletsQueryKey);
      if (!days) return;
      const { days: next, removed } = removeBullet(days, bullet.id);
      if (!removed) return;
      queryClient.setQueryData(bulletsQueryKey, next);

      const pendingRemoval: PendingRemoval = { ...removed, deletePromise: Promise.resolve(false) };
      pendingRef.current = pendingRemoval;
      setPending(pendingRemoval);
      pendingRemoval.deletePromise = deleteBulletRequest(bullet.id)
        .then(() => true)
        .catch(() => {
          queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) =>
            prev ? restoreBullet(prev, pendingRemoval) : prev,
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
        await restoreBulletRequest(removed.bullet.id);
        queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) =>
          prev ? restoreBullet(prev, removed) : prev,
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

  // Удаление отправлено сразу; при уходе со страницы закрываем только окно Undo.
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      pendingRef.current = null;
    },
    [],
  );

  return { remove, undo, hasPending: pending !== null, error, isRestoring };
}
