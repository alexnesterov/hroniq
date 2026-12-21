import { useCallback, useState } from "react";
import {
  useCancelBulletMutation,
  useCompleteBulletMutation,
  useDeleteBulletWithUndo,
  useUpdateBulletMutation,
} from "../api/bulletsQueries";
import type { Bullet, BulletEdit } from "./bullet";

// Действия над булетом, общие для ленты дней и вкладки «Завтра»:
// complete, cancel, правка и удаление с Undo.
export function useBulletActions() {
  const completeMutation = useCompleteBulletMutation();
  const cancelMutation = useCancelBulletMutation();
  const updateMutation = useUpdateBulletMutation();
  const deleteState = useDeleteBulletWithUndo();
  const [error, setError] = useState<string | null>(null);

  const completeBullet = useCallback(
    (bullet: Bullet) => {
      completeMutation.mutate(bullet, {
        onSuccess: () => setError(null),
        onError: () => setError("не удалось обновить запись"),
      });
    },
    [completeMutation],
  );

  const cancelBullet = useCallback(
    (bullet: Bullet) => {
      cancelMutation.mutate(bullet, {
        onSuccess: () => setError(null),
        onError: () => setError("не удалось отменить запись"),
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
          onError: () => setError("не удалось изменить запись"),
        },
      );
    },
    [updateMutation],
  );

  return {
    completeBullet,
    cancelBullet,
    editBullet,
    error,
    setError,
    removeBullet: deleteState.remove,
    undoDelete: deleteState.undo,
    hasPendingDelete: deleteState.hasPending,
    deleteError: deleteState.error,
    isRestoring: deleteState.isRestoring,
  };
}
