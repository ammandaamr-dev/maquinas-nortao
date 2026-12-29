{
const $ = (s, p = document) => p.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plano = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const numero = (v) => Number(v).toLocaleString('pt-BR');
const zap = (t) => `https://wa.me/${MN.zap}?text=${encodeURIComponent(t)}`;
const urlFoto = (f) => (/^(https:\/\/|fotos\/)/.test(f?.url || '') ? f.url : '');
const SELO = { reservada: 'Reservada', vendida: 'Vendida' };
const TITULO = document.title;
let relogio, maquinas = [], categoria = '', falhou = false;

document.querySelectorAll('[data-zap]').forEach((a) => { a.href = zap(a.dataset.zap || 'Olá! Vim pelo site da Máquinas Nortão.'); });

const cod = (m) => String(m.codigo ?? '').padStart(4, '0');
const linkDe = (m) => location.href.split('#')[0] + '#maquina-' + m.id;
const mensagem = (m) => (m.status === 'vendida'
  ? `Olá! Vi no site que esta máquina foi vendida: ${m.nome} (código ${cod(m)}). Vocês têm outra parecida?\n${linkDe(m)}`
  : `Olá! Vi esta máquina no site e quero saber o valor e mais informações:\n${m.nome}\nCódigo ${cod(m)}\n${linkDe(m)}`);
const ICONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.7-5.2A8.5 8.5 0 1 1 21 11.5z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.500 11.5h.01"/></svg>';
// ponto do recorte quadrado, em % (x, y); sem ele, um pouco acima do meio
const focoDe = (m, f) => { const a = m.fotos.find((x) => x?.url === f)?.foco; return Array.isArray(a) && a.length === 2 && a.every((v) => v >= 0 && v <= 100) ? `${+a[0]}% ${+a[1]}%` : '50% 42%'; };
// texto corrido montado com o que existir, para quando não há descrição escrita
const junta = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0]);
function resumo(m) {
  const base = [m.ano && `é ano ${m.ano}`, m.horas != null && `está com ${numero(m.horas)} horas de uso`, m.cidade && `fica em ${m.cidade}`].filter(Boolean);
  const extras = (Array.isArray(m.detalhes) ? m.detalhes : []).filter((d) => d?.nome && d?.valor).map((d) => `${d.nome[0].toLowerCase()}${d.nome.slice(1)} (${d.valor})`);
  return [`${m.nome}: mais uma opção da Máquinas Nortão${base.length ? `. Ela ${junta(base)}` : ''}.`, extras.length && `Outros dados: ${junta(extras)}.`, 'Somos de Matupá/MT e atendemos toda a região do Nortão. Fale com a gente para saber todos os detalhes.'].filter(Boolean).join(' ');
}
const fotosDe = (m) => (Array.isArray(m.fotos) ? m.fotos : []).map(urlFoto).filter(Boolean);

function cartao(m) {
  const foto = fotosDe(m)[0];
  const dados = [m.ano, m.horas != null && `${numero(m.horas)} h`, m.cidade].filter(Boolean).map(esc).join(' · ');
  const selo = SELO[m.status] || (m.destaque ? 'Destaque' : '');
  return `<a class="cartao ${esc(m.status)}" href="#maquina-${esc(m.id)}">
    <div class="foto">${foto ? `<img src="${esc(foto)}" alt="${esc(m.nome)}" loading="lazy">` : '<img class="sem" src="assets/logo-branca.svg" alt="">'}
    ${selo ? `<span class="selo ${esc(m.status)}">${selo}</span>` : ''}</div>
    <div class="info"><span class="tipo">${esc(m.categoria)}<span class="cod">${cod(m)}</span></span><h3>${esc(m.nome)}</h3>
    ${dados ? `<p class="dados">${dados}</p>` : ''}<p class="preco">${m.status === 'vendida' ? 'Vendida' : 'Consultar valor'}</p></div></a>`;
}

const base = () => maquinas.filter((m) => $('#f-vendidas').checked || m.status !== 'vendida');

