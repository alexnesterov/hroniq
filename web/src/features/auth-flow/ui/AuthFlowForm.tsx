import type { ReactNode } from "react";
import type { AuthFlow, AuthFlowKind } from "@/shared/api/auth";
import { FlowForm } from "@/shared/ui/flow-form";
import { Splash } from "@/shared/ui/splash";
import { useAuthFlow } from "../model/useAuthFlow";

interface AuthFlowFormProps {
  kind: AuthFlowKind;
  flowId?: string;
  returnTo?: string;
  refresh?: boolean;
  // Функция — когда текст кнопки зависит от шага flow (recovery: email → код).
  submitLabel: string | ((flow: AuthFlow) => string);
  aside?: ReactNode;
  doneContent?: ReactNode;
}

export function AuthFlowForm({ kind, flowId, returnTo, refresh, submitLabel, aside, doneContent }: AuthFlowFormProps) {
  const { flow, submit, entering } = useAuthFlow(kind, { flowId, returnTo, refresh });

  return (
    <>
      <FlowForm
        flow={flow}
        submitLabel={typeof submitLabel === "function" ? submitLabel(flow) : submitLabel}
        aside={aside}
        doneContent={doneContent}
        pending={submit.isPending}
        onSubmit={(values) => submit.mutate(values)}
      />
      {/* Сплэш — только для входа и регистрации: они уходят в журнал, который заметно грузится.
          Recovery и settings остаются на странице или переходят на лёгкую /settings, где сплэш
          только мигал бы. Пока идёт отправка и переход, кнопки неактивны: мутация pending до конца onSuccess. */}
      {(kind === "login" || kind === "registration") && (submit.isPending || entering) && <Splash />}
    </>
  );
}
