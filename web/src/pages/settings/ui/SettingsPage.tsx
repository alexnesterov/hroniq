import { Link, getRouteApi } from "@tanstack/react-router";
import { AuthFlowForm } from "@/features/auth-flow";
import { AuthLayout } from "@/widgets/page-layout";
import "./SettingsPage.css";

const route = getRouteApi("/settings");

// Новый пароль: из меню аккаунта или после восстановления по коду (Kratos ведёт сюда с ?flow=).
export function SettingsPage() {
  const { flow: flowId } = route.useSearch();
  return (
    <AuthLayout title="новый пароль">
      <AuthFlowForm
        key={flowId}
        kind="settings"
        flowId={flowId}
        submitLabel="Сохранить"
        aside={
          <Link to="/today" className="flow-form__aside">
            отмена
          </Link>
        }
        doneContent={<PasswordChanged />}
      />
    </AuthLayout>
  );
}

// Сохранено — как закрытая задача в журнале: «×» и рукописная запись.
function PasswordChanged() {
  return (
    <div className="password-changed" role="status">
      <p className="password-changed__title">
        <svg className="password-changed__mark" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.6 3.9c2.8 2.7 5.6 5.5 8.4 8.3" />
          <path d="M12.3 4.1c-2.9 2.7-5.7 5.5-8.5 8.2" />
        </svg>
        пароль изменён
      </p>
      <p className="password-changed__hint">Теперь входите с новым паролем.</p>
      <Link to="/today" className="flow-form__submit password-changed__action">
        В журнал
      </Link>
    </div>
  );
}