function preencher() {
  const b = base(), conta = {};
  b.forEach((m) => { conta[m.categoria] = (conta[m.categoria] || 0) + 1; });
  if (categoria && !conta[categoria]) categoria = '';
  const nomes = Object.keys(conta).sort((a, z) => a.localeCompare(z, 'pt-BR'));
  $('#categorias').innerHTML = b.length ? [['', 'Todas', b.length], ...nomes.map((n) => [n, n, conta[n]])]
    .map(([v, n, q]) => `<button type="button" data-c="${esc(v)}" aria-pressed="${v === categoria}">${esc(n)}<small>${q}</small></button>`).join('') : '';
  const trocar = (id, valores, vazio) => {
    const s = $(id), atual = s.value;
    s.innerHTML = `<option value="">${vazio}</option>` + valores.map((v) => `<option>${esc(v)}</option>`).join('');
    if (valores.map(String).includes(atual)) s.value = atual;
  };
  const daCat = b.filter((m) => !categoria || m.categoria === categoria);
  trocar('#f-marca', [...new Set(daCat.map((m) => m.marca).filter(Boolean))].sort((a, z) => a.localeCompare(z, 'pt-BR')), 'Todas');
  trocar('#f-ano', [...new Set(daCat.map((m) => m.ano).filter(Boolean))].sort((a, z) => z - a), 'Qualquer');
}

function listar() {
  preencher();
  const marca = $('#f-marca').value, ano = Number($('#f-ano').value), termos = plano($('#busca').value).split(/\s+/).filter(Boolean);
  const fim = (v, pior) => (v == null ? pior : Number(v));
  const ordens = {
    novas: (a, z) => z.destaque - a.destaque || z.criada_em.localeCompare(a.criada_em),
    ano: (a, z) => fim(z.ano, 0) - fim(a.ano, 0),
    horas: (a, z) => fim(a.horas, 1e12) - fim(z.horas, 1e12),
  };
  const lista = base().filter((m) => {
    if (categoria && m.categoria !== categoria) return false;
    if (marca && m.marca !== marca) return false;
    if (ano && !(m.ano >= ano)) return false;
    const t = plano([cod(m), m.nome, m.categoria, m.marca, m.modelo, m.ano, m.cidade, m.descricao].join(' '));
    return termos.every((x) => t.includes(x));
  }).sort(ordens[$('#f-ordem').value]);
  const filtrado = categoria || marca || ano || termos.length;
  $('#limpar').hidden = !filtrado;
  $('.filtros').hidden = !maquinas.length;
  $('#total').textContent = maquinas.length ? `${lista.length} ${lista.length === 1 ? 'máquina' : 'máquinas'}` : '';
  $('#grade').setAttribute('aria-busy', 'false');
  $('#grade').innerHTML = lista.map(cartao).join('') || (falhou
    ? `<div class="vazio"><h3>Não foi possível carregar as máquinas.</h3><p>Verifique a internet e tente de novo.</p><button class="botao" type="button" id="tentar">Tentar de novo</button></div>`
    : maquinas.length
      ? '<div class="vazio"><h3>Nenhuma máquina com esses filtros.</h3><p>Tire algum filtro ou conte para a gente o que você procura.</p></div>'
      : `<div class="vazio"><img src="assets/escavadeira-lado.webp" alt=""><h3>As primeiras máquinas estão chegando.</h3><p>Fale com a gente pelo WhatsApp e conte qual máquina você procura.</p><a class="botao" href="${esc(zap('Olá! Estou procurando uma máquina.'))}" target="_blank" rel="noopener">Chamar no WhatsApp</a></div>`);
}

