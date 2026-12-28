const FONT_TIMEOUT_MS = 2000;

// Всё, что видно на первом экране: логотип и записи (Caveat), текст, бейдж и кнопки (Golos 400/500/600).
const REQUIRED_FONTS = [
  "700 56px Caveat",
  "400 30px Caveat",
  '400 16px "Golos Text"',
  '500 16px "Golos Text"',
  '600 16px "Golos Text"',
];

// Шрифты разбиты на файлы по unicode-range (латиница, кириллица…).
// Без текста load проверяет только пробел: грузится латинский файл, а кириллица
// догружается после показа страницы и подменяется на глазах. Поэтому в примере есть символы из обоих наборов.
const SAMPLE_TEXT = "Hroniq Журнал";

export function waitForFonts(): Promise<void> {
  if (!("fonts" in document)) return Promise.resolve();

  // При сбое загрузки шрифта показываем страницу с запасным шрифтом.
  const ready = Promise.all(REQUIRED_FONTS.map((font) => document.fonts.load(font, SAMPLE_TEXT)))
    .then(() => undefined)
    .catch(() => undefined);

  const timeout = new Promise<void>((resolve) => setTimeout(resolve, FONT_TIMEOUT_MS));

  return Promise.race([ready, timeout]);
}
