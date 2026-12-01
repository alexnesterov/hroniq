import type { ReactNode } from "react";
import { PageHeader } from "./PageHeader";
import "./PageLayout.css";

interface PageLayoutProps {
  // название страницы для скринридеров (видимого заголовка нет — логотип и есть h1)
  title: string;
  children: ReactNode;
}

// Каркас любой страницы: колонка тетради, колонтитул и единственный <main> под ним.
export function PageLayout({ title, children }: PageLayoutProps) {
  return (
    <div className="page">
      <PageHeader title={title} />
      <main>{children}</main>
    </div>
  );
}
