import { noop, type QueryClient } from "@tanstack/react-query";
import { Navigate, Outlet, createRootRouteWithContext, createRoute, createRouter, redirect } from "@tanstack/react-router";
import { sessionQuery } from "@/entities/session";
import { authFlowQuery, ensureSettingsFlow } from "@/features/auth-flow";
import { AuthErrorPage, AuthFlowFailed } from "@/pages/auth-error";
import { JournalPage, TomorrowPage, bulletsQuery } from "@/pages/journal";
import { LoginPage } from "@/pages/login";
import { RecoveryPage } from "@/pages/recovery";
import { SettingsPage } from "@/pages/settings";
import { RegistrationPage } from "@/pages/registration";
import { waitForFonts } from "@/shared/lib";
import { Splash } from "@/shared/ui/splash";

interface RouterContext {
  queryClient: QueryClient;
}

interface AuthSearch {
  flow?: string;
  return_to?: string;
}

interface LoginSearch extends AuthSearch {
  // Повторный вход при живой сессии: Kratos требует его перед сменой пароля.
  refresh?: boolean;
}

const optionalString = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

const validateAuthSearch = (search: Record<string, unknown>): AuthSearch => ({
  flow: optionalString(search.flow),
  return_to: optionalString(search.return_to),
});

const validateLoginSearch = (search: Record<string, unknown>): LoginSearch => ({
  ...validateAuthSearch(search),
  refresh: search.refresh === true || search.refresh === "true" ? true : undefined,
});

const rootRoute = createRootRouteWithContext<RouterContext>()({
  // Ждём Caveat/Golos до показа страницы, чтобы системный шрифт не подменился на глазах
  // (Google Fonts подключает их с display=swap). Пока шрифты грузятся, виден сплэш из index.html.
  // Уже загруженные шрифты document.fonts.load возвращает сразу, поэтому переходы это не замедляет.
  loader: () => waitForFonts(),
  component: Outlet,
  notFoundComponent: () => <Navigate to="/today" />,
});

// Как ensureQueryData: берём кэш, если он есть, и идём в сеть только без данных.
const ensureSession = (context: RouterContext) =>
  context.queryClient.query({ ...sessionQuery, staleTime: "static" });

// «Сегодня» живёт на /today, «завтра» — на /tomorrow; корень / ведёт на /today.
const todayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/today",
  beforeLoad: async ({ context }) => {
    const session = await ensureSession(context);
    if (!session) {
      throw redirect({ to: "/login", search: {} });
    }
  },
  // prefetch, а не ensure: ошибку загрузки записей показывает сама страница.
  loader: ({ context }) => context.queryClient.query(bulletsQuery).catch(noop),
  component: JournalPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/today", replace: true });
  },
});

const tomorrowRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tomorrow",
  beforeLoad: async ({ context, location }) => {
    const session = await ensureSession(context);
    if (!session) {
      throw redirect({ to: "/login", search: { return_to: location.href } });
    }
  },
  // prefetch, а не ensure: ошибку загрузки записей показывает сама страница.
  loader: ({ context }) => context.queryClient.query(bulletsQuery).catch(noop),
  component: TomorrowPage,
});

// Гостевые страницы: вход, регистрация, восстановление. Залогиненного с них уводим в журнал.
const guestOnly = async ({ context }: { context: RouterContext }) => {
  const session = await ensureSession(context);
  if (session) throw redirect({ to: "/today" });
};

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: validateLoginSearch,
  // Повторный вход (refresh) нужен как раз залогиненному.
  beforeLoad: ({ context, search }) => (search.refresh ? undefined : guestOnly({ context })),
  loaderDeps: ({ search }) => ({ flow: search.flow, refresh: search.refresh ?? false }),
  loader: ({ context, deps }) => context.queryClient.query(authFlowQuery("login", deps.flow, deps.refresh)),
  errorComponent: AuthFlowFailed,
  component: LoginPage,
});

const registrationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/registration",
  validateSearch: validateAuthSearch,
  beforeLoad: guestOnly,
  loaderDeps: ({ search }) => ({ flow: search.flow }),
  loader: ({ context, deps }) => context.queryClient.query(authFlowQuery("registration", deps.flow)),
  errorComponent: AuthFlowFailed,
  component: RegistrationPage,
});

const recoveryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/recovery",
  validateSearch: validateAuthSearch,
  beforeLoad: guestOnly,
  loaderDeps: ({ search }) => ({ flow: search.flow }),
  loader: ({ context, deps }) => context.queryClient.query(authFlowQuery("recovery", deps.flow)),
  errorComponent: AuthFlowFailed,
  component: RecoveryPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  validateSearch: (search: Record<string, unknown>): { flow?: string } => ({ flow: optionalString(search.flow) }),
  beforeLoad: async ({ context }) => {
    const session = await ensureSession(context);
    if (!session) throw redirect({ to: "/login", search: { return_to: "/settings" } });
  },
  loaderDeps: ({ search }) => ({ flow: search.flow }),
  loader: ({ context, deps }) => ensureSettingsFlow(context.queryClient, deps.flow),
  errorComponent: AuthFlowFailed,
  component: SettingsPage,
});

const errorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/error",
  validateSearch: (search: Record<string, unknown>): { id?: string } => ({ id: optionalString(search.id) }),
  component: AuthErrorPage,
});

const routeTree = rootRoute.addChildren([indexRoute, todayRoute, tomorrowRoute, loginRoute, registrationRoute, recoveryRoute, settingsRoute, errorRoute]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    // Соседняя страница грузится при наведении на ссылку — к клику она уже готова.
    defaultPreload: "intent",
    // Свежесть данных решает TanStack Query: роутер всегда зовёт loader, а повторный запрос берётся из кэша.
    defaultPreloadStaleTime: 0,
    // Если переход внутри SPA идёт дольше секунды, показываем сплэш.
    defaultPendingComponent: Splash,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
