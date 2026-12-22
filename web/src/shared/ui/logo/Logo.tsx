import { LogoMark } from "./LogoMark";
import "./Logo.css";

interface LogoProps {
  // compact — колонтитул журнала; full — страницы входа, где логотип главный.
  size?: "compact" | "full";
}

// Знак стоит перед словом, как bullet перед записью.
// Пометка «preview» сообщает статус продукта: он ещё сырой. Убрать, когда выйдет из превью.
export function Logo({ size = "full" }: LogoProps) {
  return (
    <span className={`logo logo--${size}`}>
      <LogoMark className="logo__mark" />
      <span className="logo__word">hroniq</span>
      <span className="logo__note">preview</span>
    </span>
  );
}
