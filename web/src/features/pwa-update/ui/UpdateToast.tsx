import { useRegisterSW } from "virtual:pwa-register/react";
import "./UpdateToast.css";

// Тост о новой версии PWA. Service worker в режиме prompt ждёт решения пользователя, поэтому
// обновление не прерывает ввод записи. «Обновить» активирует новый SW и перезагружает вкладку;
// «Скрыть» откладывает обновление до следующего открытия приложения.
export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="pwa-update" role="status">
      <span className="pwa-update__text">Доступно обновление</span>
      <button type="button" className="pwa-update__update" onClick={() => void updateServiceWorker(true)}>
        Обновить
      </button>
      <button type="button" className="pwa-update__close" aria-label="Скрыть" onClick={() => setNeedRefresh(false)}>
        ×
      </button>
    </div>
  );
}
