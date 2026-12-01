// Фичефлаги — переменные Vite, читаются при сборке: значение попадает в бандл и без пересборки
// не меняется. В `npm run dev` включены через web/.env.development, в продакшен-сборке выключены;
// включить локально в сборке — web/.env.local или `VITE_FF_...=true npm run build`.
export const features = {
  // правка и удаление записи: UI готов, бэкенда нет — флаг держит их скрытыми до PATCH/DELETE
  bulletEdit: import.meta.env.VITE_FF_BULLET_EDIT === "true",
};
