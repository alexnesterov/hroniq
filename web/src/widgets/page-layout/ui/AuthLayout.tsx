import type { ReactNode } from "react";
import { PageLayout } from "./PageLayout";

interface AuthLayoutProps {
  // Видимого заголовка нет: какая это страница, говорит кнопка, а title остаётся для скринридеров.
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

// Вход, регистрация, восстановление и смена пароля: общий каркас, под шапкой узкая колонка формы.
export function AuthLayout({ title, children, footer }: AuthLayoutProps) {
  return (
    <PageLayout title={title}>
      <div className="auth">
        {children}
        {footer && <p className="auth__footer">{footer}</p>}
      </div>
    </PageLayout>
  );
}