function abrir(id) {
  const m = maquinas.find((x) => x.id === id), el = $('#maquina');
  $('#inicio').hidden = true; el.hidden = false;
  if (!m) {
    el.innerHTML = '<section class="ficha"><div class="vazio"><h2>Máquina não encontrada.</h2><p>Ela pode ter sido vendida ou retirada do site.</p><a class="botao" href="#maquinas">Ver todas as máquinas</a></div></section>';
    return;
  }
  document.title = `${m.nome} | Máquinas Nortão`;
  const fotos = fotosDe(m), destaques = fotos.slice(0, 3), muitas = destaques.length > 1, vendida = m.status === 'vendida';
  const dados = [['Marca', m.marca], ['Modelo', m.modelo], ['Ano', m.ano], ['Horas de uso', m.horas != null ? `${numero(m.horas)} h` : ''], ['Localização', m.cidade],
    ...(Array.isArray(m.detalhes) ? m.detalhes : []).map((d) => [d?.nome, d?.valor])].filter((d) => d[0] && d[1]);
  const parecidas = maquinas.filter((x) => x.id !== m.id && x.status !== 'vendida' && x.categoria === m.categoria).slice(0, 4);
  const seta = (c, n, d) => `<button type="button" class="seta ${c}" aria-label="${n}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></button>`;
  const verde = `<a class="verde" href="${esc(zap(mensagem(m)))}" target="_blank" rel="noopener">${ICONE}<span>${vendida ? 'Quero uma parecida' : 'Quero saber o valor'}</span><svg class="ir" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>`;
  el.innerHTML = `<section class="passarela" aria-label="Fotos em destaque">
      <a class="voltar" href="#maquinas">Voltar para as máquinas</a>
      <div class="titulo"><p class="etiquetas"><span class="cod">Código ${cod(m)}</span><span>${esc(m.categoria)}</span>${SELO[m.status] ? `<span class="${esc(m.status)}">${SELO[m.status]}</span>` : ''}</p><h1>${esc(m.nome)}</h1>
        <p class="sub">${[m.ano && `Ano ${esc(m.ano)}`, m.horas != null && `${numero(m.horas)} horas de uso`, m.cidade && esc(m.cidade)].filter(Boolean).join(', ') || 'Usada de procedência e com preço justo'}</p></div>
      <div class="palco" tabindex="0" aria-label="Fotos principais">${destaques.length ? destaques.map((f, i) => `<img src="${esc(f)}" alt="${esc(m.nome)}, foto ${i + 1}" data-pos="${[0, 1, -1][i]}" style="object-position:${focoDe(m, f)}" draggable="false">`).join('') : '<img class="sem" src="assets/logo.svg" alt="Fotos em breve" data-pos="0">'}</div>
      ${muitas ? `<div class="controles">${seta('ant', 'Foto anterior', 'M15 5l-7 7 7 7')}<button type="button" class="pausa">Pausar</button>${seta('prox', 'Próxima foto', 'M9 5l7 7-7 7')}</div>` : ''}</section>
    <section class="ficha">
      ${dados.length ? `<dl class="dados-grade" style="--colunas:${dados.length < 4 ? dados.length : dados.length % 4 === 0 ? 4 : 3}">${dados.map(([n, v]) => `<div><dt>${esc(n)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      <div class="texto"><h2>Máquina usada, <span>de procedência</span> e com preço justo.</h2><p>${esc(m.descricao || resumo(m))}</p></div>
      <div class="chamada"><div class="chamada-texto">
        <h2>${vendida ? 'Esta já foi. A próxima pode ser sua!' : 'Gostou dela? <span>Descubra o valor agora!</span>'}</h2>
        <p>${vendida ? 'Conte o que você procura e a gente ajuda a encontrar uma parecida.' : 'A mensagem já vai pronta, com o link desta máquina. É só tocar no botão e enviar.'}</p>
        ${verde}
        <p class="local">${vendida ? '' : 'Por política da empresa, não divulgamos valores no site. '}Somos de Matupá/MT e atendemos toda a região do Nortão.</p>
        <button type="button" class="link" id="copiar">Copiar link desta máquina</button></div>
        <div class="conversa" aria-hidden="true"><div class="conversa-topo"><img src="assets/icone.svg" alt=""><div><b>Máquinas Nortão</b><small>(66) 99227-0456</small></div></div>
          <div class="balao meu">${fotos[0] ? `<img src="${esc(fotos[0])}" alt="">` : ''}${vendida ? 'Olá! Vocês têm outra parecida com esta?' : 'Olá! Vi esta máquina no site e quero saber o valor e mais informações:'}<b>${esc(m.nome)}</b>Código ${cod(m)}</div>
          <div class="balao digitando"><i></i><i></i><i></i></div></div></div>
      ${fotos.length ? `<div class="galeria"><div class="galeria-topo"><h2>Mais fotos da máquina</h2><p>Toque em uma foto para ver de perto.</p></div><div class="mosaico"></div></div>` : ''}
      ${parecidas.length ? `<div class="parecidas"><h2>Do mesmo tipo</h2><div class="grade">${parecidas.map(cartao).join('')}</div></div>` : ''}</section>
    <div class="fixo">${verde}</div>
    <dialog class="ampliada" aria-label="Foto ampliada"><img alt=""><div class="controles">${fotos.length > 1 ? seta('ant', 'Foto anterior', 'M15 5l-7 7 7 7') : ''}<span class="conta" aria-live="polite"></span>${fotos.length > 1 ? seta('prox', 'Próxima foto', 'M9 5l7 7-7 7') : ''}<button type="button" class="botao fechar">Fechar</button></div></dialog>`;
  $('#copiar').onclick = async (e) => {
    try { await navigator.clipboard.writeText(linkDe(m)); e.target.textContent = 'Link copiado'; } catch { e.target.textContent = linkDe(m); }
  };
  if (fotos.length) galeria(el, m, fotos);
  if (muitas) passar(el);
  animar(el);
  if (vigia) new IntersectionObserver(([e]) => $('.fixo', el)?.classList.toggle('some', e.isIntersecting)).observe($('.chamada .verde', el));
}

// cada bloco entra em cena quando aparece na tela
const vigia = 'IntersectionObserver' in window && new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('viu'); vigia.unobserve(e.target); } }), { rootMargin: '0px 0px -7% 0px' });
function animar(p) {
  if (!vigia) return;
  p.querySelectorAll('.cartao,.dados-grade>div,.mosaico button,.titulo,.texto,.chamada,.cabeca,.contato>*,.galeria-topo,.parecidas>h2,.vazio').forEach((x) => {
    if (!x.closest('.mosaico')) x.style.setProperty('--atraso', `${([...x.parentNode.children].indexOf(x) % 6) * 80}ms`);
    x.classList.add('entra'); vigia.observe(x);
  });
}

