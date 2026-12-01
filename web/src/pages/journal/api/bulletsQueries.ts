import { useCallback, useEffect, useRef, useState } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cancelBullet, createBullet, listBullets, markBulletDone, migrateBullet } from "./bulletsApi";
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
        prev ? moveToToday(prev, { ...vars.bullet, createdAt: now, updatedAt: now }) : prev,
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

// TODO(backend): правка и удаление пока живут только в кэше, запросов к серверу нет — фоновый refetch
// вернёт записи как были. Заменить на PATCH / DELETE /api/bullets/{id}, когда появится бэкенд.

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

// Удаление сразу убирает запись из ленты; несколько секунд её можно вернуть, потом удаление
// уходит на сервер. Новое удаление, пока висит предыдущее, сразу отправляет предыдущее.
export function useDeleteBulletWithUndo() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<RemovedBullet | null>(null);
  const pendingRef = useRef<RemovedBullet | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // TODO(backend): здесь будет DELETE /api/bullets/{id}; при ошибке — вернуть запись и показать ошибку
  const commit = useCallback((_removed: RemovedBullet) => {}, []);

  const settle = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pendingRef.current = null;
    setPending(null);
  }, []);

  const remove = useCallback(
    (bullet: Bullet) => {
      if (pendingRef.current) commit(pendingRef.current);
      settle();

      const days = queryClient.getQueryData<BulletDayGroup[]>(bulletsQueryKey);
      if (!days) return;
      const { days: next, removed } = removeBullet(days, bullet.id);
      if (!removed) return;
      queryClient.setQueryData(bulletsQueryKey, next);

      pendingRef.current = removed;
      setPending(removed);
      timerRef.current = setTimeout(() => {
        commit(removed);
        settle();
      }, UNDO_DELAY_MS);
    },
    [queryClient, commit, settle],
  );

  const undo = useCallback(() => {
    const removed = pendingRef.current;
    if (!removed) return;
    settle();
    queryClient.setQueryData<BulletDayGroup[]>(bulletsQueryKey, (prev) => (prev ? restoreBullet(prev, removed) : prev));
  }, [queryClient, settle]);

  // ушли со страницы, не дождавшись таймера — удаление всё равно отправляем
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (pendingRef.current) commit(pendingRef.current);
    },
    [commit],
  );

  return { remove, undo, hasPending: pending !== null };
}
