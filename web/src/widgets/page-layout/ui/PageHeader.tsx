import { Link, useRouter } from "@tanstack/react-router";
import { useLogout, useSession } from "@/entities/session";
import { LegendMenu } from "@/features/bullet-legend";
import { ThemeMenu } from "@/features/theme-switch";
import { Logo } from "@/shared/ui/logo";
import { AccountMenu } from "./AccountMenu";
import "./PageLayout.css";

interface PageHeaderProps {
  // Название страницы для скринридеров: видимого заголовка нет, его роль играет логотип.
  title: string;
  showLegend?: boolean;
}

// Колонтитул тетради — один на все страницы: тихий бренд слева, тема и аккаунт справа.
// Меню аккаунта показывается только с сессией (журнал, смена пароля, повторный вход, ошибка).
export function PageHeader({ title, showLegend = false }: PageHeaderProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const logoutMutation = useLogout(() => router.navigate({ to: "/login", search: {} }));

  return (
    <header className="page__header">
      <h1 className="page__brand">
        {/* Логотип ведёт в журнал; гостя оттуда guard отправит на вход. */}
        <Link to="/today" className="page__home" aria-label="hroniq — в журнал">
          <Logo size="compact" />
        </Link>
        <span className="visually-hidden">: {title}</span>
      </h1>
      <div className="page__actions">
        {showLegend && <LegendMenu />}
        <ThemeMenu />
        {session && (
          <AccountMenu email={session.email} onLogout={() => logoutMutation.mutate()} pending={logoutMutation.isPending} />
        )}
      </div>
    </header>
  );
}