// galeria em linhas que preenchem a largura toda, com as fotos inteiras; começa pelas que não estão no topo
let refazer = () => {};
addEventListener('resize', () => refazer());
function galeria(el, m, fotos) {
  const caixa = $('.mosaico', el), d = $('.ampliada', el), vez = [...fotos.slice(3), ...fotos.slice(0, 3)];
  const razao = vez.map(() => 9 / 16); let largura = 0, atual = 0;
  const itens = vez.map((f, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `Ampliar foto ${i + 1} de ${vez.length}`);
    const g = new Image(); g.alt = ''; g.src = f; b.append(g); b.onclick = () => { mostrar(i); d.showModal(); }; return b;
  });
  refazer = (forcar) => {
    const L = caixa.clientWidth; if (!L || (L === largura && forcar !== true)) return; largura = L;
    const alvo = L < 560 ? 270 : L < 900 ? 330 : 430, ideal = L / alvo, n = vez.length;
    // melhor divisão em linhas: todas perto da altura ideal, sem foto sobrando sozinha
    const custo = Array(n + 1).fill(Infinity), corte = Array(n + 1).fill(0); custo[0] = 0;
    for (let fim = 1; fim <= n; fim++) {
      for (let ini = fim - 1, soma = 0; ini >= 0; ini--) {
        soma += razao[ini]; const c = custo[ini] + Math.log(soma / ideal) ** 2;
        if (c < custo[fim]) { custo[fim] = c; corte[fim] = ini; }
      }
    }
    const grupos = [];
    for (let fim = n; fim > 0; fim = corte[fim]) grupos.unshift(vez.map((_, i) => i).slice(corte[fim], fim));
    caixa.replaceChildren(...grupos.map((l) => {
      const linha = document.createElement('div'); linha.className = 'linha-fotos';
      const s = l.reduce((a, i) => a + razao[i], 0); if (s * alvo * 1.5 < L) linha.style.maxWidth = `${Math.round(s * alvo * 1.5)}px`;
      l.forEach((i, k) => { itens[i].style.flex = `${razao[i]} 1 0`; itens[i].style.aspectRatio = razao[i]; itens[i].style.setProperty('--atraso', `${k * 90}ms`); linha.append(itens[i]); });
      return linha;
    }));
  };
  const mostrar = (i) => {
    atual = (i + vez.length) % vez.length; const g = $('img', d);
    g.src = vez[atual]; g.alt = `${m.nome}, foto ${atual + 1}`; $('.conta', d).textContent = `${atual + 1} de ${vez.length}`;
  };
  if (vez.length > 1) { $('.ant', d).onclick = () => mostrar(atual - 1); $('.prox', d).onclick = () => mostrar(atual + 1); }
  $('.fechar', d).onclick = () => d.close();
  d.onkeydown = (e) => { const p = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (p) { e.preventDefault(); mostrar(atual + p); } };
  let x0 = null;
  $('img', d).onpointerdown = (e) => { x0 = e.clientX; };
  $('img', d).onpointerup = (e) => { const p = x0 == null ? 0 : e.clientX - x0; x0 = null; if (Math.abs(p) > 40) mostrar(atual + (p < 0 ? 1 : -1)); };
  d.onclick = (e) => { if (e.target === d) d.close(); };
  refazer(true);
  Promise.allSettled(itens.map((b, i) => { const g = b.firstChild, ler = () => { if (g.naturalWidth) razao[i] = g.naturalWidth / g.naturalHeight; }; return g.complete ? ler() : new Promise((ok) => { g.onload = () => { ler(); ok(); }; g.onerror = ok; }); }))
    .then(() => { if (caixa.isConnected) refazer(true); });
}

