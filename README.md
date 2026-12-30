# BreathForge — Кузница дыхания

Статическое веб-приложение (без бэкенда) для проведения спокойных дыхательных сессий из предзаписанных аудиофайлов. Собирается и публикуется на GitHub Pages.

## Возможности

- **Конфигурируемые сессии:** раунды, циклы, темп (`slow` 6 с / `medium` 4 с / `fast` 3 с), задержка (лесенка по раундам, общее значение или ручной секундомер), восстановление.
- **Воспроизводимость по seed:** детерминированный PRNG с независимыми потоками для голоса, дыхания и музыки, ссылка вида `#s-<seed>`.
- **Безопасность прежде всего:** экранный дисклеймер перед первым запуском (RU/EN), неотключаемые фразы `safety` в начале каждой сессии, мгновенные кнопки «Вдохнуть» и «Выдохнуть», спокойная надпись «Дышите свободно» на паузе и остановке.
- **Аудиодвижок Web Audio API:** 6 шин (`breathBus`, `voiceBus`, `ambientBus`, `melodyBus`, `sfxBus`, `masterBus` с лимитером), ducking под голос, lookahead-планировщик в Web Worker, нормализация громкости и неразрушающая обрезка тишины.
- **Запасной синтез:** если `breath/`, `ambient/` или `sfx/` ещё не заполнены, приложение мягко синтезирует дыхание, пэд, гонг и мелодии.
- **Страница проверки нарезки (`#audit`):** прослушивание всех 199 фраз, фильтры по категории и флагам, отметка негодных файлов и экспорт `audio-overrides.json`.

## Команды

```bash
npm install          # установка зависимостей
npm run manifest     # генерация public/manifest.json из breathforge_phrase_list.md и public/assets/
npm run audio:report # сводка качества аудиофайлов и лимитов длительности
npm run dev          # запуск локально (перед стартом обновит manifest.json)
npm test             # unit-тесты (Vitest)
npm run typecheck    # проверка TypeScript
npm run build        # production-сборка в dist/
```

## Добавление и замена звуков

Кладите файлы в `public/assets/` согласно контракту:

- `voice/<category>/<phase>__<category>__<meaning>__v<NN>.wav`
- `breath/<fast|medium|slow|recovery>/breath__<tempo>__<in|out>__v<NN>.wav`
- `ambient/pads/pad__<key>__v<NN>.wav` (например, `pad__dmin__v01.wav`)
- `ambient/instruments/inst__<instrument>__<note>__v<NN>.wav` (диез = `s`, например `cs4`)
- `sfx/chimes/chime__<retention_start|recovery_start|session_end>__v<NN>.wav`

После замены или добавления файлов выполните `npm run manifest && npm run audio:report` (или просто перезапустите `npm run dev` / `npm run build`). Исходные файлы `raw/`, `slice_*.py`, `check_audio.py` и `public/assets/` не изменяются приложением.

## Проверка нарезки (`#audit`)

Откройте приложение по адресу с хэшем `#audit` (или через **Настройки → Проверка звука**). Там можно прослушать каждую фразу, отфильтровать подозрительные, отметить бракованные и скачать `audio-overrides.json` для корня проекта.

## Деплой на GitHub Pages

1. Запушьте репозиторий в ветку `main` на GitHub (папка `raw/` уже добавлена в `.gitignore`).
2. Откройте **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` сам сгенерирует манифест, проверит типы и тесты, соберёт сайт с правильным `BASE_PATH` и опубликует на GitHub Pages.

## Горячие клавиши

- `Space` — пауза / продолжить
- `Enter` — «Вдохнуть» (в задержке) / «Выдохнуть» (на удержании)
- `←` / `→` — предыдущая / следующая фаза (из вступления нельзя выйти до конца `safety`)
- `M` — выключить / включить звук
- `F` — полный экран
- `Esc` — стоп (с подтверждением)
