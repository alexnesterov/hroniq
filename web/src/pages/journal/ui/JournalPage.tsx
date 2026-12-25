import { useCallback, useState } from 'react';
import type { Bullet, BulletLog, MigrateTarget } from '../model/bullet';
import {
  useBulletsQuery,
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

// куда можно перенести открытый булет из ленты дней
function migrateTargetsFor(isToday: boolean): MigrateTarget[] {
  return isToday ? ['tomorrow', 'backlog'] : ['today', 'tomorrow', 'backlog'];
}

export function JournalPage() {
  const { data: log = EMPTY_LOG, isPending, isFetching, isError: listError } = useBulletsQuery();
  const migrateMutation = useMigrateBulletMutation();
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
      migrateMutation.mutate(
        { bullet, target },
        {
          onSuccess: () => setError(null),
          onError: () => setError('не удалось перенести запись'),
        },
      );
    },
    [migrateMutation, setError],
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

  // завтрашний день живёт во вкладке «Завтра», в ленте его не дублируем
  const days = log.days.filter((day) => day.day <= today);

  return (
    <PageLayout title="журнал" showLegend>
      <JournalTabs />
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
                animationDelay={index * 70}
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
