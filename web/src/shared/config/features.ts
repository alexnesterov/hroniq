// Фичефлаги — переменные Vite, читаются при сборке: значение попадает в бандл и без пересборки
// не меняется. В `npm run dev` включены через web/.env.development, в продакшен-сборке выключены;
// включить локально в сборке — web/.env.local или `VITE_FF_...=true npm run build`.
export const features = {
  // правка и Undo остаются под существующим флагом до готовности соответствующих ручек
  bulletEdit: import.meta.env.VITE_FF_BULLET_EDIT === "true",
  // UI-прототип future log: вкладка «Завтра» с зонами «Завтра» и «предстоящее»
  futureLog: import.meta.env.VITE_FF_FUTURE_LOG === "true",
};
