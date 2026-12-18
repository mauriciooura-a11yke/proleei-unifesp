/* PROLEEI 2027 - Lista de presença em PDF (A4 paisagem), montada no navegador com pdf-lib.
   Layout segue os modelos "Formação Municipal" e "Formação Estadual". */
(function () {
  'use strict';
  const A4 = [841.89, 595.28], MARGEM = 40, ALT_LINHA = 24, ALT_CAB = 24;
  const COLUNAS = [['Nº', 40], ['NOME COMPLETO', 270], ['NOME DA ESCOLA', 250], ['ASSINATURA', 0]];

  function dataHora(iso) {
    const d = new Date(iso);
    const p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  async function gerarPdf(lista) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const doc = await PDFDocument.create();
    const normal = await doc.embedFont(StandardFonts.Helvetica);
    const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
    const limpo = (t, fonte) => Array.from(String(t == null ? '' : t)).map(c => { try { fonte.encodeText(c); return c; } catch (e) { return '?'; } }).join('');
    const larg = (t, f, tam) => f.widthOfTextAtSize(t, tam);
    const largTotal = A4[0] - 2 * MARGEM;
    const cols = COLUNAS.map(c => ({ rot: c[0], w: c[1] || largTotal - COLUNAS.reduce((s, x) => s + x[1], 0) }));
    const preto = rgb(0, 0, 0), cinza = rgb(0.8, 0.8, 0.8);
    // logos (embutidos em logos-pdf.js); se faltarem, o PDF sai sem eles
    const logos = {};
    try {
      const L = window.LOGOS_PDF || {};
      if (L.unifesp) { const img = await doc.embedPng(L.unifesp.b64); const h = 42; logos.unifesp = { img, h, w: h * L.unifesp.w / L.unifesp.h }; }
      if (L.proleei) { const img = await doc.embedPng(L.proleei.b64); const h = 38; logos.proleei = { img, h, w: h * L.proleei.w / L.proleei.h }; }
    } catch (e) { /* sem logos */ }

    const cabecalho = lista.tipo === 'municipal'
      ? ['FORMAÇÃO MUNICIPAL - PROLEEI']
      : ['FORMAÇÃO ESTADUAL - PROLEEI'];
    const grupos = lista.grupos && lista.grupos.length ? lista.grupos : [{ turma: '', nomes: [] }];
    const total = grupos.reduce((s, g) => s + g.nomes.length, 0);

    // monta as páginas: cada grupo (turma) começa em página nova
    const paginas = [];
    grupos.forEach(g => {
      const info = [];
      if (lista.tipo === 'municipal') {
        info.push('MUNICÍPIO: ' + (lista.municipio || ''));
        info.push('TURMA: ' + (g.turma || '(sem turma definida)'));
        info.push('DATA: _____/_____/__________');
        info.push('FORMADORA MUNICIPAL: ' + lista.formador);
      } else {
        info.push('DATA: _____/_____/__________');
        info.push('FORMADORA ESTADUAL: ' + lista.formador);
        info.push('POLO: ' + (lista.polo || ''));
      }
      const alturaCab = 50 + info.length * 14 + 12;
      const porPagina = Math.max(1, Math.floor((A4[1] - 2 * MARGEM - alturaCab - ALT_CAB - 22) / ALT_LINHA));
      const nomes = g.nomes.length ? g.nomes : [];
      for (let i = 0; i === 0 || i < nomes.length; i += porPagina) {
        paginas.push({ info, nomes: nomes.slice(i, i + porPagina), inicio: i });
      }
    });

    paginas.forEach(pg => {
      const page = doc.addPage(A4);
      let y = A4[1] - MARGEM;
      const centro = (t, f, tam) => { page.drawText(t, { x: (A4[0] - larg(t, f, tam)) / 2, y: y - tam, size: tam, font: f, color: preto }); y -= tam + 4; };
      // logos na mesma faixa do título: UNIFESP à esquerda, PROLEEI/Compromisso à direita
      if (logos.unifesp) { const o = logos.unifesp; page.drawImage(o.img, { x: MARGEM, y: y - o.h, width: o.w, height: o.h }); }
      if (logos.proleei) { const o = logos.proleei; page.drawImage(o.img, { x: A4[0] - MARGEM - o.w, y: y - o.h, width: o.w, height: o.h }); }
      const topoCab = y;
      y -= 2;
      centro('LISTA DE PRESENÇA', negrito, 12);
      cabecalho.forEach(t => centro(limpo(t, negrito), negrito, 12));
      y = Math.min(y - 10, topoCab - 50);      // abaixo dos logos
      pg.info.forEach(t => { const s = limpo(t, negrito); page.drawText(s, { x: MARGEM, y: y - 10, size: 10, font: negrito, color: preto }); y -= 14; });
      y -= 12;

      // cabeçalho da tabela
      let x = MARGEM;
      cols.forEach(c => {
        page.drawRectangle({ x, y: y - ALT_CAB, width: c.w, height: ALT_CAB, color: cinza, borderColor: preto, borderWidth: 0.8 });
        const t = limpo(c.rot, negrito);
        page.drawText(t, { x: x + (c.w - larg(t, negrito, 9.5)) / 2, y: y - ALT_CAB / 2 - 3.3, size: 9.5, font: negrito, color: preto });
        x += c.w;
      });
      y -= ALT_CAB;

      pg.nomes.forEach((nome, k) => {
        let xx = MARGEM;
        cols.forEach((c, j) => {
          page.drawRectangle({ x: xx, y: y - ALT_LINHA, width: c.w, height: ALT_LINHA, borderColor: preto, borderWidth: 0.8 });
          if (j < 2) {
            let t = limpo(j === 0 ? String(pg.inicio + k + 1) : nome, normal), tam = 10;
            const max = c.w - 8;
            while (larg(t, normal, tam) > max && tam > 7) tam -= 0.5;
            while (larg(t, normal, tam) > max && t.length > 1) t = t.slice(0, -2) + '.';
            const px = j === 0 ? xx + (c.w - larg(t, normal, tam)) / 2 : xx + 4;
            page.drawText(t, { x: px, y: y - ALT_LINHA / 2 - tam * 0.33, size: tam, font: normal, color: preto });
          }
          xx += c.w;
        });
        y -= ALT_LINHA;
      });
      if (!pg.nomes.length) {
        page.drawText('Nenhum participante vinculado até o momento.', { x: MARGEM + 4, y: y - 16, size: 9, font: normal, color: preto });
        y -= ALT_LINHA;
      }
      const upd = 'ATUALIZADO EM: ' + dataHora(lista.atualizado_em);
      page.drawText(upd, { x: MARGEM + largTotal - larg(upd, negrito, 8.5), y: y - 14, size: 8.5, font: negrito, color: preto });
    });
    const n = paginas.length;
    doc.getPages().forEach((p, i) => { const t = 'Página ' + (i + 1) + ' de ' + n; p.drawText(t, { x: MARGEM, y: 22, size: 8, font: normal, color: rgb(0.4, 0.4, 0.4) }); });
    doc.setTitle('Lista de presença - PROLEEI');
    return { bytes: await doc.save(), paginas: n, total };
  }

  window.ListaPresenca = { gerarPdf, dataHora };
})();
