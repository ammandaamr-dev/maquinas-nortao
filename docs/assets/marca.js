// Marca d'água da Máquinas Nortão: logos brancas pequenas e suaves repetidas na foto inteira e faixa de contato embaixo.
window.marcarFoto = (() => {
  let logo;
  const carregarLogo = () => logo ||= new Promise((ok, erro) => {
    const i = new Image(); i.onload = () => ok(i); i.onerror = () => { logo = null; erro(new Error('logo')); };
    i.src = 'assets/logo-branca.svg';
  });
  const PROP = 860 / 302;

  async function abrir(arquivo) {
    try { return await createImageBitmap(arquivo, { imageOrientation: 'from-image' }); }
    catch { throw new Error('Não consegui abrir esta foto. Use JPG, PNG ou WebP.'); }
  }
  function reduzir(img, lado) {
    const e = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * e); c.height = Math.round(img.height * e);
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  const blob = (c, q) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));

  // caixas em frações da foto (0 a 1): números de série apontados pela IA viram um borrão sem volta
  function borrar(c, caixas) {
    const x = c.getContext('2d');
    for (const b of caixas) {
      const fx = b.l * .15 + .006, fy = b.a * .2 + .006;
      const x0 = Math.max(0, (b.x - fx) * c.width), y0 = Math.max(0, (b.y - fy) * c.height);
      const w = Math.min(c.width, (b.x + b.l + fx) * c.width) - x0, h = Math.min(c.height, (b.y + b.a + fy) * c.height) - y0;
      if (!(w > 2 && h > 2)) continue;
      const m = document.createElement('canvas'); m.width = Math.max(2, Math.round(w / 30)); m.height = Math.max(2, Math.round(h / 30));
      m.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, m.width, m.height);
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, m.width, m.height, x0, y0, w, h);
    }
  }

  return async function (arquivo, caixas = []) {
    const img = await abrir(arquivo), l = await carregarLogo();
    await Promise.all(['800 20px Montserrat', '600 20px Montserrat'].map((f) => document.fonts.load(f)));
    // cópia limpa e pequena só para a IA identificar; não é publicada
    const ia = await blob(reduzir(img, 1000), .82);
    const c = reduzir(img, 1600), x = c.getContext('2d'), L = c.width, A = c.height;
    borrar(c, caixas);

    // faixa inferior
    const estreita = L < A * 1.1, faixa = Math.round(estreita ? L * .25 : Math.max(L * .125, A * .15));
    // estampa: logos pequenas inclinadas, alternadas com um texto curto, na foto toda
    const base = Math.sqrt(L * A), lg = base * .15, ag = lg / PROP, passo = lg * 2.5, entre = lg * .86, corpo = lg * .088;
    const raio = Math.hypot(L, A) / 2;
    x.save(); x.translate(L / 2, A / 2); x.rotate(-9 * Math.PI / 180);
    x.globalAlpha = .36; x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = base * .003;
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${corpo}px Montserrat, sans-serif`;
    const linhas = Math.ceil(raio / entre), colunas = Math.ceil(raio / passo) + 1;
    for (let i = -linhas; i <= linhas; i++) {
      const desvio = (((i % 2) + 2) % 2) * passo / 2;
      for (let j = -colunas; j <= colunas; j++) {
        const cx = j * passo + desvio, cy = i * entre;
        x.drawImage(l, cx - lg / 2, cy - ag / 2, lg, ag);
        x.fillText('USADAS DE', cx + passo / 2, cy - corpo * .6); x.fillText('PROCEDÊNCIA', cx + passo / 2, cy + corpo * .6);
      }
    }
    x.restore();

    const g = x.createLinearGradient(0, A - faixa * 1.7, 0, A - faixa * .55);
    g.addColorStop(0, 'rgba(26,26,26,0)'); g.addColorStop(1, 'rgba(26,26,26,.9)');
    x.fillStyle = g; x.fillRect(0, A - faixa * 1.7, L, faixa * 1.7);

    const m = L * .035, meio = A - faixa * .47;
    const lw = estreita ? L * .31 : L * .225, lh = lw / PROP;
    x.drawImage(l, m, meio - lh / 2, lw, lh);
    x.fillStyle = '#fff'; x.textAlign = 'right'; x.textBaseline = 'middle';
    const caber = (t, peso, px, max) => { x.font = `${peso} ${px}px Montserrat, sans-serif`; const w = x.measureText(t).width; if (w > max) x.font = `${peso} ${px * max / w}px Montserrat, sans-serif`; };
    const max = L - lw - m * 3.4, t1 = 'Para mais informações, entre em contato', t2 = '(66) 99227-0456', t3 = '@maquinasnortao', px = estreita ? L * .032 : L * .021;
    caber(t1, 600, px, max); x.fillText(t1, L - m, meio - px * 1.45);
    x.fillStyle = '#FEBE10'; caber(t2, 800, px * 1.55, max); x.fillText(t2, L - m, meio + px * .12);
    x.fillStyle = '#fff'; caber(t3, 600, px * .92, max); x.fillText(t3, L - m, meio + px * 1.55);
    return { foto: await blob(c, .86), ia };
  };
})();
