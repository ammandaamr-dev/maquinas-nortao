{
const $ = (s, p = document) => p.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const db = supabase.createClient(MN.url, MN.chave, { auth: { storageKey: 'mn-admin' } });
const CAMPOS = ['nome', 'categoria', 'marca', 'modelo', 'ano', 'horas', 'cidade', 'descricao', 'status'];
let maquinas = [], atual = null, fotos = [], removidas = [], ocupado = 0, sujo = false, sessaoIA = 0;

let relogio;
function avisar(t, erro) {
  const a = $('#aviso'); a.textContent = t; a.className = erro ? 'erro' : ''; a.hidden = false;
  clearTimeout(relogio); relogio = setTimeout(() => { a.hidden = true; }, erro ? 7000 : 3500);
}
const urlFoto = (f) => (/^(https:\/\/|fotos\/|blob:)/.test(f?.url || '') ? f.url : '');

// ---------- entrada
async function conferir(sessao) {
  let admin = false;
  if (sessao) {
    const { data, error } = await db.from('mn_admins').select('user_id').maybeSingle();
    if (error) { avisar('Sem conexão com o banco. Recarregue a página.', true); return; }
    admin = !!data;
    if (!admin) { await db.auth.signOut({ scope: 'local' }); $('#erro-entrar').textContent = 'Este login não tem acesso à administração.'; }
  }
  $('#tela-entrar').hidden = admin; $('#tela-painel').hidden = !admin;
  if (admin) carregar();
}
$('#form-entrar').onsubmit = async (e) => {
  e.preventDefault();
  const b = $('#form-entrar button'); b.disabled = true; $('#erro-entrar').textContent = '';
  const { data, error } = await db.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#senha').value });
  b.disabled = false; $('#senha').value = '';
  if (error) { $('#erro-entrar').textContent = error.status === 400 ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar agora. Tente de novo.'; return; }
  conferir(data.session);
};
$('#sair').onclick = async () => { await db.auth.signOut({ scope: 'local' }); location.reload(); };

// ---------- trocar senha
const telaSenha = $('#senha-tela'), camposSenha = ['#s-atual', '#s-nova', '#s-repete'];
const verSenha = () => camposSenha.forEach((c) => { $(c).type = $('#s-ver').checked ? 'text' : 'password'; });
$('#trocar').onclick = async () => {
  const { data } = await db.auth.getSession(); if (!data.session) { location.reload(); return; }
  $('#s-email').value = data.session.user.email; $('#s-erro').textContent = ''; telaSenha.showModal(); $('#s-atual').focus();
};
$('#s-ver').onchange = verSenha;
$('#s-cancelar').onclick = () => telaSenha.close();
telaSenha.onclose = () => { $('#form-senha').reset(); verSenha(); };
$('#form-senha').onsubmit = async (e) => {
  e.preventDefault();
  const falhar = (t, c) => { $('#s-erro').textContent = t; if (c) $(c).focus(); };
  const antiga = $('#s-atual').value, nova = $('#s-nova').value, b = $('#s-salvar');
  if (nova !== $('#s-repete').value) return falhar('As duas senhas novas estão diferentes.', '#s-repete');
  if (nova === antiga) return falhar('A senha nova precisa ser diferente da atual.', '#s-nova');
  falhar(''); b.disabled = true;
  try {
    const entrou = await db.auth.signInWithPassword({ email: $('#s-email').value, password: antiga });
    if (entrou.error) return falhar(entrou.error.status === 400 ? 'A senha atual não confere.' : 'Não foi possível conferir agora. Tente de novo.', '#s-atual');
    const { error } = await db.auth.updateUser({ password: nova });
    if (error) return falhar(error.code === 'weak_password' ? 'Essa senha é fraca. Misture letras, números e símbolos.' : 'Não foi possível trocar agora. A senha antiga continua valendo.', '#s-nova');
    telaSenha.close(); avisar('Senha trocada. Use a nova na próxima vez.');
  } catch { falhar('Sem conexão. Tente de novo.'); } finally { b.disabled = false; }
};

// ---------- dados privados (tabela mn_controle, só administradores leem)
const PRIV = ['cliente', 'numero', 'contato', 'preco', 'anotacoes'];
let controle = {}, filtro = 'todas';
const reais = (v) => (v == null || v === '' ? '' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }));
// aceita 380000, 380.000, 380.000,50, R$ 380 mil e 1,2 milhão; devolve null se vazio e NaN se não entender
function lerPreco(t) {
  let s = String(t).toLowerCase().replace(/r\$|\s/g, ''); if (!s) return null;
  let vezes = 1;
  if (/(milhão|milhao|milhões|milhoes|mi)$/.test(s)) vezes = 1e6; else if (/mil$/.test(s)) vezes = 1e3;
  s = s.replace(/(milhão|milhao|milhões|milhoes|mil|mi)$/, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^\d+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (!/^\d+\.\d{1,2}$/.test(s)) return NaN;
  return Math.round(Number(s) * vezes * 100) / 100;
}
function lerPrivado(caixa) {
  const d = {};
  PRIV.forEach((c) => { const v = $(`[data-p=${c}]`, caixa).value.trim(); d[c] = c === 'preco' ? lerPreco(v) : v || null; });
  return d;
}
function encherPrivado(caixa, d = {}) { PRIV.forEach((c) => { $(`[data-p=${c}]`, caixa).value = c === 'preco' ? reais(d[c]) : d[c] ?? ''; }); }
async function salvarPrivado(id, d) {
  controle[id] = d; // já vale na tela, mesmo se abrir o editor antes de o banco responder
  const { error } = await db.from('mn_controle').upsert({ maquina_id: id, ...d, atualizada_em: new Date().toISOString() });
  return !error;
}
function zap(n) { let d = String(n || '').replace(/\D/g, ''); if (d.length === 10 || d.length === 11) d = '55' + d; return d.length >= 12 && d.length <= 13 ? `https://wa.me/${d}` : ''; }

// ---------- lista
async function carregar() {
  const [a, b] = await Promise.all([db.from('mn_maquinas').select('*').order('codigo', { ascending: false }), db.from('mn_controle').select('*')]);
  if (a.error || b.error) { avisar('Não foi possível carregar as máquinas.', true); return; }
  maquinas = a.data; controle = Object.fromEntries(b.data.map((c) => [c.maquina_id, c])); listar();
}
const cod = (m) => String(m.codigo ?? '').padStart(4, '0');
const simples = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const FILTROS = { todas: ['Todas', () => true], site: ['No site', (m) => m.publicada], fora: ['Fora do site', (m) => !m.publicada], vendida: ['Vendidas', (m) => m.status === 'vendida'] };
function resumir() { $('#resumo').innerHTML = Object.entries(FILTROS).map(([k, [n, f]]) => `<button type="button" data-f="${k}" aria-pressed="${k === filtro}">${n}<b>${maquinas.filter(f).length}</b></button>`).join(''); }
const ICONE = {
  zap: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3a9 9 0 0 0-7.700 13.600L3 21l4.500-1.200A9 9 0 1 0 12 3z"/><path d="M8.500 12h.01M12 12h.01M15.500 12h.01" stroke-width="2.800"/></svg>',
  lapis: '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"><path d="M4 20l1-4.500L16 4.500a2 2 0 0 1 3 0l.500.500a2 2 0 0 1 0 3L8.500 19z"/></svg>',
  pessoa: '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/></svg>',
  cadeado: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2.500"/><path d="M8 11V7.500a4 4 0 0 1 8 0V11"/></svg>',
};
const iniciais = (n) => { const p = String(n || '').trim().split(/\s+/).filter(Boolean); return p.length ? (p[0][0] + (p.length > 1 ? p.at(-1)[0] : '')).toUpperCase() : ''; };
function bonito(n) { const m = String(n || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').match(/^(\d{2})(\d{4,5})(\d{4})$/); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : n || ''; }
// cartão do cliente: leitura rápida; os campos só abrem em Editar dados
function cartao(m, aberto) {
  const c = controle[m.id] || {}, u = zap(c.numero), tem = PRIV.some((k) => c[k] != null && c[k] !== '');
  const oi = `Olá${c.cliente ? `, ${c.cliente.split(' ')[0]}` : ''}! Aqui é da Máquinas Nortão. É sobre a máquina ${cod(m)}, ${m.nome}.`;
  const editar = `<button type="button" class="acao" data-abrir aria-expanded="${!!aberto}" aria-controls="dados-${esc(m.id)}">${ICONE.lapis}${aberto ? 'Pronto' : tem ? 'Editar dados' : 'Adicionar cliente'}</button>`;
  return `<span class="avatar">${esc(iniciais(c.cliente)) || ICONE.pessoa}</span>
    <div class="quem"><p class="so">${ICONE.cadeado}Só você vê</p><b>${esc(c.cliente || (tem ? 'Cliente sem nome' : 'Nenhum cliente ainda'))}</b>${c.numero || c.contato ? `<span>${[bonito(c.numero), c.contato].filter(Boolean).map(esc).join(' · ')}</span>` : ''}</div>
    ${c.preco != null ? `<div class="valor"><span>Preço</span><b>${reais(c.preco)}</b></div>` : ''}
    <div class="acoes-cli">${u ? `<a class="acao zap" href="${u}?text=${encodeURIComponent(oi)}" target="_blank" rel="noopener">${ICONE.zap}WhatsApp</a>` : ''}${editar}</div>
    ${c.anotacoes ? `<p class="nota">${esc(c.anotacoes)}</p>` : ''}`;
}
function listar() {
  const nomes = { disponivel: 'Disponível', reservada: 'Reservada', vendida: 'Vendida' };
  resumir();
  const q = simples($('#procura').value.trim()), digitos = q.replace(/\D/g, '');
  const vis = maquinas.filter(FILTROS[filtro][1]).filter((m) => {
    if (!q) return true; const c = controle[m.id] || {};
    return simples([cod(m), m.nome, m.categoria, m.marca, m.modelo, c.cliente, c.numero, c.contato].join(' ')).includes(q) || (digitos.length > 3 && String(c.numero || '').replace(/\D/g, '').includes(digitos));
  });
  $('#lista').innerHTML = vis.map((m) => `<article class="linha ${m.publicada ? '' : 'fora'}" data-id="${esc(m.id)}">
    <div class="cima"><span class="bola"><span class="oculto">Código </span>${cod(m)}</span><img class="mini" src="${esc(urlFoto(m.fotos[0]) || 'assets/logo-branca.svg')}" alt="" ${m.fotos[0] ? '' : 'style="object-fit:contain;padding:10px"'}>
    <div><h3>${esc(m.nome)}</h3><p>${[m.categoria, m.ano, m.horas != null && `${m.horas.toLocaleString('pt-BR')} h`].filter(Boolean).map(esc).join(' · ')}</p></div>
    <label class="chave"><input type="checkbox" role="switch" data-site ${m.publicada ? 'checked' : ''}><span>${m.publicada ? 'Aparece no site' : 'Não aparece'}</span></label>
    <div class="fim" style="display:flex;gap:10px"><select aria-label="Situação de ${esc(m.nome)}">${Object.entries(nomes).map(([v, n]) => `<option value="${v}" ${v === m.status ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <button class="botao" type="button">Editar máquina</button></div></div>
    <div class="cliente" data-cartao>${cartao(m)}</div>
    <div class="privado" id="dados-${esc(m.id)}" hidden>
      <label class="campo">Nome do cliente<input data-p="cliente" maxlength="120" autocomplete="off"></label>
      <label class="campo">Número do cliente<input data-p="numero" maxlength="40" autocomplete="off" inputmode="tel"></label>
      <label class="campo">Outro contato<input data-p="contato" maxlength="160" autocomplete="off"></label>
      <label class="campo">Preço<input data-p="preco" maxlength="24" autocomplete="off" placeholder="R$"></label>
      <label class="campo cheio">Anotações<textarea data-p="anotacoes" maxlength="4000"></textarea></label>
    </div></article>`).join('')
    || (maquinas.length ? '<div class="vazio"><h3>Nenhuma máquina aqui.</h3><p>Troque o filtro ou apague a busca.</p></div>' : '<div class="vazio"><img src="assets/escavadeira-lado.webp" alt=""><h3>Nenhuma máquina ainda.</h3><p>Toque em Nova máquina, escolha as fotos e deixe a IA começar o cadastro.</p></div>');
  for (const l of $('#lista').querySelectorAll('.linha')) encherPrivado(l, controle[l.dataset.id]);
  $('#marcas').innerHTML = [...new Set(maquinas.map((m) => m.marca).filter(Boolean))].map((v) => `<option value="${esc(v)}">`).join('');
}
$('#resumo').onclick = (e) => { const b = e.target.closest('button'); if (b) { filtro = b.dataset.f; listar(); $(`[data-f=${filtro}]`).focus(); } };
$('#procura').oninput = listar;
$('#lista').addEventListener('click', (e) => {
  const b = e.target.closest('[data-abrir]'); if (!b) return;
  const l = b.closest('.linha'), m = maquinas.find((x) => x.id === l.dataset.id), caixa = $('.privado', l);
  caixa.hidden = !caixa.hidden; $('[data-cartao]', l).innerHTML = cartao(m, !caixa.hidden);
  (caixa.hidden ? $('[data-abrir]', l) : $('[data-p]', caixa)).focus();
});
$('#lista').onclick = (e) => { if (e.target.matches('.botao')) editar(maquinas.find((m) => m.id === e.target.closest('.linha').dataset.id)); };
async function mudar(m, novo, ok) {
  const { error } = await db.from('mn_maquinas').update({ ...novo, atualizada_em: new Date().toISOString() }).eq('id', m.id);
  if (error) { avisar('Não foi possível mudar. Tente de novo.', true); return false; }
  Object.assign(m, novo); avisar(ok); resumir(); return true;
}
$('#lista').onchange = async (e) => {
  const el = e.target, l = el.closest('.linha'), m = maquinas.find((x) => x.id === l.dataset.id);
  if (el.matches('[data-site]')) {
    const v = el.checked; el.disabled = true;
    if (!await mudar(m, { publicada: v }, v ? 'Pronto, já aparece no site.' : 'Pronto, saiu do site.')) el.checked = !v;
    el.disabled = false; l.classList.toggle('fora', !el.checked); el.nextElementSibling.textContent = el.checked ? 'Aparece no site' : 'Não aparece';
  } else if (el.matches('select')) {
    if (!await mudar(m, { status: el.value }, 'Situação atualizada.')) el.value = m.status;
  } else if (el.dataset.p) {
    const d = lerPrivado(l);
    if (Number.isNaN(d.preco)) { avisar('Não entendi o preço. Escreva assim: 380.000', true); return; }
    // se o próximo toque já foi num botão do cartão, redesenha só depois dele
    const desenharCartao = () => setTimeout(() => { $('[data-cartao]', l).innerHTML = cartao(m, !$('.privado', l).hidden); }, 250);
    if (await salvarPrivado(m.id, d)) { if (el.dataset.p === 'preco') el.value = reais(d.preco); desenharCartao(); avisar('Salvo.'); }
    else avisar('Não foi possível salvar. Confira a internet e tente de novo.', true);
  }
};

// ---------- editor
function linhaDetalhe(d = {}) {
  const el = document.createElement('div'); el.className = 'detalhe';
  el.innerHTML = '<input aria-label="Nome do detalhe" placeholder="Ex.: Potência" maxlength="60"><input aria-label="Valor do detalhe" placeholder="Ex.: 150 cv" maxlength="200"><button type="button" class="link">Tirar</button>';
  el.children[0].value = d.nome || ''; el.children[1].value = d.valor || '';
  el.children[2].onclick = () => { el.remove(); sujo = true; };
  $('#detalhes').append(el); return el;
}
function editar(m) {
  sessaoIA++;
  fotos.forEach((f) => f.blob && URL.revokeObjectURL(f.url));
  atual = m || null; removidas = []; sujo = false;
  fotos = (m?.fotos || []).map((f) => ({ ...f }));
  const cats = [...new Set([...MN.categorias, m?.categoria].filter(Boolean))];
  $('#c-categoria').innerHTML = '<option value="">Escolha ou use a IA</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join('');
  CAMPOS.forEach((c) => { $('#c-' + c).value = m?.[c] ?? (c === 'status' ? 'disponivel' : ''); });
  $('#c-publicada').checked = m ? m.publicada : true; $('#c-destaque').checked = !!m?.destaque;
  $('#detalhes').innerHTML = ''; (m?.detalhes || []).forEach(linhaDetalhe);
  encherPrivado($('#privado'), controle[m?.id]);
  $('#titulo-editor').textContent = m ? 'Editar máquina' : 'Nova máquina';
  $('#excluir').hidden = !m;
  $('#ia-texto').textContent = m ? 'Adicione uma foto nova para usar a IA de novo.' : 'Adicione uma foto e a IA identifica a categoria, a marca e o modelo.';
  desenharFotos(); $('#lista-tela').hidden = true; $('#editor').hidden = false; scrollTo(0, 0);
}
function fechar() { $('#editor').hidden = true; $('#lista-tela').hidden = false; sujo = false; sessaoIA++; scrollTo(0, 0); }
let avisouSair = false;
$('#nova').onclick = () => editar();
$('#cancelar').onclick = () => {
  if (sujo && !avisouSair) { avisouSair = true; avisar('Há mudanças não salvas. Toque de novo para sair sem salvar.', true); setTimeout(() => { avisouSair = false; }, 6000); return; }
  avisouSair = false; fechar();
};
$('#mais-detalhe').onclick = () => linhaDetalhe().firstElementChild.focus();
$('#editor').addEventListener('input', () => { sujo = true; });
addEventListener('beforeunload', (e) => { if (sujo) e.preventDefault(); });

function desenharFotos() {
  $('#fotos').innerHTML = fotos.map((f, i) => `<figure><img src="${esc(urlFoto(f))}" alt="Foto ${i + 1}"><figcaption>${i ? `<button type="button" class="link" data-capa="${i}">Usar de capa</button>` : '<span>Capa</span>'}<button type="button" class="link" data-tirar="${i}">Tirar</button></figcaption></figure>`).join('');
  $('#ia-botao').disabled = !fotos.some((f) => f.ia) || ocupado > 0;
  $('#salvar').disabled = ocupado > 0;
}
$('#fotos').onclick = (e) => {
  const { capa, tirar } = e.target.dataset;
  if (capa) fotos.unshift(...fotos.splice(capa, 1));
  else if (tirar) { const [f] = fotos.splice(tirar, 1); if (f.caminho) removidas.push(f.caminho); }
  else return;
  sujo = true; desenharFotos();
};
async function receber(lista) {
  const arqs = [...lista].filter((a) => a.type.startsWith('image/') || /\.(heic|heif)$/i.test(a.name));
  if (!arqs.length) return;
  const sessao = sessaoIA;
  ocupado++; sujo = true; desenharFotos();
  for (const [i, a] of arqs.entries()) {
    $('#ia-texto').textContent = `Colocando a marca d'água: foto ${i + 1} de ${arqs.length}`;
    try {
      const r = await marcarFoto(a);
      if (sessao !== sessaoIA) break;
      fotos.push({ url: URL.createObjectURL(r.foto), blob: r.foto, ia: r.ia, arq: a }); desenharFotos();
    } catch (e) { avisar(`${a.name}: ${e.message}`, true); }
  }
  ocupado--; desenharFotos();
  if (sessao !== sessaoIA) return;
  $('#ia-texto').textContent = 'Fotos prontas com a marca d\'água.';
  if (fotos.some((f) => f.ia && !f.vista)) identificar();
}
$('#arquivos').onchange = (e) => { receber(e.target.files); e.target.value = ''; };
const soltar = $('#soltar');
['dragover', 'dragleave', 'drop'].forEach((t) => soltar.addEventListener(t, (e) => { e.preventDefault(); soltar.classList.toggle('sobre', t === 'dragover'); if (t === 'drop') receber(e.dataTransfer.files); }));

// ---------- IA
const base64 = (b) => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = erro; r.readAsDataURL(b); });
async function identificar() {
  const novas = [...fotos.filter((f) => f.ia && !f.vista), ...fotos.filter((f) => f.ia && f.vista)].slice(0, 10); if (!novas.length) return;
  const sessao = sessaoIA; ocupado++; desenharFotos(); $('#ia-texto').textContent = 'A IA está olhando as fotos e procurando números de série.';
  try {
    const { data: { session } } = await db.auth.getSession();
    const r = await fetch(`${MN.url}/functions/v1/mn-identificar`, {
      method: 'POST', signal: AbortSignal.timeout(90000), headers: { apikey: MN.chave, Authorization: `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fotos: await Promise.all(novas.map((f) => base64(f.ia))), texto: [$('#c-nome').value, $('#c-descricao').value].filter(Boolean).join('\n') }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.erro);
    if (sessao !== sessaoIA) return;
    // borra os números de série e refaz a marca d'água
    const series = Array.isArray(d.series) ? d.series : []; let borradas = 0;
    for (const [i, f] of novas.entries()) {
      const caixas = series.filter((s) => s.foto === i + 1 && [s.x, s.y, s.l, s.a].every((v) => v >= 0 && v <= 1));
      if (caixas.length) {
        const r = await marcarFoto(f.arq, caixas); if (sessao !== sessaoIA) return;
        URL.revokeObjectURL(f.url); Object.assign(f, { blob: r.foto, url: URL.createObjectURL(r.foto) }); borradas++;
      }
      // centro da máquina vira o ponto do recorte quadrado das fotos em destaque
      const c = (Array.isArray(d.focos) ? d.focos : []).find((q) => q.foto === i + 1 && [q.x, q.y].every((v) => v >= 0 && v <= 1));
      if (c) {
        const b = await createImageBitmap(f.blob), lado = Math.min(b.width, b.height);
        const p = (v, t) => (t - lado < 1 ? 50 : Math.round(Math.min(1, Math.max(0, (v * t - lado / 2) / (t - lado))) * 100));
        f.foco = [p(c.x, b.width), p(c.y, b.height)]; b.close();
      }
      f.vista = true;
    }
    // da foto mais importante para a menos importante, só quando todas são novas
    const ordem = Array.isArray(d.ordem) ? d.ordem : [];
    if (!atual && novas.length === fotos.length && ordem.length === novas.length && new Set(ordem).size === novas.length && ordem.every((n) => novas[n - 1])) fotos = ordem.map((n) => novas[n - 1]);
    // só preenche o que está vazio: o que a Amanda digitou vale mais
    ['categoria', 'marca', 'modelo', 'nome'].forEach((c) => { const el = $('#c-' + c); if (!el.value && d[c]) el.value = d[c]; });
    sujo = true;
    $('#ia-texto').textContent = `${{ alta: 'Identificada', media: 'Provável, confira', baixa: 'Tenho dúvida, confira' }[d.confianca] || 'Confira'}: ${[d.categoria, d.marca, d.modelo].filter(Boolean).join(' ')}. ${d.observacao || ''} ${borradas ? `Borrei número de série em ${borradas} ${borradas === 1 ? 'foto' : 'fotos'}.` : 'Não vi número de série.'} Confira as fotos antes de salvar.`;
  } catch (e) {
    if (sessao === sessaoIA) $('#ia-texto').textContent = e.message && !/fetch/i.test(e.message) ? e.message : 'A IA não respondeu. Tente de novo ou preencha você mesma, e confira se aparece número de série nas fotos.';
  } finally { ocupado--; desenharFotos(); }
}
$('#ia-botao').onclick = identificar;

// ---------- salvar e excluir
const inteiro = (v) => { const d = String(v).replace(/\D/g, ''); return d ? Number(d) : null; };
$('#editor').onsubmit = async (e) => {
  e.preventDefault(); if (ocupado) return;
  const texto = (c) => $('#c-' + c).value.trim() || null;
  const ano = inteiro($('#c-ano').value);
  if (!texto('nome')) { avisar('Coloque um nome para o anúncio.', true); $('#c-nome').focus(); return; }
  if (ano && (ano < 1950 || ano > 2100)) { avisar('Confira o ano da máquina.', true); $('#c-ano').focus(); return; }
  const privado = lerPrivado($('#privado'));
  if (Number.isNaN(privado.preco)) { avisar('Não entendi o preço. Escreva assim: 380.000', true); $('#privado [data-p=preco]').focus(); return; }
  const sobra = [...$('#detalhes').children].map((l) => ({ nome: l.children[0].value.trim(), valor: l.children[1].value.trim() })).filter((d) => d.nome && d.valor);
  const b = $('#salvar'); ocupado++; b.disabled = true; b.textContent = 'Salvando';
  const enviadas = [];
  try {
    const id = atual?.id || crypto.randomUUID();
    for (const f of fotos) if (f.blob) {
      const caminho = `${id}/${crypto.randomUUID()}.jpg`;
      const { error } = await db.storage.from('mn-fotos').upload(caminho, f.blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (error) throw error;
      enviadas.push(caminho);
      Object.assign(f, { novoCaminho: caminho, novaUrl: db.storage.from('mn-fotos').getPublicUrl(caminho).data.publicUrl });
    }
    const linha = {
      nome: texto('nome'), categoria: texto('categoria') || 'Outras', marca: texto('marca'), modelo: texto('modelo'), ano,
      horas: inteiro($('#c-horas').value), preco: null, cidade: texto('cidade'), descricao: texto('descricao'),
      status: $('#c-status').value, detalhes: sobra, publicada: $('#c-publicada').checked, destaque: $('#c-destaque').checked,
      fotos: fotos.map((f) => ({ ...(f.blob ? { url: f.novaUrl, caminho: f.novoCaminho } : { url: f.url, ...(f.caminho && { caminho: f.caminho }) }), ...(f.foco && { foco: f.foco }) })),
      atualizada_em: new Date().toISOString(),
    };
    const { error } = atual ? await db.from('mn_maquinas').update(linha).eq('id', id) : await db.from('mn_maquinas').insert({ id, ...linha });
    if (error) throw error;
    const guardou = await salvarPrivado(id, privado);
    if (removidas.length) await db.storage.from('mn-fotos').remove(removidas);
    fechar(); await carregar();
    if (guardou) avisar(linha.publicada ? 'Máquina salva e visível no site.' : 'Máquina salva, fora do site.');
    else avisar('A máquina foi salva, mas os dados do cliente não. Preencha de novo na lista.', true);
  } catch (erro) {
    console.error(erro);
    if (enviadas.length) db.storage.from('mn-fotos').remove(enviadas);
    avisar('Não foi possível salvar. Nada foi perdido: tente de novo.', true);
  } finally { ocupado--; b.disabled = false; b.textContent = 'Salvar máquina'; }
};
$('#excluir').onclick = () => $('#confirma').showModal();
$('#confirma').onclose = async () => {
  if ($('#confirma').returnValue !== 'sim' || !atual) return;
  $('#confirma').returnValue = '';
  const caminhos = (atual.fotos || []).map((f) => f.caminho).filter(Boolean);
  const { error } = await db.from('mn_maquinas').delete().eq('id', atual.id);
  if (error) { avisar('Não foi possível excluir.', true); return; }
  if (caminhos.length) await db.storage.from('mn-fotos').remove(caminhos);
  fechar(); avisar('Máquina excluída.'); carregar();
};

db.auth.getSession().then(({ data }) => conferir(data.session));
}
