// Marca d'água da Máquinas Nortão: logo branca suave sobre a foto inteira e faixa de contato embaixo.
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

  return async function (arquivo) {
    const img = await abrir(arquivo), l = await carregarLogo();
    await Promise.all(['800 20px Montserrat', '600 20px Montserrat'].map((f) => document.fonts.load(f)));
    // cópia limpa e pequena só para a IA identificar; não é publicada
    const ia = await blob(reduzir(img, 1000), .82);
    const c = reduzir(img, 1600), x = c.getContext('2d'), L = c.width, A = c.height;

    // faixa inferior
    const estreita = L < A * 1.1, faixa = Math.round(estreita ? L * .25 : Math.max(L * .125, A * .15));
    // logo grande na foto toda
    const larg = Math.min(L * .92, (A - faixa) * .86 * PROP), alt = larg / PROP;
    x.save(); x.globalAlpha = .3; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = L * .006;
    x.drawImage(l, (L - larg) / 2, (A - faixa - alt) / 2, larg, alt); x.restore();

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
