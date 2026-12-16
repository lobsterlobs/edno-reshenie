# Публикуване (за бъдеще - не се изпълнява без решение)

Към 16.12.2026 сайтът не е публикуван и домейнът ednoreshenie.bg не е свързан. В хранилището няма активен автоматичен deploy.

Когато има решение:
1. В `site.config.json` -> `"indexing": true` (при официалното пускане).
2. `npm run check` - трябва да е без грешки.
3. GitHub Pages: Settings -> Pages -> Source: GitHub Actions; примерният workflow е `docs/deploy-pages.yml.example` (копира се в `.github/workflows/deploy-pages.yml`). Той сглобява `dist/` и го публикува.
4. Домейн: файл `public/root/CNAME` със съдържание `ednoreshenie.bg` (копира се в корена на сайта при `build`), после DNS записите при регистратора.
5. Проверка на живия сайт: връзки, видео, PDF, мобилен изглед.
