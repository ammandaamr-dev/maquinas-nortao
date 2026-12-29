{
const $ = (s, p = document) => p.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plano = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dinheiro = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const numero = (v) => Number(v).toLocaleString('pt-BR');
const zap = (t) => `https://wa.me/${MN.zap}?text=${encodeURIComponent(t)}`;
const urlFoto = (f) => (/^(https:\/\/|fotos\/)/.test(f?.url || '') ? f.url : '');
const SELO = { reservada: 'Reservada', vendida: 'Vendida' };
const TITULO = document.title;
let maquinas = [], categoria = '', falhou = false;

document.querySelectorAll('[data-zap]').forEach((a) => { a.href = zap(a.dataset.zap || 'Olá! Vim pelo site da Máquinas Nortão.'); });

const preco = (m) => (m.preco > 0 ? dinheiro(m.preco) : 'Preço sob consulta');
const fotosDe = (m) => (Array.isArray(m.fotos) ? m.fotos : []).map(urlFoto).filter(Boolean);

function cartao(m) {
  const foto = fotosDe(m)[0];
  const dados = [m.ano, m.horas != null && `${numero(m.horas)} h`, m.cidade].filter(Boolean).map(esc).join(' · ');
  const selo = SELO[m.status] || (m.destaque ? 'Destaque' : '');
  return `<a class="cartao ${esc(m.status)}" href="#maquina-${esc(m.id)}">
    <div class="foto">${foto ? `<img src="${esc(foto)}" alt="${esc(m.nome)}" loading="lazy">` : '<img class="sem" src="assets/logo-branca.svg" alt="">'}
    ${selo ? `<span class="selo ${esc(m.status)}">${selo}</span>` : ''}</div>
    <div class="info"><span class="tipo">${esc(m.categoria)}</span><h3>${esc(m.nome)}</h3>
    ${dados ? `<p class="dados">${dados}</p>` : ''}<p class="preco">${m.status === 'vendida' ? 'Vendida' : preco(m)}</p></div></a>`;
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
    menor: (a, z) => fim(a.preco, Infinity) - fim(z.preco, Infinity) || 0,
    maior: (a, z) => fim(z.preco, -1) - fim(a.preco, -1),
    ano: (a, z) => fim(z.ano, 0) - fim(a.ano, 0),
    horas: (a, z) => fim(a.horas, 1e12) - fim(z.horas, 1e12),
  };
  const lista = base().filter((m) => {
    if (categoria && m.categoria !== categoria) return false;
    if (marca && m.marca !== marca) return false;
    if (ano && !(m.ano >= ano)) return false;
    const t = plano([m.nome, m.categoria, m.marca, m.modelo, m.ano, m.cidade, m.descricao].join(' '));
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
  const fotos = fotosDe(m), muitas = fotos.length > 1;
  const dados = [['Categoria', m.categoria], ['Marca', m.marca], ['Modelo', m.modelo], ['Ano', m.ano], ['Horas de uso', m.horas != null ? `${numero(m.horas)} h` : ''], ['Localização', m.cidade]].filter((d) => d[1]);
  const extras = (Array.isArray(m.detalhes) ? m.detalhes : []).filter((d) => d?.nome && d?.valor);
  const parecidas = maquinas.filter((x) => x.id !== m.id && x.status !== 'vendida' && x.categoria === m.categoria).slice(0, 4);
  const link = location.href.split('#')[0] + '#maquina-' + m.id;
  const seta = (c, n, d) => `<button type="button" class="seta ${c}" aria-label="${n}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></button>`;
  el.innerHTML = `<section class="ficha"><a class="voltar" href="#maquinas">Voltar para as máquinas</a>
    <div class="ficha-grade"><div class="galeria"><div style="position:relative"><div class="trilho" tabindex="0" aria-label="Fotos">${fotos.length ? fotos.map((f, i) => `<img src="${esc(f)}" alt="${esc(m.nome)}, foto ${i + 1}" ${i ? 'loading="lazy"' : ''}>`).join('') : '<img src="assets/logo.svg" alt="Sem foto por enquanto" style="padding:18%">'}</div>
      ${muitas ? seta('ant', 'Foto anterior', 'M15 5l-7 7 7 7') + seta('prox', 'Próxima foto', 'M9 5l7 7-7 7') : ''}</div>
      ${muitas ? `<div class="minis">${fotos.map((f, i) => `<button type="button" aria-label="Ver foto ${i + 1}" aria-current="${!i}"><img src="${esc(f)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}</div>
    <div class="resumo">${SELO[m.status] ? `<span class="selo ${esc(m.status)}">${SELO[m.status]}</span>` : ''}<h1>${esc(m.nome)}</h1>
      ${m.status === 'vendida' ? '' : `<p class="preco">${preco(m)}</p>`}
      <dl>${dados.map(([n, v]) => `<div><dt>${n}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <a class="botao grande" href="${esc(zap(m.status === 'vendida' ? `Olá! Vi no site que a ${m.nome} foi vendida. Vocês têm outra parecida?` : `Olá! Tenho interesse nesta máquina: ${m.nome}. ${link}`))}" target="_blank" rel="noopener">${m.status === 'vendida' ? 'Quero uma parecida' : 'Tenho interesse'}</a>
      <button type="button" class="link" id="copiar">Copiar link desta máquina</button></div></div>
    <div class="texto">${extras.length ? `<h2>Mais detalhes</h2><ul class="lista">${extras.map((d) => `<li><span>${esc(d.nome)}</span><b>${esc(d.valor)}</b></li>`).join('')}</ul>` : ''}
      ${m.descricao ? `<h2>Sobre a máquina</h2><p>${esc(m.descricao)}</p>` : ''}</div>
    ${parecidas.length ? `<div class="parecidas"><h2>Do mesmo tipo</h2><div class="grade">${parecidas.map(cartao).join('')}</div></div>` : ''}</section>`;
  $('#copiar').onclick = async (e) => {
    try { await navigator.clipboard.writeText(link); e.target.textContent = 'Link copiado'; } catch { e.target.textContent = link; }
  };
  if (muitas) {
    const t = $('.trilho', el), minis = [...el.querySelectorAll('.minis button')];
    const atual = () => Math.round(t.scrollLeft / t.clientWidth);
    const ir = (i) => t.scrollTo({ left: ((i + fotos.length) % fotos.length) * t.clientWidth });
    $('.ant', el).onclick = () => ir(atual() - 1); $('.prox', el).onclick = () => ir(atual() + 1);
    minis.forEach((b, i) => { b.onclick = () => ir(i); });
    t.onscroll = () => minis.forEach((b, i) => b.setAttribute('aria-current', i === atual()));
    t.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); ir(atual() + d); } };
  }
}

function rota() {
  const h = location.hash.slice(1);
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
  listar(); rota();
}

$('#categorias').onclick = (e) => { const b = e.target.closest('button'); if (b) { categoria = b.dataset.c; $('#f-marca').value = ''; $('#f-ano').value = ''; listar(); } };
['#f-marca', '#f-ano', '#f-ordem', '#f-vendidas'].forEach((s) => $(s).addEventListener('change', listar));
$('#busca').addEventListener('input', listar);
$('#busca-form').onsubmit = (e) => { e.preventDefault(); listar(); $('#maquinas').scrollIntoView(); };
$('#limpar').onclick = () => { categoria = ''; $('#f-marca').value = ''; $('#f-ano').value = ''; $('#busca').value = ''; listar(); };
$('#grade').addEventListener('click', (e) => { if (e.target.id === 'tentar') carregar(); });
addEventListener('hashchange', rota);
carregar();
}
