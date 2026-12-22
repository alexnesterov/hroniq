// Ory Kratos через same-origin прокси gateway (/auth/*). Browser-flow работает в JSON-режиме:
// Kratos не делает редирект, а отвечает JSON; cookie сессии и CSRF ставятся на наш origin.
import {
  Configuration,
  FrontendApi,
  isBrowserLocationChangeRequired,
  isNeedsPrivilegedSessionError,
  isResponseError,
  isSessionAlreadyAvailable,
  isShowSettingsUi,
  isUiNodeInputAttributes,
  type ContinueWith,
  type LoginFlow,
  type RecoveryFlow,
  type RegistrationFlow,
  type SettingsFlow,
  type UiNode,
  type UiText,
} from "@ory/client-fetch";
import {
  SUBMITTER,
  SessionRefreshRequired,
  type AuthFlow,
  type AuthFlowKind,
  type CreateFlowOptions,
  type FlowError,
  type FlowField,
  type FlowFieldType,
  type FlowMessage,
  type Session,
  type SubmitResult,
} from "./types";

type KratosFlow = LoginFlow | RegistrationFlow | RecoveryFlow | SettingsFlow;

const ory = new FrontendApi(
  new Configuration({
    basePath: "/auth",
    credentials: "include",
    // Без Accept: application/json Kratos отвечает на browser-flow редиректом, а не JSON.
    headers: { Accept: "application/json" },
  }),
);

// Группы узлов формы, которые рендерим: общий CSRF и нужный метод. В settings группу profile
// (смена email) скрываем — показываем только пароль.
const RENDERED_GROUPS: Record<AuthFlowKind, Set<string>> = {
  login: new Set(["default", "password"]),
  registration: new Set(["default", "password"]),
  recovery: new Set(["default", "code"]),
  settings: new Set(["default", "password"]),
};

// Сообщения о просроченном flow (Kratos шлёт их сам в этих случаях; дублируем при пересоздании).
const FLOW_EXPIRED: Record<AuthFlowKind, FlowMessage> = {
  login: { id: 4010001, text: "The login flow expired", type: "error" },
  registration: { id: 4040001, text: "The registration flow expired", type: "error" },
  recovery: { id: 4060005, text: "The recovery flow expired", type: "error" },
  settings: { id: 4050001, text: "The settings flow expired", type: "error" },
};

const status = (err: unknown) => (isResponseError(err) ? err.response.status : undefined);

async function responseBody(err: unknown): Promise<unknown> {
  if (!isResponseError(err)) return undefined;
  try {
    return await err.response.clone().json();
  } catch {
    return undefined;
  }
}

function toMessage(text: UiText): FlowMessage {
  return { id: text.id, text: text.text, type: text.type as FlowMessage["type"] };
}

function toFieldType(name: string, type: string): FlowFieldType {
  // hidden проверяем первым: refresh-вход отдаёт identifier скрытым, и он не должен стать полем ввода.
  if (type === "submit" || type === "hidden") return type;
  if (name === "identifier" || name === "traits.email" || name === "email") return "email";
  if (type === "password") return type;
  return "text";
}

function toField(kind: AuthFlowKind, node: UiNode): FlowField | null {
  const attrs = node.attributes;
  if (!isUiNodeInputAttributes(attrs) || !RENDERED_GROUPS[kind].has(node.group)) return null;

  return {
    name: attrs.name,
    type: toFieldType(attrs.name, attrs.type),
    value: attrs.value == null ? undefined : String(attrs.value),
    required: attrs.required,
    autocomplete: attrs.autocomplete,
    label: node.meta.label?.text,
    messages: node.messages.map(toMessage),
  };
}

function toAuthFlow(kind: AuthFlowKind, flow: KratosFlow): AuthFlow {
  return {
    id: flow.id,
    kind,
    state: "state" in flow && typeof flow.state === "string" ? flow.state : undefined,
    fields: flow.ui.nodes.map((node) => toField(kind, node)).filter((f): f is FlowField => f !== null),
    messages: (flow.ui.messages ?? []).map(toMessage),
  };
}

function isFlow(body: unknown): body is KratosFlow {
  return typeof body === "object" && body !== null && "id" in body && "ui" in body;
}

export async function getSession(): Promise<Session | null> {
  try {
    const session = await ory.toSession();
    const identity = session.identity;
    if (!session.active || !identity) return null;
    return { identityId: identity.id, email: String(identity.traits?.email ?? "") };
  } catch (err) {
    if (status(err) === 401 || status(err) === 403) return null;
    throw err;
  }
}

export async function logout(): Promise<void> {
  try {
    const { logout_token } = await ory.createBrowserLogoutFlow();
    await ory.updateLogoutFlow({ token: logout_token });
  } catch (err) {
    // Сессии уже нет — считаем, что вышли.
    if (status(err) === 401) return;
    throw err;
  }
}

async function createNewFlow(kind: AuthFlowKind, { refresh }: CreateFlowOptions = {}): Promise<AuthFlow> {
  switch (kind) {
    case "login":
      return toAuthFlow(kind, await ory.createBrowserLoginFlow({ refresh }));
    case "registration":
      return toAuthFlow(kind, await ory.createBrowserRegistrationFlow());
    case "recovery":
      return toAuthFlow(kind, await ory.createBrowserRecoveryFlow());
    case "settings":
      return toAuthFlow(kind, await ory.createBrowserSettingsFlow());
  }
}

