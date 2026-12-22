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
  // повторный вход при живой сессии (Kratos требует его перед сменой пароля)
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
  // любая страница впервые показывается уже с Caveat/Golos, без подмены системного шрифта
  // (шрифты Google подключены с display=swap); пока ждём — сплэш из index.html. Для уже загруженных
  // шрифтов document.fonts.load разрешается сразу, так что на переходах это бесплатно.
  loader: () => waitForFonts(),
  component: Outlet,
  notFoundComponent: () => <Navigate to="/today" />,
});

// как ensureQueryData: берём кэш при наличии, в сеть идём только без данных
const ensureSession = (context: RouterContext) =>
  context.queryClient.query({ ...sessionQuery, staleTime: "static" });

// «сегодня» живёт на /today, как «завтра» — на /tomorrow; корень ведёт туда же
const todayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/today",
  beforeLoad: async ({ context }) => {
    const session = await ensureSession(context);
    if (!session) {
      throw redirect({ to: "/login", search: {} });
    }
  },
  // prefetch, а не ensure: ошибку загрузки записей показывает сама страница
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
  // prefetch, а не ensure: ошибку загрузки записей показывает сама страница
  loader: ({ context }) => context.queryClient.query(bulletsQuery).catch(noop),
  component: TomorrowPage,
});

// Залогиненному на страницах входа/регистрации делать нечего.
const guestOnly = async ({ context }: { context: RouterContext }) => {
  const session = await ensureSession(context);
  if (session) throw redirect({ to: "/today" });
};

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: validateLoginSearch,
  // повторный вход (refresh) — как раз для залогиненного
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
    // соседняя страница грузится по наведению на ссылку — к клику она уже готова
    defaultPreload: "intent",
    // свежесть данных решает TanStack Query, роутер всегда зовёт loader (повтор берётся из кэша)
    defaultPreloadStaleTime: 0,
    // переход внутри SPA затянулся дольше секунды — тоже сплэш
    defaultPendingComponent: Splash,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
