// Регистър на продуктите: номер, категория, заглавие, постоянен линк.
// Прави се при всяко сглобяване от същите данни като сайта, затова нов публикуван материал влиза сам.
//   registar/              страница (noindex, не е в менюто, в sitemap и в търсенето)
//   registar/registar.csv  за Excel / отчета
// Номерът е постоянен: идва от данните на материала (или от реда му) и не се мести при добавяне на нови.
const pad = (n) => String(n).padStart(2, '0');

export function registryRows(ctx) {
  const d = ctx.data, U = ctx.cfg.siteUrl;
  const L = (nomer, kategoria, zaglavie, route) => ({ nomer, kategoria, zaglavie, link: `${U}/${route}` });
  const vids = (format, code, label) => d.videos.filter((v) => v.format === format).map((v) => L(`${code}-${pad(v.n)}`, label, v.title, `video/${v.id}/`));
  return [
    L('ПЛ-01', 'Платформа и модули', 'Дигитална платформа ЕДНО РЕШЕНИЕ', ''),
    L('ПЛ-02', 'Платформа и модули', 'Помогни на приятел', 'pomogni-na-priyatel/'),
    L('ПЛ-03', 'Платформа и модули', 'Ресурси за помощ', 'pomogni-na-priyatel/resursi-za-pomosht/'),
    L('ПЛ-04', 'Платформа и модули', 'Ресурсна библиотека', 'resursi/'),
    ...d.scenarios.map((s) => L(`СИ-${pad(s.n)}`, 'Интерактивна ситуация', s.title, `situacii/${s.slug}/`)),
    L('НА-00', 'Превантивен наръчник', 'Превантивен наръчник (съдържание)', 'narachnik/'),
    ...d.chapters.map((c) => L(`НА-${pad(c.n)}`, 'Превантивен наръчник', c.title, `narachnik/${c.slug}/`)),
    L('НА-PDF', 'Превантивен наръчник', 'Целият наръчник (PDF)', 'narachnik/edno-reshenie-narachnik.pdf'),
    ...d.visuals.map((v) => L(`ИВ-${v.id.slice(2)}`, 'Информационна визуализация', v.name || v.title, `resursi/${v.id}/`)),
    ...vids('short', 'КВ', 'Кратко превантивно видео'),
    ...vids('qa', 'ВО', 'Видео-отговор'),
    ...vids('spri', 'К1', 'Кампания „Спри за секунда“'),
    ...vids('reshavash', 'К2', 'Кампания „Ти решаваш“'),
    ...vids('episode', 'ТЕ', 'Тематичен епизод'),
    ...d.qa.map((q, i) => L(`ВП-${pad(i + 1)}`, 'Въпрос и отговор (текст)', q.question, `vaprosi-i-otgovori/${q.id}/`)),
  ];
}

export function registryPage(ctx, d, page) {
  const rows = registryRows(ctx);
  const cats = [...new Set(rows.map((r) => r.kategoria))];
  const row = (r) => `<tr><td>${r.nomer}</td><td>${r.kategoria}</td><td>${r.zaglavie}</td><td><a href="${r.link}">${r.link.replace(/^https:\/\//, '')}</a></td></tr>`;
  page.main = `<main id="main" tabindex="-1">

<section class="page-head">
  <div class="wrap">
    <h1>${page.h1}</h1>
    <p class="page-head__lead">${page.lead}</p>
  </div>
</section>
<section class="band band--flush">
  <div class="wrap registar">
    <p><strong>Общо: ${rows.length}</strong></p>
    <ul>${cats.map((c) => `<li>${c}: ${rows.filter((r) => r.kategoria === c).length}</li>`).join('')}</ul>
    <p><a class="btn btn--ink" href="registar.csv" download>Изтегли за Excel (CSV)</a></p>
    <table>
      <thead><tr><th scope="col">Номер</th><th scope="col">Категория</th><th scope="col">Заглавие</th><th scope="col">Постоянен линк</th></tr></thead>
      <tbody>${rows.map(row).join('\n')}</tbody>
    </table>
  </div>
</section>

</main>
`;
}

export function registryFiles(ctx) {
  const rows = registryRows(ctx);
  const seen = new Set();
  for (const r of rows) { if (seen.has(r.nomer) || seen.has(r.link)) throw new Error(`Регистър: повторен номер или линк ${r.nomer} ${r.link}`); seen.add(r.nomer).add(r.link); }
  const txt = (s) => String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, '');
  const q = (s) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const csv = '\ufeff' + [['Номер', 'Категория', 'Заглавие', 'Постоянен линк'], ...rows.map((r) => [r.nomer, r.kategoria, r.zaglavie, r.link])].map((r) => r.map((x) => q(txt(x))).join(';')).join('\r\n') + '\r\n';
  return [['registar/registar.csv', csv]];
}
