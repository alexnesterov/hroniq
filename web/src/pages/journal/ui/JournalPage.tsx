import { useCallback, useState } from 'react';
import type { Bullet, BulletEdit, MigrateTarget } from '../model/bullet';
import {
  useBulletsQuery,
  useCancelBulletMutation,
  useCompleteBulletMutation,
  useDeleteBulletWithUndo,
  useMigrateBulletMutation,
  useUpdateBulletMutation,
} from '../api/bulletsQueries';
import { todayIsoDate } from '@/shared/lib';
import { Splash } from '@/shared/ui/splash';
import { features } from '@/shared/config';
import { PageLayout } from '@/widgets/page-layout';
import { DaySection } from './DaySection';
import { UndoToast } from './UndoToast';
import type { OpenEditor } from './openEditor';
import './JournalPage.css';

export function JournalPage() {
  const { data: days = [], isPending, isFetching, isError: listError } = useBulletsQuery();
  const completeMutation = useCompleteBulletMutation();
  const cancelMutation = useCancelBulletMutation();
  const migrateMutation = useMigrateBulletMutation();
  const updateMutation = useUpdateBulletMutation();
  const {
    remove: deleteBullet,
    undo: undoDelete,
    hasPending: deletePending,
    error: deleteError,
    isRestoring: isRestoringBullet,
  } = useDeleteBulletWithUndo();

  const [error, setError] = useState<string | null>(null);
  const [openEditor, setOpenEditor] = useState<OpenEditor>(null);

  const completeBullet = useCallback(
    (bullet: Bullet) => {
      completeMutation.mutate(bullet, {
        onSuccess: () => setError(null),
        onError: () => setError('не удалось обновить запись'),
      });
    },
    [completeMutation],
  );

  const moveBullet = useCallback(
    (bullet: Bullet, target: MigrateTarget) => {
      if (target !== 'today') return;
      migrateMutation.mutate(
        { bullet, target },
        {
          onSuccess: () => setError(null),
          onError: () => setError('не удалось перенести запись'),
        },
      );
    },
    [migrateMutation],
  );

  const cancelBulletEntry = useCallback(
    (bullet: Bullet) => {
      cancelMutation.mutate(bullet, {
        onSuccess: () => setError(null),
        onError: () => setError('не удалось отменить запись'),
      });
    },
    [cancelMutation],
  );

  const editBullet = useCallback(
    (bullet: Bullet, edit: BulletEdit) => {
      updateMutation.mutate(
        { bullet, edit },
        {
          onSuccess: () => setError(null),
          onError: () => setError('не удалось изменить запись'),
        },
      );
    },
    [updateMutation],
  );

  const today = todayIsoDate();
  const deleteErrorMessage =
    deleteError === "delete"
      ? "не удалось удалить запись"
      : deleteError === "restore"
        ? "не удалось восстановить запись"
        : null;
  const displayError = listError
    ? 'не удалось загрузить записи'
    : error ?? deleteErrorMessage;

  // шрифты ждёт корневой loader, записи — loader маршрута; сюда попадаем, только если
  // записей в кэше всё же нет (например, prefetch ещё не успел)
  if (isPending) {
    return <Splash />;
  }

  return (
    <PageLayout title="журнал" showLegend>
      {isFetching && <div className="sync-indicator" aria-hidden="true" />}

      {displayError && <p className="log-state log-state--error">{displayError}</p>}

      {!listError && (
        <div className="days">
          {days.map((day, index) => (
            <DaySection
              key={day.day}
              date={day.day}
              bullets={day.bullets}
              isToday={day.day === today}
              onComplete={completeBullet}
              onMigrate={moveBullet}
              onCancel={cancelBulletEntry}
              onEdit={editBullet}
              onDelete={deleteBullet}
              openEditor={openEditor}
              onOpenEditorChange={setOpenEditor}
              animationDelay={index * 70}
            />
          ))}
        </div>
      )}

      {features.bulletEdit && deletePending && (
        <UndoToast onUndo={undoDelete} isRestoring={isRestoringBullet} />
      )}
    </PageLayout>
  );
}

