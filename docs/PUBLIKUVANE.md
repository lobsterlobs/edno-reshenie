# Публикуване (за бъдеще - не се изпълнява без решение)

Към 26.12.2026 сайтът е на https://lobsterlobs.github.io/edno-reshenie/ (GitHub Pages, клон `gh-pages`, noindex). Домейнът ednoreshenie.bg не е свързан.

Когато има решение:
1. В `site.config.json` -> `"indexing": true` (при официалното пускане).
2. `npm run check` - трябва да е без грешки.
3. GitHub Pages: Settings -> Pages -> Source: GitHub Actions; примерният workflow е `docs/deploy-pages.yml.example` (копира се в `.github/workflows/deploy-pages.yml`). Той сглобява `dist/` и го публикува.
4. При свързване на домейна: в `site.config.json` -> `"siteUrl": "https://ednoreshenie.bg"` (canonical, споделяне, sitemap, llms.txt и регистърът се обновяват сами), после
   домейн: файл `public/root/CNAME` със съдържание `ednoreshenie.bg` (копира се в корена на сайта при `build`), после DNS записите при регистратора.
5. Проверка на живия сайт: връзки, видео, PDF, мобилен изглед.
