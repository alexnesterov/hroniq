// Упрощённая модель self-service flow Kratos: UI не зависит от формата @ory/client-fetch,
// реальные flow маппятся в неё в kratos.ts.

export type AuthFlowKind = "login" | "registration" | "recovery" | "settings";

export type FlowMessageType = "error" | "info" | "success";

export interface FlowMessage {
  // id сообщения Kratos (https://www.ory.sh/docs/kratos/concepts/ui-messages): по нему переводим текст.
  id: number;
  text: string;
  type: FlowMessageType;
}

export type FlowFieldType = "email" | "text" | "password" | "hidden" | "submit";

export interface FlowField {
  name: string;
  type: FlowFieldType;
  value?: string;
  required?: boolean;
  autocomplete?: string;
  // Текст Kratos у submit-узла (для вторичных кнопок, например «отправить код ещё раз»).
  label?: string;
  messages: FlowMessage[];
}

export interface AuthFlow {
  id: string;
  kind: AuthFlowKind;
  // flow.state Kratos: recovery — choose_method / sent_email / passed_challenge, settings — show_form / success.
  state?: string;
  fields: FlowField[];
  messages: FlowMessage[];
}

// Ключ в values формы: name нажатой submit-кнопки (во flow их может быть несколько).
export const SUBMITTER = "$submitter";

// redirect — flow продолжается на другой странице SPA (recovery → /settings?flow=<id>).
export type SubmitResult = { ok: true } | { ok: false; flow: AuthFlow } | { ok: "redirect"; to: string };

export interface CreateFlowOptions {
  // Только для login: повторный вход при живой сессии (перед сменой пароля).
  refresh?: boolean;
}

// Kratos требует свежий вход перед сменой пароля (privileged_session_max_age).
export class SessionRefreshRequired extends Error {
  constructor() {
    super("session refresh required");
    this.name = "SessionRefreshRequired";
  }
}

export interface Session {
  identityId: string;
  email: string;
}

export interface FlowError {
  message: string;
}
