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

// ---------- lista
async function carregar() {
  const { data, error } = await db.from('mn_maquinas').select('*').order('criada_em', { ascending: false });
  if (error) { avisar('Não foi possível carregar as máquinas.', true); return; }
  maquinas = data; listar();
}
function listar() {
  const nomes = { disponivel: 'Disponível', reservada: 'Reservada', vendida: 'Vendida' };
  $('#lista').innerHTML = maquinas.map((m) => `<article class="linha" data-id="${esc(m.id)}">
    <img class="mini" src="${esc(urlFoto(m.fotos[0]) || 'assets/logo-branca.svg')}" alt="" ${m.fotos[0] ? '' : 'style="object-fit:contain;padding:10px"'}>
    <div><h3>${esc(m.nome)}</h3><p><b>${String(m.codigo ?? '').padStart(4, '0')}</b> · ${esc(m.categoria)}${m.publicada ? '' : ' · <b>Oculta do site</b>'}</p></div>
    <select aria-label="Situação de ${esc(m.nome)}">${Object.entries(nomes).map(([v, n]) => `<option value="${v}" ${v === m.status ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <button class="botao" type="button">Editar</button></article>`).join('')
    || '<div class="vazio"><img src="assets/escavadeira-lado.webp" alt=""><h3>Nenhuma máquina ainda.</h3><p>Toque em Nova máquina, escolha as fotos e deixe a IA começar o cadastro.</p></div>';
  $('#marcas').innerHTML = [...new Set(maquinas.map((m) => m.marca).filter(Boolean))].map((v) => `<option value="${esc(v)}">`).join('');
}
$('#lista').onclick = (e) => { if (e.target.matches('.botao')) editar(maquinas.find((m) => m.id === e.target.closest('.linha').dataset.id)); };
$('#lista').onchange = async (e) => {
  const m = maquinas.find((x) => x.id === e.target.closest('.linha').dataset.id), antes = m.status;
  m.status = e.target.value;
  const { error } = await db.from('mn_maquinas').update({ status: m.status, atualizada_em: new Date().toISOString() }).eq('id', m.id);
  if (error) { m.status = antes; listar(); avisar('Não foi possível mudar a situação.', true); } else avisar('Situação atualizada.');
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
    if (removidas.length) await db.storage.from('mn-fotos').remove(removidas);
    fechar(); avisar(linha.publicada ? 'Máquina salva e visível no site.' : 'Máquina salva, oculta do site.'); await carregar();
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
