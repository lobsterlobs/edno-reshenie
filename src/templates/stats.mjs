// Включване на статистиката в production страниците (site.config.json -> analytics).
// Без бисквитки и без лични данни; подробности в docs/STATISTIKA.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function statsSetup(ctx) {
  const a = ctx.cfg.analytics || {};
  if (!a.enabled || !a.endpoint) return;
  const src = fs.readFileSync(path.join(ctx.root, 'src/scripts/stats.js'), 'utf8');
  const h = crypto.createHash('sha256').update(src).digest('hex').slice(0, 10);
  const rel = `js/stats.${h}.js`;
  ctx.statsFiles = [[`${ctx.cfg.assetDir}/${rel}`, src]];
  const domains = (a.domains || [new URL(ctx.cfg.siteUrl).hostname]).join(',');
  ctx.statsTag = (page) => `<script src="${ctx.asset(page, rel)}" data-endpoint="${a.endpoint}" data-domains="${domains}" data-base="${ctx.basePath}" defer></script>`;
  // Дискретен публичен брояч във футъра: скрит, докато не дойде реално число от сървъра.
  if (a.publicCounter) ctx.counterHtml = '    <p class="site-footer__counter" data-stats-counter hidden>Посещения на сайта: <span data-stats-total></span></p>\n';
}

// Правният текст винаги отговаря на действителното състояние: остава само вариантът за включен или за изключен брояч.
export function pickStatsText(ctx, html) {
  const a = ctx.cfg.analytics || {};
  const drop = ctx.mode === 'production' && a.enabled && a.endpoint ? 'off' : 'on';
  return html
    .replace(new RegExp(`<!-- stats:${drop} -->\\n[\\s\\S]*?<!-- /stats:${drop} -->\\n`, 'g'), '')
    .replace(/<!-- \/?stats:(on|off) -->\n/g, '');
}