// três fotos em destaque: a do meio na frente, as outras atrás; giram sozinhas
function passar(el) {
  const t = $('.palco', el), itens = [...t.children], pausa = $('.pausa', el), n = itens.length;
  let parado = matchMedia('(prefers-reduced-motion: reduce)').matches, sobre = false, i = 0, x0 = null;
  const ir = (k) => {
    i = (k + n) % n;
    itens.forEach((x, j) => { const d = (j - i + n) % n; x.dataset.pos = d === 0 ? 0 : d === n - 1 && n > 2 ? -1 : 1; });
  };
  const texto = () => { pausa.textContent = parado ? 'Passar fotos' : 'Pausar'; };
  $('.passarela .ant', el).onclick = () => ir(i - 1); $('.passarela .prox', el).onclick = () => ir(i + 1);
  pausa.onclick = () => { parado = !parado; texto(); if (!parado) ir(i + 1); };
  t.onpointerenter = (e) => { sobre = e.pointerType === 'mouse'; }; t.onpointerleave = () => { sobre = false; };
  t.onpointerdown = (e) => { x0 = e.clientX; };
  t.onpointerup = (e) => {
    const d = x0 == null ? 0 : e.clientX - x0; x0 = null;
    if (Math.abs(d) > 36) ir(i + (d < 0 ? 1 : -1));
    else { const k = itens.indexOf(e.target); if (k >= 0 && k !== i) ir(k); }
  };
  t.onpointercancel = () => { x0 = null; };
  t.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); ir(i + d); } };
  relogio = setInterval(() => { if (!parado && !sobre && !document.hidden && !document.querySelector('dialog[open]')) ir(i + 1); }, 2500);
  texto();
}

function rota() {
  const h = location.hash.slice(1);
  clearInterval(relogio);
  if (h.startsWith('maquina-')) { abrir(h.slice(8)); scrollTo({ top: 0, behavior: 'instant' }); return; }
  $('#maquina').hidden = true; $('#inicio').hidden = false; document.title = TITULO;
  if (h === 'maquinas') $('#maquinas').scrollIntoView({ behavior: 'instant' });
}

async function carregar() {
  falhou = false;
  $('#grade').innerHTML = '<div class="esqueleto"></div>'.repeat(4);
  try {
    const r = await fetch(`${MN.url}/rest/v1/mn_maquinas?select=*&publicada=eq.true&order=criada_em.desc&limit=1000`, { headers: { apikey: MN.chave }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(r.status);
    maquinas = await r.json();
  } catch { falhou = true; }
  listar(); rota(); animar($('#inicio'));
}

$('#categorias').onclick = (e) => { const b = e.target.closest('button'); if (b) { categoria = b.dataset.c; $('#f-marca').value = ''; $('#f-ano').value = ''; listar(); animar($('#grade')); } };
['#f-marca', '#f-ano', '#f-ordem', '#f-vendidas'].forEach((s) => $(s).addEventListener('change', listar));
$('#busca').addEventListener('input', listar);
$('#busca-form').onsubmit = (e) => { e.preventDefault(); listar(); $('#maquinas').scrollIntoView(); };
$('#limpar').onclick = () => { categoria = ''; $('#f-marca').value = ''; $('#f-ano').value = ''; $('#busca').value = ''; listar(); };
$('#grade').addEventListener('click', (e) => { if (e.target.id === 'tentar') carregar(); });
addEventListener('hashchange', rota);
carregar();
}
