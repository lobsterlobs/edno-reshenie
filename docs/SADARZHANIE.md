# Редакция на съдържанието

След всяка промяна: `npm run check`, после `npm run serve` и преглед в браузъра.

## Въпрос и отговор (`content/qa.json`)
- `id` - част от адреса (`vaprosi-i-otgovori/<id>/`), латиница с тирета.
- `topic` - една от темите на въпросите в `taxonomy.json` (`riskove`, `zabludi`, `posleditsi`, `podkrepa`).
- `themes` - теми за филтрите в „Ресурси“ (`vape`, `tobacco`, `alcohol`, `n2o`, `drugs`, `pressure`, `emotions`, `support`).
- `question`, `answer` (HTML с `<p>`), `updated` (ГГГГ-ММ-ДД), `related`, `video`, `status`.
- Редът в масива определя „предишен/следващ въпрос“; групирането в списъка е по `topic`.
- Описанието за споделяне (meta description) се взима автоматично от отговора (до 155 знака).

## Визуализация (`content/visuals.json` + `public/img/visuals/`)
- Файлове: `public/img/visuals/<file>.svg` и `public/img/visuals/png/<file>.png` (1080x1350). PNG се прави с `npm run png`.
- Полета: `id` (`v-32`), `file`, `title`, `alt` (пълно текстово описание), `text` (HTML), `goal`, `themes`, `related`, `source`.
- Във фигура в наръчника се вмъква с маркер `{{visual:v-32}}`.

## Наръчник (`content/handbook/`)
- `chapters.json` - за всеки раздел: `slug`, `title`, `description`, `updated`, `readMinutes`, `sources` (url, title, note), `related`.
- `NN-<slug>.html` - текстът. Цитат: `[[3]]` = източник №3 от `sources` на раздела. Фигура: `{{visual:v-09}}`.
- Заглавията `<h2 id="...">` автоматично влизат в „В този раздел“; цялата версия за печат и PDF се сглобява от същите файлове (`npm run pdf`).

## Отделни страници (`content/pages/`)
- `<име>.json` - метаданни (заглавие, описание, раздел в менюто); `<име>.html` - съдържанието на `<main>`.
- Страниците със `"generator"` (ситуации, видео, въпроси, ресурси, наръчник за печат) се генерират от данните; в тях се пишат само заглавието и уводът.

## Телефони за помощ (`content/site.json` -> `helpLines`, `emergency`)
Използват се в панела „Помощ“ на всяка страница. Същите номера има и в текста на страницата „Ресурси за помощ“ и във визуализация v-30 - при промяна трябва да се сменят и там.

## Ситуации 2-10 (`content/standalone/`)
Всяка е самостоятелна страница със собствен дизайн и код и се копира както е. Редактира се директно в съответния `index.html`.
