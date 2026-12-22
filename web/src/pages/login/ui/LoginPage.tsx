import { Link, getRouteApi } from "@tanstack/react-router";
import { AuthFlowForm } from "@/features/auth-flow";
import { AuthLayout } from "@/widgets/page-layout";

const route = getRouteApi("/login");

export function LoginPage() {
  const { flow: flowId, return_to: returnTo, refresh } = route.useSearch();

  // Повторный вход перед сменой пароля: регистрация и восстановление здесь ни к чему.
  if (refresh) {
    return (
      <AuthLayout title="подтвердите вход" footer={<Link to="/today">← в журнал</Link>}>
        <AuthFlowForm key={flowId} kind="login" flowId={flowId} returnTo={returnTo} refresh submitLabel="Подтвердить" />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="вход"
      footer={
        <>
          Нет журнала?{" "}
          <Link to="/registration" search={{ return_to: returnTo }}>
            Создать
          </Link>
        </>
      }
    >
      <AuthFlowForm
        key={flowId}
        kind="login"
        flowId={flowId}
        returnTo={returnTo}
        submitLabel="Войти"
        aside={
          <Link to="/recovery" className="flow-form__aside">
            забыли пароль?
          </Link>
        }
      />
    </AuthLayout>
  );
}
