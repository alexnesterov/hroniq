import { useCallback, useState } from 'react';
import type { Bullet, BulletLog, MigrateTarget } from '../model/bullet';
import {
  useBulletsQuery,
  useLocalMoveBulletMutation,
  useMigrateBulletMutation,
} from '../api/bulletsQueries';
import { useBulletActions } from '../model/useBulletActions';
import { todayIsoDate } from '@/shared/lib';
import { Splash } from '@/shared/ui/splash';
import { features } from '@/shared/config';
import { PageLayout } from '@/widgets/page-layout';
import { DaySection } from './DaySection';
import { JournalTabs } from './JournalTabs';
import { UndoToast } from './UndoToast';
import type { OpenEditor } from './openEditor';
import './JournalPage.css';

const EMPTY_LOG: BulletLog = { days: [], backlog: [] };

const STAGGER_STEP_MS = 70;
const MAX_STAGGER_INDEX = 3;

// Куда можно перенести запись из ленты дней.
function migrateTargetsFor(isToday: boolean): MigrateTarget[] {
  if (!features.futureLog) {
    return isToday ? [] : ['today'];
  }
  return isToday ? ['tomorrow', 'backlog'] : ['today', 'tomorrow', 'backlog'];
}

export function JournalPage() {
  const { data: log = EMPTY_LOG, isPending, isFetching, isError: listError } = useBulletsQuery();
  const migrateMutation = useMigrateBulletMutation();
  const localMoveMutation = useLocalMoveBulletMutation();
  const {
    completeBullet,
    cancelBullet: cancelBulletEntry,
    editBullet,
    error,
    setError,
    removeBullet: deleteBullet,
    undoDelete,
    hasPendingDelete: deletePending,
    deleteError,
    isRestoring: isRestoringBullet,
  } = useBulletActions();

  const [openEditor, setOpenEditor] = useState<OpenEditor>(null);

  const moveBullet = useCallback(
    (bullet: Bullet, target: MigrateTarget) => {
      if (target === 'today') {
        migrateMutation.mutate(
          { bullet, target },
          {
            onSuccess: () => setError(null),
            onError: () => setError('не удалось перенести запись'),
          },
        );
        return;
      }
      // Прототип future log: переносы в «Завтра» и предстоящее живут только в кэше.
      setError(null);
      localMoveMutation.mutate({ bullet, target });
    },
    [migrateMutation, localMoveMutation, setError],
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

  // Шрифты ждёт корневой loader, записи — loader маршрута. Сюда попадаем, только если
  // записей в кэше всё-таки нет (например, prefetch ещё не успел).
  if (isPending) {
    return <Splash />;
  }

  // Завтрашний день показывает вкладка «Завтра», в ленте его не дублируем.
  const days = features.futureLog ? log.days.filter((day) => day.day <= today) : log.days;

  return (
    <PageLayout title="журнал" showLegend>
      {features.futureLog && <JournalTabs />}
      {isFetching && <div className="sync-indicator" aria-hidden="true" />}

      {displayError && <p className="log-state log-state--error">{displayError}</p>}

      {!listError && (
        <div className="days">
          {days.map((day, index) => {
            const isToday = day.day === today;
            return (
              <DaySection
                key={day.day}
                date={day.day}
                bullets={day.bullets}
                migrateTargets={migrateTargetsFor(isToday)}
                formDestination={isToday ? 'today' : undefined}
                onComplete={completeBullet}
                onMigrate={moveBullet}
                onCancel={cancelBulletEntry}
                onEdit={editBullet}
                onDelete={deleteBullet}
                openEditor={openEditor}
                onOpenEditorChange={setOpenEditor}
                animationDelay={Math.min(index, MAX_STAGGER_INDEX) * STAGGER_STEP_MS}
              />
            );
          })}
        </div>
      )}

      {features.bulletEdit && deletePending && (
        <UndoToast onUndo={undoDelete} isRestoring={isRestoringBullet} />
      )}
    </PageLayout>
  );
}
