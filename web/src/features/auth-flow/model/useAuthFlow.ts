import { useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { SessionRefreshRequired, submitFlow, type AuthFlowKind } from "@/shared/api/auth";
import { authFlowQuery } from "../api/authFlowQuery";
import { safeReturnPath } from "../lib/returnTo";

interface Options {
  flowId?: string;
  returnTo?: string;
  refresh?: boolean;
}

export function useAuthFlow(kind: AuthFlowKind, { flowId, returnTo, refresh }: Options) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const query = authFlowQuery(kind, flowId, refresh);
  const { data: flow } = useSuspenseQuery(query);
  // Вход или регистрация прошли, грузим журнал; на это время форму закрывает сплэш.
  const [entering, setEntering] = useState(false);

  const submit = useMutation({
    mutationFn: (values: Record<string, string>) => submitFlow(kind, flow.id, values, { refresh }),
    // Смена пароля в сессии старше privileged_session_max_age: нужен повторный вход, затем возвращаемся на /settings.
    onError: (err) => {
      if (err instanceof SessionRefreshRequired) {
        void router.navigate({ to: "/login", search: { refresh: true, return_to: "/settings" } });
      }
    },
    onSuccess: async (result) => {
      if (result.ok === false) {
        queryClient.setQueryData(query.queryKey, result.flow);
        return;
      }

      // Новая сессия — кэш прошлого юзера не нужен; flow текущей формы оставляем, чтобы она не мигнула.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "auth-flow" });

      // Recovery: код принят, Kratos выдал сессию — дальше форма нового пароля.
      if (result.ok === "redirect") {
        setEntering(true);
        try {
          await router.navigate({ href: result.to });
        } finally {
          setEntering(false);
        }
        return;
      }

      // Под сплэшем грузим журнал (сессия, записи, шрифты) и только потом переходим.
      // finally снимает сплэш, если переход не увёл со страницы входа: после успешного
      // перехода страница уже размонтирована, и setState ничего не делает.
      setEntering(true);
      try {
        const to = safeReturnPath(returnTo);
        // return_to — произвольный локальный путь, а не типизированный маршрут; preloadRoute принимает href в рантайме.
        const preload = { href: to } as Parameters<typeof router.preloadRoute>[0];
        await router.preloadRoute(preload).catch(() => undefined);
        await router.navigate({ href: to });
        // Refresh-flow использован, поэтому удаляем его после ухода со страницы: следующий повторный
        // вход получит новый. Удаление при размонтировании ломалось о двойное монтирование StrictMode.
        if (refresh) queryClient.removeQueries({ queryKey: query.queryKey, exact: true });
      } finally {
        setEntering(false);
      }
    },
  });

  return { flow, submit, entering };
}
