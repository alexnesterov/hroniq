import { Link, getRouteApi } from "@tanstack/react-router";
import { AuthFlowForm } from "@/features/auth-flow";
import type { AuthFlow } from "@/shared/api/auth";
import { AuthLayout } from "@/widgets/page-layout";

const route = getRouteApi("/recovery");

// Шаг 1 — email, шаг 2 — код из письма; после верного кода Kratos ведёт на /settings.
const submitLabel = (flow: AuthFlow) => (flow.state === "choose_method" ? "Отправить код" : "Продолжить");

export function RecoveryPage() {
  const { flow: flowId } = route.useSearch();
  return (
    <AuthLayout
      title="восстановление пароля"
      footer={
        <>
          Вспомнили пароль? <Link to="/login">Войти</Link>
        </>
      }
    >
      <AuthFlowForm key={flowId} kind="recovery" flowId={flowId} submitLabel={submitLabel} />
    </AuthLayout>
  );
}