function getExistingFlow(kind: AuthFlowKind, id: string): Promise<KratosFlow> {
  switch (kind) {
    case "login":
      return ory.getLoginFlow({ id });
    case "registration":
      return ory.getRegistrationFlow({ id });
    case "recovery":
      return ory.getRecoveryFlow({ id });
    case "settings":
      return ory.getSettingsFlow({ id });
  }
}

// flowId приходит, когда Kratos сам отправил браузер на ui_url с ?flow=<id>.
// Просроченный или чужой flow заменяем новым.
export async function createFlow(kind: AuthFlowKind, flowId?: string, options?: CreateFlowOptions): Promise<AuthFlow> {
  if (flowId) {
    try {
      return toAuthFlow(kind, await getExistingFlow(kind, flowId));
    } catch (err) {
      const code = status(err);
      if (code !== 403 && code !== 404 && code !== 410) throw err;
    }
  }
  return createNewFlow(kind, options);
}

// После верного кода recovery Kratos выдаёт сессию и ведёт на settings-flow: отвечает 422
// browser_location_change_required с URL или continue_with show_settings_ui. Превращаем это в путь SPA.
function settingsPathFromUrl(url: string): string | null {
  const id = new URL(url, window.location.origin).searchParams.get("flow");
  return id ? `/settings?flow=${encodeURIComponent(id)}` : null;
}

function settingsPathFromContinueWith(continueWith: ContinueWith[] | undefined): string | null {
  const settings = continueWith?.find(isShowSettingsUi);
  return settings ? `/settings?flow=${encodeURIComponent(settings.flow.id)}` : null;
}

async function submitRecovery(flowId: string, values: Record<string, string>): Promise<SubmitResult> {
  const flow = await ory.updateRecoveryFlow({
    flow: flowId,
    updateRecoveryFlowBody: {
      method: "code",
      csrf_token: values.csrf_token,
      // Шаг 1 — email, шаг 2 — code; кнопка «отправить ещё раз» (submit с name=email) снова отправляет email.
      ...(values.code !== undefined && values[SUBMITTER] !== "email" ? { code: values.code } : { email: values.email ?? "" }),
    },
  });
  const to = settingsPathFromContinueWith(flow.continue_with);
  return to ? { ok: "redirect", to } : { ok: false, flow: toAuthFlow("recovery", flow) };
}

async function submitSettings(flowId: string, values: Record<string, string>): Promise<SubmitResult> {
  const flow = await ory.updateSettingsFlow({
    flow: flowId,
    updateSettingsFlowBody: { method: "password", csrf_token: values.csrf_token, password: values.password ?? "" },
  });
  // Успех — тот же flow в state success с сообщением «изменения сохранены».
  return { ok: false, flow: toAuthFlow("settings", flow) };
}

async function submitPassword(kind: "login" | "registration", flowId: string, values: Record<string, string>): Promise<SubmitResult> {
  const csrf_token = values.csrf_token;
  const password = values.password ?? "";
  if (kind === "login") {
    await ory.updateLoginFlow({
      flow: flowId,
      updateLoginFlowBody: { method: "password", csrf_token, identifier: values.identifier ?? "", password },
    });
  } else {
    await ory.updateRegistrationFlow({
      flow: flowId,
      updateRegistrationFlowBody: { method: "password", csrf_token, traits: { email: values["traits.email"] ?? "" }, password },
    });
  }
  return { ok: true };
}

export async function submitFlow(
  kind: AuthFlowKind,
  flowId: string,
  values: Record<string, string>,
  options?: CreateFlowOptions,
): Promise<SubmitResult> {
  try {
    if (kind === "recovery") return await submitRecovery(flowId, values);
    if (kind === "settings") return await submitSettings(flowId, values);
    return await submitPassword(kind, flowId, values);
  } catch (err) {
    const body = await responseBody(err);

    // Смена пароля в старой сессии требует повторного входа. Проверяем это раньше общего 403 (CSRF).
    if (isNeedsPrivilegedSessionError(body)) throw new SessionRefreshRequired();
    // Recovery: код принят, Kratos просит открыть settings-flow.
    if (kind === "recovery" && isBrowserLocationChangeRequired(body) && body.redirect_browser_to) {
      const to = settingsPathFromUrl(body.redirect_browser_to);
      if (to) return { ok: "redirect", to };
    }

    // 400 с flow внутри — ошибки валидации или неверный пароль; показываем их в форме.
    if (status(err) === 400 && isFlow(body)) return { ok: false, flow: toAuthFlow(kind, body) };
    // Уже вошли (например, в соседней вкладке) — для пользователя это успех.
    if (isSessionAlreadyAvailable(body)) return { ok: true };
    // Flow истёк (410) или сломан CSRF (403) — начинаем заново с понятным сообщением.
    if (status(err) === 410 || status(err) === 403) {
      const fresh = await createNewFlow(kind, options);
      return { ok: false, flow: { ...fresh, messages: [FLOW_EXPIRED[kind]] } };
    }
    throw err;
  }
}

export async function getFlowError(id: string): Promise<FlowError> {
  const res = await ory.getFlowError({ id });
  const error = (res.error ?? {}) as { message?: string; reason?: string };
  return { message: error.reason || error.message || "Не удалось завершить вход. Попробуйте ещё раз." };
}
