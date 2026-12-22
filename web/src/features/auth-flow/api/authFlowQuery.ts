import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { createFlow, type AuthFlow, type AuthFlowKind } from "@/shared/api/auth";

// Flow грузит loader маршрута (и preload при наведении на ссылку), страница получает его готовым.
// gcTime > 0: между loader'ом и монтированием у запроса нет подписчиков.
// refresh — повторный вход при живой сессии (только login), это отдельный flow в кэше.
export const authFlowQuery = (kind: AuthFlowKind, flowId?: string, refresh = false) =>
  queryOptions({
    queryKey: ["auth-flow", kind, flowId ?? "new", refresh],
    queryFn: () => createFlow(kind, flowId, { refresh }),
    staleTime: Infinity,
    gcTime: 30_000,
    retry: false,
  });

// Для loader'а /settings: сохранённый flow («пароль изменён», state success) формы уже не имеет,
// поэтому при новом заходе берём свежий вместо закэшированного.
export function ensureSettingsFlow(queryClient: QueryClient, flowId?: string): Promise<AuthFlow> {
  const query = authFlowQuery("settings", flowId);
  if (queryClient.getQueryData(query.queryKey)?.state === "success") {
    queryClient.removeQueries({ queryKey: query.queryKey, exact: true });
  }
  // staleTime: "static" — берём закэшированный flow, если он есть, как раньше делал ensureQueryData.
  return queryClient.query({ ...query, staleTime: "static" });
}
