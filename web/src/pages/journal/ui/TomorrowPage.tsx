import { useCallback, useState } from 'react';
import { Navigate } from '@tanstack/react-router';
import type { Bullet, BulletLog, MigrateTarget } from '../model/bullet';
import { useBulletsQuery, useLocalMoveBulletMutation } from '../api/bulletsQueries';
import { useBulletActions } from '../model/useBulletActions';
import { tomorrowIsoDate } from '@/shared/lib';
import { Splash } from '@/shared/ui/splash';
import { features } from '@/shared/config';
import { PageLayout } from '@/widgets/page-layout';
import { BacklogSection } from './BacklogSection';
import { DaySection } from './DaySection';
import { JournalTabs } from './JournalTabs';
import { UndoToast } from './UndoToast';
import type { OpenEditor } from './openEditor';
import './JournalPage.css';

const EMPTY_LOG: BulletLog = { days: [], backlog: [] };

const TOMORROW_MIGRATE_TARGETS: MigrateTarget[] = ['today', 'backlog'];

// Вкладка «Завтра» прототипа future log: конкретный завтрашний день и бессрочный бэклог.
export function TomorrowPage() {
  const { data: log = EMPTY_LOG, isPending, isFetching, isError: listError } = useBulletsQuery();
  const localMoveMutation = useLocalMoveBulletMutation();
  const {
    completeBullet,
    cancelBullet,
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
      // прототип: переносы из «Завтра» и предстоящего живут только в кэше
      setError(null);
      localMoveMutation.mutate({ bullet, target });
    },
    [localMoveMutation, setError],
  );

  const deleteErrorMessage =
    deleteError === "delete"
      ? "не удалось удалить запись"
      : deleteError === "restore"
        ? "не удалось восстановить запись"
        : null;
  const displayError = listError
    ? 'не удалось загрузить записи'
    : error ?? deleteErrorMessage;

  if (!features.futureLog) {
    return <Navigate to="/today" />;
  }

  if (isPending) {
    return <Splash />;
  }

  const tomorrow = tomorrowIsoDate();
  const tomorrowBullets = log.days.find((day) => day.day === tomorrow)?.bullets ?? [];

  return (
    <PageLayout title="журнал: завтра" showLegend>
      <JournalTabs />
      {isFetching && <div className="sync-indicator" aria-hidden="true" />}

      {displayError && <p className="log-state log-state--error">{displayError}</p>}

      {!listError && (
        <div className="days">
          <DaySection
            date={tomorrow}
            bullets={tomorrowBullets}
            migrateTargets={TOMORROW_MIGRATE_TARGETS}
            formDestination="tomorrow"
            emptyText="на завтра пока ничего — с чего начнёшь?"
            onComplete={completeBullet}
            onMigrate={moveBullet}
            onCancel={cancelBullet}
            onEdit={editBullet}
            onDelete={deleteBullet}
            openEditor={openEditor}
            onOpenEditorChange={setOpenEditor}
            animationDelay={0}
          />
          <BacklogSection
            bullets={log.backlog}
            onComplete={completeBullet}
            onMigrate={moveBullet}
            onCancel={cancelBullet}
            onEdit={editBullet}
            onDelete={deleteBullet}
            openEditor={openEditor}
            onOpenEditorChange={setOpenEditor}
            animationDelay={70}
          />
        </div>
      )}

      {features.bulletEdit && deletePending && (
        <UndoToast onUndo={undoDelete} isRestoring={isRestoringBullet} />
      )}
    </PageLayout>
  );
}
