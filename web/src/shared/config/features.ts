// Фичефлаги — переменные Vite. Они читаются при сборке и попадают в бандл как константы,
// поэтому без пересборки не меняются. В `npm run dev` флаги включены через web/.env.development,
// в продакшен-сборке выключены. Включить в локальной сборке: web/.env.local или
// `VITE_FF_...=true npm run build`.
export const features = {
  // Правка и Undo остаются под существующим флагом, пока не готовы соответствующие ручки бэкенда.
  bulletEdit: import.meta.env.VITE_FF_BULLET_EDIT === "true",
  // UI-прототип future log: вкладка «Завтра» с зонами «Завтра» и «предстоящее».
  futureLog: import.meta.env.VITE_FF_FUTURE_LOG === "true",
};
