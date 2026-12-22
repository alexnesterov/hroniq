import type { FormEvent, ReactNode } from "react";
import { SUBMITTER, type AuthFlow, type AuthFlowKind, type FlowField } from "@/shared/api/auth";
import { messageText } from "./messages";
import "./FlowForm.css";

// Подписей над полями нет: текст-подсказка внутри строки, имя поля — для скринридеров.
const names: Record<string, string> = {
  identifier: "Email",
  "traits.email": "Email",
  email: "Email",
  code: "Код",
  password: "Пароль",
};

const placeholders: Record<AuthFlowKind, Record<string, string>> = {
  login: { identifier: "email", password: "пароль" },
  registration: { "traits.email": "email", password: "пароль, от 8 символов" },
  recovery: { email: "email", code: "код из письма" },
  settings: { password: "новый пароль, от 8 символов" },
};

// Вторичные submit-кнопки flow (основная — name=method); текст Kratos — запасной вариант.
const secondaryLabels: Record<string, string> = {
  email: "Отправить код ещё раз",
};

interface FlowFormProps {
  flow: AuthFlow;
  submitLabel: string;
  pending: boolean;
  onSubmit: (values: Record<string, string>) => void;
  // Доп. действие в строке с кнопкой (ссылка «забыли пароль?» на входе).
  aside?: ReactNode;
  // Что показать вместо формы, когда flow завершён (settings: «пароль изменён»).
  doneContent?: ReactNode;
}

export function FlowForm({ flow, submitLabel, pending, onSubmit, aside, doneContent }: FlowFormProps) {
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((value, key) => {
      if (typeof value === "string") values[key] = value;
    });
    // Во flow бывает несколько submit-кнопок (в recovery — «продолжить» и «отправить ещё раз»).
    // Отправляем нажатую; Enter в поле нажимает основную.
    const pressed = (e.nativeEvent as SubmitEvent).submitter;
    const submit =
      submits.find((f) => pressed instanceof HTMLButtonElement && f.name === pressed.name && f.value === pressed.value) ?? primary;
    if (submit) {
      if (submit.value) values[submit.name] = submit.value;
      values[SUBMITTER] = submit.name;
    }
    onSubmit(values);
  };

  const submits = flow.fields.filter((f) => f.type === "submit");
  const primary = submits.find((f) => f.name === "method") ?? submits[0];
  const secondary = submits.filter((f) => f !== primary);
  // Settings после сохранения: формы больше нет, остаётся только сообщение или doneContent страницы.
  const done = flow.state === "success";
  const alertTone = flow.messages.some((m) => m.type === "error") ? "error" : "info";

  if (done && doneContent) return <>{doneContent}</>;

  return (
    <form className="flow-form" onSubmit={handleSubmit} noValidate>
      {flow.messages.length > 0 && (
        <div className={`flow-form__alert flow-form__alert--${alertTone}`} role={alertTone === "error" ? "alert" : "status"}>
          {flow.messages.map((m) => (
            <p key={m.id}>{messageText(m)}</p>
          ))}
        </div>
      )}

      {!done && (
        <>
          <div className="flow-form__fields">
            {flow.fields.filter((f) => f.type !== "submit").map((field) => (
              <Field key={field.name} field={field} placeholder={placeholders[flow.kind][field.name]} />
            ))}
          </div>

          <div className="flow-form__actions">
            <button className="flow-form__submit" type="submit" name={primary?.name} value={primary?.value} disabled={pending}>
              {submitLabel}
            </button>
            {secondary.map((f) => (
              <button
                key={`${f.name}=${f.value}`}
                className="flow-form__secondary"
                type="submit"
                name={f.name}
                value={f.value}
                formNoValidate
                disabled={pending}
              >
                {secondaryLabels[f.name] ?? f.label ?? f.name}
              </button>
            ))}
            {aside}
          </div>
        </>
      )}
    </form>
  );
}

function Field({ field, placeholder }: { field: FlowField; placeholder?: string }) {
  if (field.type === "hidden") {
    return <input type="hidden" name={field.name} value={field.value ?? ""} />;
  }

  const id = `flow-${field.name}`;
  const errorId = `${id}-error`;
  const invalid = field.messages.some((m) => m.type === "error");

  return (
    <div className="flow-form__field">
      <label className="visually-hidden" htmlFor={id}>
        {names[field.name] ?? field.name}
      </label>
      <input
        id={id}
        className="flow-form__input"
        name={field.name}
        type={field.type}
        defaultValue={field.value}
        placeholder={placeholder}
        required={field.required}
        autoComplete={field.autocomplete}
        inputMode={field.name === "code" ? "numeric" : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={field.messages.length > 0 ? errorId : undefined}
      />
      {field.messages.length > 0 && (
        <span id={errorId} className={`flow-form__hint flow-form__hint--${field.messages[0].type}`}>
          {field.messages.map(messageText).join(". ")}
        </span>
      )}
    </div>
  );
}
