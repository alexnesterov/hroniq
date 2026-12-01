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
  // функция — когда текст кнопки зависит от шага flow (recovery: email → код)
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
      {/* сплэш — только вход/регистрация: они уходят в журнал, который грузится заметно. Recovery и
          settings остаются на странице или переходят на лёгкую /settings — там сплэш лишь мигал бы;
          пока идёт отправка и переход, кнопки неактивны (мутация pending до конца onSuccess) */}
      {(kind === "login" || kind === "registration") && (submit.isPending || entering) && <Splash />}
    </>
  );
}
