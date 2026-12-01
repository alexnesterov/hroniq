import type { ReactNode } from "react";
import { PageHeader } from "./PageHeader";
import "./PageLayout.css";

interface AuthLayoutProps {
  // Видимого заголовка нет — какая это страница, говорит кнопка; title остаётся для скринридеров.
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

// Вход, регистрация, восстановление и смена пароля: шапка как в журнале, под ней узкая колонка формы.
export function AuthLayout({ title, children, footer }: AuthLayoutProps) {
  return (
    <div className="page">
      <PageHeader title={title} />
      <main className="auth">
        {children}
        {footer && <p className="auth__footer">{footer}</p>}
      </main>
    </div>
  );
}
