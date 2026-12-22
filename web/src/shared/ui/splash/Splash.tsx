import { LogoMark } from "@/shared/ui/logo";
import "./Splash.css";

// Показываем, когда нечего показать: при входе в журнал после логина или регистрации
// и при переходах роутера дольше секунды. Первую загрузку закрывает копия в index.html.
// Знак логотипа «дописывается» по кругу.
export function Splash() {
  return (
    <div className="splash">
      <LogoMark className="splash__mark" />
    </div>
  );
}
