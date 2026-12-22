import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api";

const isUnauthorized = (err: unknown) => err instanceof ApiError && err.code === "401";

// onUnauthorized вызывается, когда /api ответил 401: сессия Kratos истекла или пользователь вышел в соседней вкладке.
export function createQueryClient(onUnauthorized: () => void) {
  const handleError = (err: unknown) => {
    if (isUnauthorized(err)) onUnauthorized();
  };

  return new QueryClient({
    queryCache: new QueryCache({ onError: handleError }),
    mutationCache: new MutationCache({ onError: handleError }),
    defaultOptions: {
      queries: {
        // Loader маршрута уже загрузил данные: без staleTime страница сразу слала бы второй GET /api/bullets.
        // Мутации обновляют кэш через setQueryData.
        staleTime: 60_000,
        // 401 не лечится повтором — сразу отдаём ошибку, чтобы увести на вход.
        retry: (failureCount, err) => !isUnauthorized(err) && failureCount < 3,
      },
    },
  });
}
