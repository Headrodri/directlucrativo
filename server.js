// ============================================================
//  Direct Lucrativo — automação de Instagram (comentários, direct e stories)
//  Um produto NDL · Negócio Digital Lucrativo
//  Sem dependências: só precisa de Node.js 18 ou mais novo.
// ============================================================
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ---------- Configuração (variáveis de ambiente) ----------
carregarEnv(path.join(__dirname, '.env'));

const CFG = {
  porta: Number(process.env.PORT || 3000),
  verifyToken: process.env.VERIFY_TOKEN || '',
  appSecret: process.env.APP_SECRET || '',
  tokenInicial: process.env.IG_TOKEN || '',
  senhaPainel: process.env.PAINEL_SENHA || '',
  pastaDados: process.env.DATA_DIR || path.join(__dirname, 'data'),
  versaoGraph: process.env.GRAPH_VERSION || 'v26.0',
};
const GRAPH = `https://graph.instagram.com/${CFG.versaoGraph}`;
const JANELA_24H = 24 * 60 * 60 * 1000;

function carregarEnv(arquivo) {
  if (!fs.existsSync(arquivo)) return;
  for (const linha of fs.readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

// ---------- Banco de dados (arquivo JSON) ----------
const ARQ_DB = path.join(CFG.pastaDados, 'db.json');
const DB_PADRAO = {
  conta: { token: '', tokenAtualizadoEm: 0, id: '', userId: '', username: '' },
  boasVindas: { ativa: false, mensagem: 'Oi {nome}! Recebi sua mensagem e já te respondo 😉' },
  automacoes: [],
  contatos: {},
  historico: [],
  comentariosProcessados: [],
};
let db = lerDb();
let timerSalvar = null;

function lerDb() {
  fs.mkdirSync(CFG.pastaDados, { recursive: true });
  if (!fs.existsSync(ARQ_DB)) return structuredClone(DB_PADRAO);
  try {
    const dados = JSON.parse(fs.readFileSync(ARQ_DB, 'utf8'));
    return { ...structuredClone(DB_PADRAO), ...dados, conta: { ...DB_PADRAO.conta, ...dados.conta } };
  } catch (e) {
    console.error('db.json corrompido, guardando cópia e começando do zero:', e.message);
    fs.copyFileSync(ARQ_DB, ARQ_DB + '.corrompido-' + Date.now());
    return structuredClone(DB_PADRAO);
  }
}
function salvar() {
  clearTimeout(timerSalvar);
  timerSalvar = setTimeout(() => {
    const tmp = ARQ_DB + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, ARQ_DB);
  }, 300);
}
function token() { return db.conta.token || CFG.tokenInicial; }

function registrar(tipo, contato, texto, automacao) {
  db.historico.unshift({ em: Date.now(), tipo, contato: contato || '', texto: (texto || '').slice(0, 200), automacao: automacao || '' });
  db.historico.length = Math.min(db.historico.length, 500);
  salvar();
}

// ---------- Utilidades ----------
const normalizar = (t) => (t || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const novoId = () => crypto.randomBytes(6).toString('hex');

function preencher(texto, contato) {
  return (texto || '')
    .replace(/\{nome\}/gi, contato?.nome || contato?.username || '')
    .replace(/\{usuario\}/gi, contato?.username ? '@' + contato.username : '')
    .replace(/ +([!?.,])/g, '$1');
}

function bateGatilho(auto, texto) {
  if (auto.qualquer) return true;
  const t = normalizar(texto);
  if (!t) return false;
  return (auto.palavras || []).some((p) => {
    const k = normalizar(p);
    return k && (auto.exata ? t === k : t.includes(k));
  });
}

function upsertContato(id, extras = {}) {
  const agora = Date.now();
  let c = db.contatos[id];
  const novo = !c;
  if (!c) c = db.contatos[id] = { id, username: '', nome: '', tags: [], email: '', whatsapp: '', primeiroContato: agora, ultimaMensagem: 0, ultimaInteracao: agora, estado: null };
  for (const [k, v] of Object.entries(extras)) if (v) c[k] = v;
  c.ultimaInteracao = agora;
  salvar();
  return { contato: c, novo };
}
function adicionarTag(c, tag) {
  if (tag && !c.tags.includes(tag)) { c.tags.push(tag); salvar(); }
}

// ---------- API do Instagram ----------
async function graph(metodo, caminho, corpo, params = {}) {
  const url = new URL(caminho.startsWith('http') ? caminho : GRAPH + caminho);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!url.searchParams.has('access_token')) url.searchParams.set('access_token', token());
  const res = await fetch(url, {
    method: metodo,
    headers: corpo ? { 'Content-Type': 'application/json' } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const msg = json.error?.message || `HTTP ${res.status}`;
    const err = new Error(msg);
    err.detalhe = json.error;
    throw err;
  }
  return json;
}

// Envia texto e, se houver, um botão com link. Se o botão falhar, manda o link no texto.
async function enviar(destino, { texto, botaoTexto, botaoLink }) {
  const recipient = destino.commentId ? { comment_id: destino.commentId } : { id: destino.id };
  if (botaoLink) {
    try {
      return await graph('POST', '/me/messages', {
        recipient,
        message: {
          attachment: {
            type: 'template',
            payload: {
              template_type: 'button',
              text: (texto || 'Aqui está 👇').slice(0, 640),
              buttons: [{ type: 'web_url', url: botaoLink, title: (botaoTexto || 'Acessar').slice(0, 20) }],
            },
          },
        },
      });
    } catch (e) {
      console.warn('Botão não aceito, enviando link no texto:', e.message);
      // resposta privada a comentário só permite UMA mensagem: se o botão falhou, a tentativa em texto ainda vale
      texto = `${texto || ''}\n\n👉 ${botaoLink}`.trim();
    }
  }
  return graph('POST', '/me/messages', { recipient, message: { text: (texto || '').slice(0, 1000) } });
}

async function responderComentario(commentId, texto) {
  return graph('POST', `/${commentId}/replies`, { message: texto });
}

// ---------- Lógica das automações ----------
const COLETA = {
  email: { valida: (t) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t.trim()), limpa: (t) => t.trim().toLowerCase(), erro: 'Hmm, esse e-mail parece incompleto. Pode mandar de novo? (ex: nome@gmail.com)' },
  whatsapp: { valida: (t) => t.replace(/\D/g, '').length >= 10 && t.replace(/\D/g, '').length <= 13, limpa: (t) => t.replace(/\D/g, ''), erro: 'Não consegui ler o número. Manda só com DDD, por exemplo: 11 91234-5678' },
};

// Primeira mensagem de uma automação: se ela coleta dados, pergunta primeiro; senão entrega direto.
async function dispararAutomacao(auto, contato, destino) {
  if (auto.coletar && COLETA[auto.coletar]) {
    await enviar(destino, { texto: preencher(auto.perguntaColeta || (auto.coletar === 'email' ? 'Me passa seu melhor e-mail que eu já te mando 👇' : 'Me passa seu WhatsApp com DDD que eu já te mando 👇'), contato) });
    contato.estado = { coletar: auto.coletar, automacaoId: auto.id, tentativas: 0 };
  } else {
    await enviar(destino, { texto: preencher(auto.mensagem, contato), botaoTexto: auto.botaoTexto, botaoLink: auto.botaoLink });
  }
  adicionarTag(contato, auto.tag);
  auto.disparos = (auto.disparos || 0) + 1;
  salvar();
}

async function aoComentar(valor) {
  const commentId = valor.id;
  const autor = valor.from || {};
  if (!commentId || !autor.id) return;
  if (autor.id === db.conta.userId || autor.id === db.conta.id || (db.conta.username && autor.username === db.conta.username)) return; // ignora a própria conta
  if (db.comentariosProcessados.includes(commentId)) return;
  db.comentariosProcessados.unshift(commentId);
  db.comentariosProcessados.length = Math.min(db.comentariosProcessados.length, 2000);

  const mediaId = valor.media?.id || '';
  const auto = db.automacoes.find((a) => a.ativa && a.gatilho === 'comentario' && (!a.postId || a.postId === mediaId) && bateGatilho(a, valor.text));
  if (!auto) return;

  const { contato } = upsertContato(autor.id, { username: autor.username });
  registrar('comentário', autor.username, valor.text, auto.nome);

  const respostas = (auto.respostasPublicas || []).filter(Boolean);
  if (respostas.length) {
    try { await responderComentario(commentId, preencher(sortear(respostas), contato)); }
    catch (e) { registrar('erro', autor.username, 'Resposta pública: ' + e.message, auto.nome); }
  }
  try { await dispararAutomacao(auto, contato, { commentId }); registrar('enviado', autor.username, 'Direct enviado', auto.nome); }
  catch (e) { registrar('erro', autor.username, 'Direct: ' + e.message, auto.nome); }
}

async function aoReceberMensagem(ev) {
  const remetente = ev.sender?.id;
  if (!remetente || ev.message?.is_echo || remetente === db.conta.userId || remetente === db.conta.id) return;
  if (ev.read || ev.reaction) return;

  const { contato, novo } = upsertContato(remetente);
  contato.ultimaMensagem = Date.now();
  salvar();
  const destino = { id: remetente };
  const texto = ev.message?.text || ev.postback?.payload || '';
  if (!contato.username) buscarPerfil(contato);

  // 1) Está no meio de uma coleta (e-mail / WhatsApp)?
  if (contato.estado?.coletar) {
    const regra = COLETA[contato.estado.coletar];
    const auto = db.automacoes.find((a) => a.id === contato.estado.automacaoId);
    if (regra && regra.valida(texto)) {
      contato[contato.estado.coletar] = regra.limpa(texto);
      contato.estado = null;
      registrar('coletado', contato.username, `${auto?.coletar}: ${texto}`, auto?.nome);
      if (auto) await enviar(destino, { texto: preencher(auto.mensagem, contato), botaoTexto: auto.botaoTexto, botaoLink: auto.botaoLink });
      salvar();
      return;
    }
    contato.estado.tentativas = (contato.estado.tentativas || 0) + 1;
    if (contato.estado.tentativas <= 2) { await enviar(destino, { texto: regra.erro }); salvar(); return; }
    contato.estado = null; // desistiu: segue o fluxo normal
    salvar();
  }

  // 2) Story: menção ou resposta
  const anexos = ev.message?.attachments || [];
  const ehMencao = anexos.some((a) => a.type === 'story_mention');
  const ehRespostaStory = !!ev.message?.reply_to?.story;
  if (ehMencao || ehRespostaStory) {
    const auto = db.automacoes.find((a) => a.ativa && a.gatilho === 'story' && (ehMencao ? a.qualquer || a.mencao : bateGatilho(a, texto)));
    if (auto) {
      registrar(ehMencao ? 'menção no story' : 'resposta ao story', contato.username, texto, auto.nome);
      try { await dispararAutomacao(auto, contato, destino); } catch (e) { registrar('erro', contato.username, e.message, auto.nome); }
      return;
    }
  }

  // 3) Palavra-chave no direct
  const auto = db.automacoes.find((a) => a.ativa && a.gatilho === 'dm' && bateGatilho(a, texto));
  if (auto) {
    registrar('direct', contato.username, texto, auto.nome);
    try { await dispararAutomacao(auto, contato, destino); } catch (e) { registrar('erro', contato.username, e.message, auto.nome); }
    return;
  }

  // 4) Boas-vindas (só na primeira conversa)
  if (novo && db.boasVindas.ativa) {
    registrar('boas-vindas', contato.username, texto);
    try { await enviar(destino, { texto: preencher(db.boasVindas.mensagem, contato) }); } catch (e) { registrar('erro', contato.username, e.message); }
    return;
  }
  registrar('direct', contato.username, texto, '— sem automação (responda você)');
}

async function buscarPerfil(contato) {
  try {
    const p = await graph('GET', `/${contato.id}`, null, { fields: 'name,username' });
    contato.username = p.username || contato.username;
    contato.nome = (p.name || '').split(' ')[0] || contato.nome;
    salvar();
  } catch { /* nem sempre a Meta libera o perfil; tudo bem */ }
}

// ---------- Token: renovação automática (dura 60 dias) ----------
async function renovarTokenSeNecessario(forcar = false) {
  if (!token()) return;
  const idade = Date.now() - (db.conta.tokenAtualizadoEm || 0);
  if (!forcar && db.conta.tokenAtualizadoEm && idade < 20 * 24 * 60 * 60 * 1000) return;
  try {
    const r = await graph('GET', 'https://graph.instagram.com/refresh_access_token', null, { grant_type: 'ig_refresh_token' });
    db.conta.token = r.access_token;
    db.conta.tokenAtualizadoEm = Date.now();
    salvar();
    console.log('Token renovado. Válido por mais', Math.round(r.expires_in / 86400), 'dias.');
  } catch (e) {
    console.error('Não consegui renovar o token:', e.message);
  }
}

async function conectarConta() {
  const eu = await graph('GET', '/me', null, { fields: 'user_id,username' });
  db.conta.id = eu.id;
  db.conta.userId = eu.user_id || eu.id;
  db.conta.username = eu.username;
  await graph('POST', '/me/subscribed_apps', null, { subscribed_fields: 'comments,messages,messaging_postbacks' });
  if (!db.conta.tokenAtualizadoEm) db.conta.tokenAtualizadoEm = Date.now();
  salvar();
  return eu;
}

// ---------- Servidor HTTP ----------
const sessao = () => crypto.createHmac('sha256', CFG.senhaPainel || 'sem-senha').update('painel').digest('hex');
function logado(req) {
  const cookie = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith('sessao='));
  return CFG.senhaPainel && cookie && cookie.slice(7) === sessao();
}
function json(res, status, dados, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(dados));
}
function lerCorpo(req) {
  return new Promise((ok, falha) => {
    const partes = [];
    let tamanho = 0;
    req.on('data', (c) => { tamanho += c.length; if (tamanho > 2e6) { falha(new Error('corpo grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', falha);
  });
}
function assinaturaValida(req, bruto) {
  if (!CFG.appSecret) return true; // sem APP_SECRET não dá para conferir (configure para mais segurança)
  const recebida = req.headers['x-hub-signature-256'] || '';
  const esperada = 'sha256=' + crypto.createHmac('sha256', CFG.appSecret).update(bruto).digest('hex');
  return recebida.length === esperada.length && crypto.timingSafeEqual(Buffer.from(recebida), Buffer.from(esperada));
}

function limparAutomacao(a) {
  const lista = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\n,]/)).map((s) => s.trim()).filter(Boolean);
  return {
    id: a.id || novoId(),
    nome: String(a.nome || 'Sem nome').slice(0, 80),
    ativa: a.ativa !== false,
    gatilho: ['comentario', 'dm', 'story'].includes(a.gatilho) ? a.gatilho : 'comentario',
    palavras: lista(a.palavras),
    qualquer: !!a.qualquer,
    exata: !!a.exata,
    mencao: !!a.mencao,
    postId: String(a.postId || ''),
    postLegenda: String(a.postLegenda || '').slice(0, 120),
    respostasPublicas: (Array.isArray(a.respostasPublicas) ? a.respostasPublicas : String(a.respostasPublicas || '').split('\n')).map((s) => s.trim()).filter(Boolean),
    mensagem: String(a.mensagem || ''),
    botaoTexto: String(a.botaoTexto || '').slice(0, 20),
    botaoLink: /^https?:\/\//.test(a.botaoLink || '') ? a.botaoLink : '',
    coletar: ['email', 'whatsapp'].includes(a.coletar) ? a.coletar : '',
    perguntaColeta: String(a.perguntaColeta || ''),
    tag: String(a.tag || '').trim().slice(0, 40),
    disparos: Number(a.disparos || 0),
    criadaEm: a.criadaEm || Date.now(),
  };
}

const TIPOS = { svg: 'image/svg+xml', png: 'image/png', ico: 'image/x-icon', woff2: 'font/woff2', html: 'text/html; charset=utf-8' };
function arquivoPublico(res, relativo) {
  const arquivo = path.join(__dirname, 'public', relativo);
  if (!arquivo.startsWith(path.join(__dirname, 'public') + path.sep) || !fs.existsSync(arquivo)) { res.writeHead(404); return res.end('não encontrado'); }
  const ext = relativo.split('.').pop();
  res.writeHead(200, { 'Content-Type': TIPOS[ext] || 'application/octet-stream', 'Cache-Control': ext === 'html' ? 'no-cache' : 'public, max-age=604800' });
  res.end(fs.readFileSync(arquivo));
}
const MANIFESTO = {
  name: 'Direct Lucrativo', short_name: 'Direct Lucrativo', start_url: '/', display: 'standalone',
  background_color: '#0E100D', theme_color: '#0E100D', lang: 'pt-BR',
  icons: [{ src: '/marca/icone-192.png', sizes: '192x192', type: 'image/png' }, { src: '/marca/icone-512.png', sizes: '512x512', type: 'image/png' }],
};

const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

async function rotas(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  // --- Webhook da Meta ---
  if (p === '/webhook' && req.method === 'GET') {
    if (url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === CFG.verifyToken && CFG.verifyToken) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end(url.searchParams.get('hub.challenge'));
    }
    res.writeHead(403); return res.end('token de verificação não confere');
  }
  if (p === '/webhook' && req.method === 'POST') {
    const bruto = await lerCorpo(req);
    if (!assinaturaValida(req, bruto)) { res.writeHead(401); return res.end('assinatura inválida'); }
    res.writeHead(200); res.end('EVENT_RECEIVED'); // responde rápido; processa depois
    let corpo;
    try { corpo = JSON.parse(bruto.toString('utf8')); } catch { return; }
    for (const entrada of corpo.entry || []) {
      for (const mudanca of entrada.changes || []) {
        if (mudanca.field === 'comments' || mudanca.field === 'live_comments') await aoComentar(mudanca.value || {}).catch((e) => console.error(e));
      }
      for (const ev of entrada.messaging || []) await aoReceberMensagem(ev).catch((e) => console.error(e));
    }
    return;
  }

  if (p === '/saude') return json(res, 200, { ok: true });

  // --- Arquivos da marca (logo, ícones e fontes) ---
  if (p === '/favicon.ico') return arquivoPublico(res, 'marca/favicon.ico');
  if (p === '/site.webmanifest') return json(res, 200, MANIFESTO, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
  const estatico = p.match(/^\/(marca|fontes)\/([a-z0-9][a-z0-9.-]*\.(svg|png|ico|woff2))$/);
  if (estatico) return arquivoPublico(res, `${estatico[1]}/${estatico[2]}`);
  if (p === '/marca' || p === '/marca/') return arquivoPublico(res, 'marca/index.html');

  // --- Painel ---
  if (p === '/' || p === '/painel') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', 'painel.html')));
  }
  if (p === '/politica-de-privacidade') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Política de privacidade · Direct Lucrativo</title><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/marca/favicon.svg" type="image/svg+xml"><style>@font-face{font-family:Archivo;font-weight:800;src:url(/fontes/archivo-latin-800-normal.woff2) format('woff2')}@font-face{font-family:Inter;font-weight:400;src:url(/fontes/inter-latin-400-normal.woff2) format('woff2')}body{margin:0;background:#F2F5EE;color:#0E100D;font:400 17px/1.55 Inter,system-ui,sans-serif}main{max-width:680px;margin:0 auto;padding:40px 22px 60px}img{height:48px;display:block;margin-bottom:36px}h1{font:800 36px/1.1 Archivo,system-ui,sans-serif;letter-spacing:-.02em;margin:0 0 18px}p{max-width:65ch}footer{margin-top:40px;font-size:13px;color:#4A5245}</style></head><body><main><img src="/marca/logo-claro.svg" alt="Direct Lucrativo"><h1>Política de privacidade</h1><p>Esta automação responde comentários e mensagens enviadas à conta @${db.conta.username || ''} no Instagram. Guardamos apenas o nome de usuário, as mensagens trocadas com a conta e os dados que a pessoa decidir enviar (como e-mail ou WhatsApp), usados só para responder e entregar o que foi pedido. Nada é vendido ou repassado. Para pedir a exclusão dos seus dados, envie "APAGAR MEUS DADOS" no direct da conta.</p><footer>Direct Lucrativo · um produto NDL · Negócio Digital Lucrativo</footer></main></body></html>`);
  }

  if (!p.startsWith('/api/')) { res.writeHead(404); return res.end('não encontrado'); }

  if (p === '/api/login' && req.method === 'POST') {
    const { senha } = JSON.parse((await lerCorpo(req)).toString() || '{}');
    if (!CFG.senhaPainel) return json(res, 500, { erro: 'Defina PAINEL_SENHA nas variáveis de ambiente.' });
    if (senha !== CFG.senhaPainel) return json(res, 401, { erro: 'Senha incorreta' });
    return json(res, 200, { ok: true }, { 'Set-Cookie': `sessao=${sessao()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
  }
  if (!logado(req)) return json(res, 401, { erro: 'Faça login' });

  const corpo = ['POST', 'PUT'].includes(req.method) ? JSON.parse((await lerCorpo(req)).toString() || '{}') : {};

  if (p === '/api/logout') return json(res, 200, { ok: true }, { 'Set-Cookie': 'sessao=; Path=/; Max-Age=0' });

  if (p === '/api/estado') {
    const contatos = Object.values(db.contatos);
    const agora = Date.now();
    return json(res, 200, {
      conta: { username: db.conta.username, conectada: !!db.conta.userId, temToken: !!token(), tokenAtualizadoEm: db.conta.tokenAtualizadoEm, assinaturaAtiva: !!CFG.appSecret },
      boasVindas: db.boasVindas,
      automacoes: db.automacoes,
      numeros: {
        contatos: contatos.length,
        emails: contatos.filter((c) => c.email).length,
        whatsapps: contatos.filter((c) => c.whatsapp).length,
        janelaAberta: contatos.filter((c) => agora - c.ultimaMensagem < JANELA_24H).length,
        disparosTotais: db.automacoes.reduce((s, a) => s + (a.disparos || 0), 0),
      },
      tags: [...new Set(contatos.flatMap((c) => c.tags))].sort(),
      historico: db.historico.slice(0, 80),
    });
  }

  if (p === '/api/conectar' && req.method === 'POST') {
    try { const eu = await conectarConta(); return json(res, 200, { ok: true, username: eu.username }); }
    catch (e) { return json(res, 400, { erro: e.message }); }
  }

  if (p === '/api/token' && req.method === 'POST') {
    if (!corpo.token) return json(res, 400, { erro: 'Cole o token' });
    db.conta.token = corpo.token.trim(); db.conta.tokenAtualizadoEm = Date.now(); salvar();
    try { const eu = await conectarConta(); return json(res, 200, { ok: true, username: eu.username }); }
    catch (e) { return json(res, 400, { erro: e.message }); }
  }

  if (p === '/api/posts') {
    try {
      const r = await graph('GET', '/me/media', null, { fields: 'id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp', limit: '30' });
      return json(res, 200, r.data || []);
    } catch (e) { return json(res, 400, { erro: e.message }); }
  }

  if (p === '/api/automacoes' && req.method === 'POST') {
    const a = limparAutomacao(corpo);
    const i = db.automacoes.findIndex((x) => x.id === a.id);
    if (i >= 0) db.automacoes[i] = { ...a, disparos: db.automacoes[i].disparos, criadaEm: db.automacoes[i].criadaEm };
    else db.automacoes.unshift(a);
    salvar();
    return json(res, 200, a);
  }
  if (p.startsWith('/api/automacoes/') && req.method === 'DELETE') {
    db.automacoes = db.automacoes.filter((a) => a.id !== p.split('/').pop());
    salvar();
    return json(res, 200, { ok: true });
  }

  if (p === '/api/boas-vindas' && req.method === 'POST') {
    db.boasVindas = { ativa: !!corpo.ativa, mensagem: String(corpo.mensagem || '') };
    salvar();
    return json(res, 200, db.boasVindas);
  }

  if (p === '/api/simular' && req.method === 'POST') {
    const tipo = corpo.gatilho || 'comentario';
    const auto = db.automacoes.find((a) => a.ativa && a.gatilho === tipo && bateGatilho(a, corpo.texto));
    return json(res, 200, { automacao: auto ? auto.nome : null });
  }

  if (p === '/api/contatos') {
    const lista = Object.values(db.contatos).sort((a, b) => b.ultimaInteracao - a.ultimaInteracao);
    return json(res, 200, lista);
  }
  if (p === '/api/contatos.csv') {
    const linhas = [['usuario', 'nome', 'email', 'whatsapp', 'tags', 'primeiro_contato', 'ultima_interacao'].join(',')];
    for (const c of Object.values(db.contatos)) {
      linhas.push([c.username, c.nome, c.email, c.whatsapp, c.tags.join(' | '), new Date(c.primeiroContato).toISOString(), new Date(c.ultimaInteracao).toISOString()].map(csv).join(','));
    }
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="contatos.csv"' });
    return res.end('﻿' + linhas.join('\n'));
  }
  if (p.startsWith('/api/contatos/') && req.method === 'DELETE') {
    delete db.contatos[p.split('/').pop()];
    salvar();
    return json(res, 200, { ok: true });
  }

  if (p === '/api/disparo' && req.method === 'POST') {
    const agora = Date.now();
    const alvos = Object.values(db.contatos).filter((c) => agora - c.ultimaMensagem < JANELA_24H && (!corpo.tag || c.tags.includes(corpo.tag)));
    if (!corpo.mensagem) return json(res, 400, { erro: 'Escreva a mensagem' });
    json(res, 200, { enviando: alvos.length });
    let ok = 0;
    for (const c of alvos) {
      try { await enviar({ id: c.id }, { texto: preencher(corpo.mensagem, c), botaoTexto: corpo.botaoTexto, botaoLink: corpo.botaoLink }); ok++; }
      catch (e) { registrar('erro', c.username, 'Disparo: ' + e.message); }
      await esperar(400);
    }
    registrar('disparo', '', `${ok} de ${alvos.length} mensagens enviadas`, corpo.tag ? 'tag: ' + corpo.tag : 'todos');
    return;
  }

  json(res, 404, { erro: 'rota não encontrada' });
}

const servidor = http.createServer((req, res) => {
  rotas(req, res).catch((e) => {
    console.error(e);
    if (!res.headersSent) json(res, 500, { erro: e.message });
  });
});

if (require.main === module) {
  servidor.listen(CFG.porta, () => {
    console.log(`Direct Lucrativo rodando na porta ${CFG.porta}`);
    if (!CFG.verifyToken) console.warn('⚠️  Falta VERIFY_TOKEN');
    if (!CFG.senhaPainel) console.warn('⚠️  Falta PAINEL_SENHA');
    if (!CFG.appSecret) console.warn('⚠️  Falta APP_SECRET (webhooks não serão conferidos)');
    if (!token()) console.warn('⚠️  Falta IG_TOKEN (pode colar depois pelo painel)');
  });
  renovarTokenSeNecessario();
  setInterval(() => renovarTokenSeNecessario(), 12 * 60 * 60 * 1000);
}

module.exports = { servidor, _interno: { aoComentar, aoReceberMensagem, bateGatilho, limparAutomacao, get db() { return db; } } };
