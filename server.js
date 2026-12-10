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
const zlib = require('zlib');
const { AsyncLocalStorage } = require('async_hooks');

// ---------- Configuração (variáveis de ambiente) ----------
carregarEnv(path.join(__dirname, '.env'));

const CFG = {
  porta: Number(process.env.PORT || 3000),
  verifyToken: process.env.VERIFY_TOKEN || '',
  appSecret: process.env.APP_SECRET || '',
  tokenInicial: process.env.IG_TOKEN || '',
  senhaPainel: process.env.PAINEL_SENHA || '',
  pastaDados: process.env.DATA_DIR || path.join(__dirname, 'data'),
  versaoGraph: process.env.GRAPH_VERSION || 'v27.0',
  // Login unificado da Meta (botão "Conectar com Facebook / Instagram" no painel)
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(), // acesso de emergência do administrador (com PAINEL_SENHA)
  metaAppId: process.env.META_APP_ID || '',
  configId: process.env.META_CONFIG_ID || '',
  appSecretInstagram: process.env.IG_APP_SECRET || '', // opcional: só para tokens antigos (IGAA...)
  urlPublica: (process.env.PUBLIC_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : '')).replace(/\/$/, ''),
};
// A Meta tem dois tipos de token que este sistema aceita:
//  - Login unificado (recomendado): token de usuário do sistema, usado em graph.facebook.com
//  - Login do Instagram (antigo): token que começa com "IG", usado em graph.instagram.com
const tokenDoInstagram = () => /^IG/.test(token());
const GRAPH_FB = `https://graph.facebook.com/${CFG.versaoGraph}`;
const GRAPH_IG = `https://graph.instagram.com/${CFG.versaoGraph}`;
const hostGraph = () => (tokenDoInstagram() ? GRAPH_IG : GRAPH_FB);
const idConta = () => db.conta.id || 'me';
// Canais: o ID dos contatos do WhatsApp começa com "wa:" seguido do número (ex.: wa:5511912345678)
const PREFIXO_WA = 'wa:';
const ehWhatsApp = (id) => String(id || '').startsWith(PREFIXO_WA);
const canalDoContato = (id) => (ehWhatsApp(id) ? 'whatsapp' : 'instagram');
const wa = () => db.canais.whatsapp;
const tokenWhatsApp = () => wa().token || token();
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
  conta: { token: '', tokenAtualizadoEm: 0, id: '', userId: '', username: '', expiraEm: null, permissoes: [], tokenValido: null },
  boasVindas: { ativa: false, mensagem: 'Oi {nome}! Recebi sua mensagem e já te respondo 😉' },
  // Botão no fim de todo fluxo: a pessoa pede atendimento, o robô pausa e a conversa vai para "Precisa de você"
  falarComPessoa: { ativo: true, botao: 'Falar com uma pessoa', resposta: 'Certo! Já já eu te respondo por aqui 🙌' },
  respostasProntas: [], // { titulo, texto }
  // Vendas pela Cakto: quem compra vira cliente; quem abandona o checkout recebe um lembrete
  cakto: { segredo: '', tagCliente: 'cliente', obrigado: '', carrinho: { ativo: true, minutos: 30, texto: 'Oi {nome}! Vi que você começou a compra e não finalizou. Ficou alguma dúvida? O link continua aqui 👇', link: '' } },
  vendas: [], // últimas vendas e eventos da Cakto
  vendasIds: [], // avisos já processados (a Cakto pode mandar de novo)
  agendados: [], // { tipo: 'carrinho', c, quando, link, produto, email, telefone }
  variaveis: {}, // NOME -> valor, usados como {NOME} nas mensagens e nos links
  pastas: [], // nomes das pastas (uma por isca); podem existir vazias
  iscas: [], // iscas de captação: { slug, nome, palavras, desc, link, pergunta, ativa, automacaoId, criadaEm }
  modeloIsca: null, // textos das mensagens de todas as iscas (null = padrão)
  estatPosts: {}, // resultados por post: mediaId -> { comentarios, gatilhos, directs, contatos, dados, cliques, vendas, valor, ultimo }
  midsEnviados: [], // ids das mensagens que o sistema mandou (para não duplicar quando a Meta devolve a cópia)
  automacoes: [],
  contatos: {},
  historico: [],
  comentariosProcessados: [],
  links: {}, // código curto -> { a: automação, c: contato, u: endereço, em, cliques, d: bloco depois do clique }
  lembretes: [], // fluxos: { c: contato, a: automação, b: bloco, quando } -> lembra quem não respondeu
  aposClique: [], // "depois do clique, esperar X minutos": { c, a, b, quando } -> manda o bloco na hora marcada
  integracao: { url: '', segredo: '' }, // envio de eventos para outros sistemas (webhook)
  perfilDirect: { quebraGelos: [], menu: [] }, // perguntas de quebra-gelo e menu fixo do direct
  // Canais além do Instagram (a conta do Instagram continua em "conta")
  canais: { whatsapp: { phoneNumberId: '', wabaId: '', token: '', numero: '', nomeVerificado: '', conectadoEm: 0 } },
};
// Cada cliente tem o próprio espaço de dados (DATA_DIR/contas/<id>.json).
// "db" aponta sempre para o espaço do cliente que está sendo atendido agora (pedido do painel ou aviso da Meta).
const ARQ_USUARIOS = path.join(CFG.pastaDados, 'usuarios.json');
const PASTA_CONTAS = path.join(CFG.pastaDados, 'contas');
const ADMIN = 'u_admin';
const contexto = new AsyncLocalStorage();
const espacos = new Map(); // id do cliente -> dados
const timersSalvar = new Map();
let timerUsuarios = null;

function normalizarEspaco(dados) {
  return { ...structuredClone(DB_PADRAO), ...dados, conta: { ...DB_PADRAO.conta, ...dados.conta }, canais: { whatsapp: { ...DB_PADRAO.canais.whatsapp, ...dados.canais?.whatsapp } }, cakto: { ...DB_PADRAO.cakto, ...dados.cakto, carrinho: { ...DB_PADRAO.cakto.carrinho, ...dados.cakto?.carrinho } } };
}
const arquivoConta = (uid) => path.join(PASTA_CONTAS, uid + '.json');
function lerJson(arquivo, padrao) {
  if (!fs.existsSync(arquivo)) return padrao;
  try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); }
  catch (e) {
    console.error(arquivo, 'corrompido, guardando cópia e começando do zero:', e.message);
    fs.copyFileSync(arquivo, arquivo + '.corrompido-' + Date.now());
    return padrao;
  }
}
function espaco(uid) {
  if (!espacos.has(uid)) espacos.set(uid, normalizarEspaco(lerJson(arquivoConta(uid), {})));
  return espacos.get(uid);
}
const uidAtual = () => contexto.getStore() || ADMIN;
const comConta = (uid, fn) => contexto.run(uid, fn);

// Usuários, sessões e o índice que diz de quem é cada conta do Instagram / número do WhatsApp
function carregarUsuarios() {
  fs.mkdirSync(PASTA_CONTAS, { recursive: true });
  let u = lerJson(ARQ_USUARIOS, null);
  if (!u) {
    // Primeira vez com contas: os dados de antes (uma conta só) viram a conta do administrador
    u = { usuarios: {}, sessoes: {}, indice: { ig: {}, wa: {} } };
    u.usuarios[ADMIN] = { id: ADMIN, nome: 'Administrador', email: (process.env.ADMIN_EMAIL || '').toLowerCase(), senha: '', plano: 'business', admin: true, criadoEm: Date.now() };
    if (fs.existsSync(ARQ_DB) && !fs.existsSync(arquivoConta(ADMIN))) fs.copyFileSync(ARQ_DB, arquivoConta(ADMIN));
    const antigo = normalizarEspaco(lerJson(arquivoConta(ADMIN), {}));
    if (antigo.conta.id) u.indice.ig[antigo.conta.id] = ADMIN;
    if (antigo.canais.whatsapp.phoneNumberId) u.indice.wa[antigo.canais.whatsapp.phoneNumberId] = ADMIN;
    fs.writeFileSync(ARQ_USUARIOS, JSON.stringify(u, null, 2));
  }
  u.usuarios ||= {}; u.sessoes ||= {}; u.indice ||= { ig: {}, wa: {} };
  u.depoimentos ||= [];
  if (!u.modelosDepoimento) {
    u.modelosDepoimento = true;
    const m = (nome, perfil, tipo, texto, resultado) => ({ id: crypto.randomBytes(6).toString('hex'), uid: '', nome, perfil, tipo, texto, resultado, autoriza: false, aprovado: false, modelo: true, em: Date.now() });
    u.depoimentos.push(
      m('MODELO · Nome do cliente', '@perfil', 'Infoprodutor', 'MODELO — troque pelo relato real: o que mudou no direct depois do Direct Lucrativo.', 'MODELO · um resultado real'),
      m('MODELO · Nome do cliente', '@perfil', 'Loja no Instagram', 'MODELO — troque pelo relato real de uma loja.', ''),
      m('MODELO · Nome do cliente', '@perfil', 'Expert ou mentor', 'MODELO — troque pelo relato real de um expert ou mentor.', ''));
  }
  u.espacos ||= {}; // contas extras criadas por um usuário: id -> { id, nome, dono, criadoEm }
  for (const x of Object.values(u.usuarios)) if (!x.admin && !x.testeAte) x.testeAte = Math.max((x.criadoEm || 0), Date.now()) + 45 * 864e5;
  return u;
}
let usuarios = carregarUsuarios();

// ---------- Contas (perfis): um login pode cuidar de várias contas ----------
// A conta principal de cada usuário tem o mesmo id do usuário; as extras começam com "c_".
const espacoExiste = (id) => !!(usuarios.usuarios[id] || usuarios.espacos[id]);
const todosEspacos = () => [...new Set([...Object.keys(usuarios.usuarios), ...Object.keys(usuarios.espacos)])];
const donoDoEspaco = (id) => usuarios.espacos[id]?.dono || id;
const contasDoUsuario = (u) => (u ? [u.id, ...(u.contas || []).filter((id) => usuarios.espacos[id]?.dono === u.id)] : []);
function nomeDaConta(id) {
  if (usuarios.espacos[id]) return usuarios.espacos[id].nome;
  const u = usuarios.usuarios[id];
  const ig = espaco(id).conta.username;
  return u?.nomeConta || (ig ? '@' + ig : u?.nome || 'Minha conta');
}
function sessaoDoPedido(req) { return usuarios.sessoes[lerCookie(req, 'sessao')] || null; }
// Em qual conta o usuário está mexendo agora (guardado na sessão; sem escolha = conta principal)
function contaDaSessao(req, uid) {
  const c = sessaoDoPedido(req)?.conta;
  return c && contasDoUsuario(usuarios.usuarios[uid]).includes(c) ? c : uid;
}

// "db" continua funcionando em todo o código, mas agora aponta para o espaço do cliente atual
const db = new Proxy({}, {
  get: (_, k) => espaco(uidAtual())[k],
  set: (_, k, v) => { espaco(uidAtual())[k] = v; return true; },
  has: (_, k) => k in espaco(uidAtual()),
  ownKeys: () => Reflect.ownKeys(espaco(uidAtual())),
  getOwnPropertyDescriptor: (_, k) => ({ ...Object.getOwnPropertyDescriptor(espaco(uidAtual()), k), configurable: true }),
});

function gravar(arquivo, dados) {
  const tmp = arquivo + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2));
  fs.renameSync(tmp, arquivo);
}
function salvarConta(uid) {
  clearTimeout(timersSalvar.get(uid));
  timersSalvar.delete(uid);
  if (espacos.has(uid)) gravar(arquivoConta(uid), espacos.get(uid));
}
function salvarUsuarios() {
  clearTimeout(timerUsuarios);
  timerUsuarios = setTimeout(() => { try { gravar(ARQ_USUARIOS, usuarios); } catch (e) { console.error('Não consegui salvar os usuários:', e.message); } }, 200);
}
function salvarAgora() {
  for (const uid of espacos.keys()) salvarConta(uid);
  clearTimeout(timerUsuarios);
  gravar(ARQ_USUARIOS, usuarios);
}
// Cópia de segurança: 1 por dia (usuários + todas as contas), guarda as últimas 7 em DATA_DIR/backups
function fazerBackup() {
  try {
    const pasta = path.join(CFG.pastaDados, 'backups');
    const dia = new Date().toISOString().slice(0, 10);
    const destino = path.join(pasta, dia);
    if (!fs.existsSync(destino)) {
      fs.mkdirSync(path.join(destino, 'contas'), { recursive: true });
      fs.writeFileSync(path.join(destino, 'usuarios.json'), JSON.stringify(usuarios));
      for (const uid of todosEspacos()) fs.writeFileSync(path.join(destino, 'contas', uid + '.json'), JSON.stringify(espaco(uid)));
    }
    const antigos = fs.readdirSync(pasta).filter((f) => /^(db-)?\d{4}-\d{2}-\d{2}(\.json)?$/.test(f)).sort((x, y) => x.replace('db-', '').localeCompare(y.replace('db-', ''))).slice(0, -7);
    for (const f of antigos) fs.rmSync(path.join(pasta, f), { recursive: true, force: true });
  } catch (e) { console.error('Backup falhou:', e.message); }
}
function salvar() {
  const uid = uidAtual();
  clearTimeout(timersSalvar.get(uid));
  timersSalvar.set(uid, setTimeout(() => {
    try { salvarConta(uid); }
    catch (e) { console.error('Não consegui salvar os dados (vou tentar de novo na próxima mudança):', e.message); }
  }, 300));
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

// Variáveis da conta ({LINK_CAPTURA}, {LINK_GRUPO}...): o valor é trocado num lugar só, em Ajustes
const NOME_VARIAVEL = /\{([A-Z][A-Z0-9_]{1,30})\}/g;
function trocarVariaveis(texto) {
  const v = db.variaveis || {};
  return String(texto || '').replace(NOME_VARIAVEL, (m, k) => (k in v ? v[k] : m));
}
// Link de botão: aceita https://... ou {VARIAVEL}; devolve '' se a variável estiver vazia
function urlDoBotao(url) {
  const u = trocarVariaveis(url).trim();
  return /^https?:\/\//.test(u) ? u : '';
}
const urlValida = (u) => /^https?:\/\//.test(u || '') || /^\{[A-Z][A-Z0-9_]{1,30}\}$/.test(String(u || '').trim());
function preencher(texto, contato) {
  let t = trocarVariaveis(texto || '');
  // Sem nome conhecido: "Oi, {nome}!" vira "Oi!" e "{nome}, conseguiu" vira "Conseguiu"
  if (!(contato?.nome || contato?.username)) t = t.replace(/(^|\n)\{nome\},?\s*(\S)/gi, (m, ini, c) => ini + c.toUpperCase()).replace(/,?\s*\{nome\}/gi, '');
  return t
    .replace(/\{nome\}/gi, contato?.nome || contato?.username || '')
    .replace(/\{usuario\}/gi, contato?.username ? '@' + contato.username : '')
    .replace(/ +([!?.,])/g, '$1');
}

const soLetras = (t) => normalizar(t).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
function bateGatilho(auto, texto) {
  if (auto.qualquer) return true;
  const t = normalizar(texto);
  if (!t) return false;
  // "Só se a palavra for a primeira do comentário": ignora maiúsculas, acentos, pontuação e emoji
  if (auto.primeiraPalavra) { const primeira = soLetras(texto).split(' ')[0]; return !!primeira && (auto.palavras || []).some((p) => soLetras(p) === primeira); }
  return (auto.palavras || []).some((p) => {
    const k = normalizar(p);
    return k && (auto.exata ? t === k : t.includes(k));
  });
}

// ---------- Integrações: avisa outro sistema (Make, Zapier, n8n, planilha...) ----------
let ultimoErroIntegracao = 0;
function contatoPublico(c) {
  return c ? { id: c.id, canal: c.canal || canalDoContato(c.id), usuario: c.username, nome: c.nome, email: c.email, whatsapp: c.whatsapp, etiquetas: c.tags, origem: c.origem } : null;
}
function emitirEvento(evento, contato, extras = {}) {
  const destino = db.integracao?.url;
  if (!destino || !pode('integracoes')) return;
  const corpo = JSON.stringify({ evento, em: new Date().toISOString(), conta: db.conta.username, contato: contatoPublico(contato), ...extras });
  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'DirectLucrativo/1.0' };
  if (db.integracao.segredo) headers['X-Direct-Lucrativo-Assinatura'] = 'sha256=' + crypto.createHmac('sha256', db.integracao.segredo).update(corpo).digest('hex');
  const ctrl = new AbortController();
  const tempo = setTimeout(() => ctrl.abort(), 8000);
  return fetch(destino, { method: 'POST', headers, body: corpo, signal: ctrl.signal })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return true; })
    .catch((e) => {
      if (Date.now() - ultimoErroIntegracao > 10 * 60 * 1000) { ultimoErroIntegracao = Date.now(); registrar('erro', '', 'Integração (webhook): ' + e.message); }
      return false;
    })
    .finally(() => clearTimeout(tempo));
}

// ---------- Planos: Grátis (Essencial) < Pro < Business. O administrador tem tudo. ----------
// "gratis" = conta nova no período de uso; depois disso o Essencial (R$ 47) é pago. Mesmas funções.
const ORDEM_PLANOS = { gratis: 0, essencial: 0, pro: 1, business: 2 };
const NOME_PLANO = { gratis: 'Essencial', essencial: 'Essencial', pro: 'Pro', business: 'Business' };
const DIAS_DE_USO = 45; // conta nova usa sem pagar por 45 dias (não é anunciado)
// Contatos ilimitados em todos os planos; o limite é de automações ligadas ao mesmo tempo
const LIMITE_AUTOMACOES = { gratis: 3, essencial: 3, pro: 15, business: Infinity };
const limiteAutomacoes = () => (usuarios.usuarios[donoDoEspaco(uidAtual())]?.admin ? Infinity : LIMITE_AUTOMACOES[planoAtual()] ?? 3);
// Links da Cakto de cada plano do Direct Lucrativo (código do checkout -> plano)
const PLANOS_CAKTO = { '53gmfp7': 'essencial', '32bbefx': 'pro', ycbifhe: 'pro', '3f64t2v': 'business', veoj6m2: 'business' };
// O acesso da conta (ou da conta extra, pelo dono) está liberado?
function acessoDa(uid) {
  const u = usuarios.usuarios[donoDoEspaco(uid)];
  if (!u || u.admin || u.plano !== 'gratis' && ORDEM_PLANOS[u.plano] !== undefined) return { liberado: true };
  const ate = u.testeAte || (u.criadoEm || Date.now()) + DIAS_DE_USO * 864e5;
  return { liberado: Date.now() < ate, ate };
}
// Venda de um plano do Direct Lucrativo (aviso da Cakto na conta do administrador)
function planoDaVenda(v) {
  const codigo = Object.keys(PLANOS_CAKTO).find((c) => v.oferta === c || v.link.includes('/' + c) || v.oferta.startsWith(c));
  if (codigo) return PLANOS_CAKTO[codigo];
  const n = (v.produto || '').toLowerCase();
  const porNome = /business/.test(n) ? 'business' : /\bpro\b/.test(n) ? 'pro' : /essencial/.test(n) ? 'essencial' : '';
  if (porNome) return porNome;
  // Um produto só com várias ofertas: reconhece pelo valor (com ou sem a taxa de R$ 0,99 da Cakto)
  const precos = [[47, 'essencial'], [67, 'pro'], [643.2, 'pro'], [97, 'business'], [931.2, 'business']];
  const achou = precos.find(([preco]) => Math.abs(v.valor - preco) < 0.02 || Math.abs(v.valor - preco - 0.99) < 0.02);
  return achou ? achou[1] : '';
}
function aplicarPlanoVendido(v) {
  if (!usuarios.usuarios[donoDoEspaco(uidAtual())]?.admin || !v.email) return;
  const plano = planoDaVenda(v);
  if (!plano) return;
  const u = usuarioPorEmail(v.email);
  const libera = ['purchase_approved', 'subscription_renewed', 'subscription_created', 'subscription_reactivated'].includes(v.evento);
  const tira = ['refund', 'chargeback', 'subscription_canceled'].includes(v.evento);
  if (!libera && !tira) return;
  if (!u) { // comprou antes de criar a conta: vale quando ela for criada com esse e-mail
    usuarios.planosPendentes ||= {};
    if (libera) usuarios.planosPendentes[v.email] = plano; else delete usuarios.planosPendentes[v.email];
    salvarUsuarios();
    registrar('plano', v.email, libera ? `Comprou o ${NOME_PLANO[plano]} antes de criar a conta: libera quando ela entrar` : 'Cancelou antes de criar a conta');
    return;
  }
  if (u.admin) return;
  if (libera) u.plano = plano;
  else if (u.plano === plano) u.plano = 'gratis';
  u.planoAtualizadoEm = Date.now();
  salvarUsuarios();
  registrar('plano', u.email, libera ? `${u.nome} agora está no plano ${NOME_PLANO[plano]} (Cakto)` : `${u.nome} saiu do plano ${NOME_PLANO[plano]} (${v.evento})`);
}
function planoAtual() {
  const u = usuarios.usuarios[donoDoEspaco(uidAtual())];
  return !u ? 'gratis' : u.admin ? 'business' : ORDEM_PLANOS[u.plano] !== undefined ? u.plano : 'gratis';
}
const temPlano = (minimo) => ORDEM_PLANOS[planoAtual()] >= ORDEM_PLANOS[minimo];
// O que cada função exige
const RECURSOS = {
  coleta: 'pro', story: 'pro', mencao: 'pro', lives: 'pro', etiquetas: 'pro', planilha: 'pro', metricas: 'pro',
  seguidores: 'pro', proximoPost: 'pro', perfilDirect: 'pro', linksCodigo: 'pro',
  whatsapp: 'business', disparo: 'business', integracoes: 'business',
  // fluxoLongo e lembretes: liberados em todos os planos por enquanto (regras de plano ficam para depois)
};
const BLOCOS_GRATIS = 2; // no plano Grátis, fluxos de até 2 blocos
const pode = (recurso) => temPlano(RECURSOS[recurso] || 'gratis');
const recursosLiberados = () => Object.fromEntries(Object.keys(RECURSOS).map((r) => [r, pode(r)]));
const avisoPlano = (recurso) => `Disponível no plano ${NOME_PLANO[RECURSOS[recurso]]}. Veja os planos em /vendas#planos.`;
// O que a automação usa e o plano não libera (vazio = pode salvar)
function bloqueioDaAutomacao(a) {
  if (a.gatilho === 'story' && !pode('story')) return avisoPlano('story');
  if (a.gatilho === 'mencao' && !pode('mencao')) return avisoPlano('mencao');
  if (a.gatilho === 'dm' && a.canal !== 'instagram' && !pode('whatsapp')) return avisoPlano('whatsapp');
  if (a.coletar && !pode('coleta')) return avisoPlano('coleta');
  if (a.tag && !pode('etiquetas')) return avisoPlano('etiquetas');
  if (a.soSeguidores && !pode('seguidores')) return avisoPlano('seguidores');
  if (a.postId === '__proximo__' && !pode('proximoPost')) return avisoPlano('proximoPost');
  const blocos = a.blocos || [];
  if (blocos.length > BLOCOS_GRATIS && !pode('fluxoLongo')) return `No plano Grátis, o fluxo pode ter até ${BLOCOS_GRATIS} blocos. ` + avisoPlano('fluxoLongo');
  if (blocos.some((b) => b.lembrete?.horas) && !pode('lembretes')) return avisoPlano('lembretes');
  if (blocos.some((b) => b.coletar) && !pode('coleta')) return avisoPlano('coleta');
  if (blocos.some((b) => b.tag) && !pode('etiquetas')) return avisoPlano('etiquetas');
  return '';
}

function upsertContato(id, extras = {}) {
  const agora = Date.now();
  let c = db.contatos[id];
  const novo = !c;
  if (!c) c = db.contatos[id] = { id, canal: canalDoContato(id), username: '', nome: '', tags: [], email: '', whatsapp: '', origem: '', primeiroContato: agora, ultimaMensagem: 0, ultimaInteracao: agora, estado: null };
  for (const [k, v] of Object.entries(extras)) if (v) c[k] = v;
  c.ultimaInteracao = agora;
  salvar();
  if (novo) emitirEvento('contato.novo', c);
  return { contato: c, novo };
}
function adicionarTag(c, tag) {
  if (tag && !c.tags.includes(tag)) { c.tags.push(tag); anotar(c.id, 'evento', `Ganhou a etiqueta ${tag}`); salvar(); emitirEvento('contato.etiqueta', c, { etiqueta: tag }); }
}

// ---------- Conversas: tudo o que a pessoa, o robô e você mandaram (últimas 200 por contato) ----------
function anotar(contatoId, de, texto, extra = {}) {
  const c = db.contatos[contatoId];
  if (!c || !texto) return;
  if (!Array.isArray(c.msgs)) c.msgs = [];
  c.msgs.push({ de, t: String(texto).slice(0, 1000), em: Date.now(), ...extra });
  if (c.msgs.length > 200) c.msgs.splice(0, c.msgs.length - 200);
  if (de !== 'evento') c.ultimaConversa = Date.now();
  if (de === 'pessoa') c.naoLidas = (c.naoLidas || 0) + 1;
  salvar();
}
function anotarEnvio(destino, texto, resposta, extra = {}) {
  if (!destino?.id) return;
  const mid = resposta?.message_id || resposta?.messages?.[0]?.id;
  if (mid) { db.midsEnviados.push(mid); if (db.midsEnviados.length > 500) db.midsEnviados.splice(0, db.midsEnviados.length - 500); }
  anotar(destino.id, destino.voce ? 'voce' : 'robo', texto, { ...(destino.fluxo && !destino.voce ? { fluxo: destino.fluxo } : {}), ...extra });
}
const janelaAte = (c) => (c?.ultimaMensagem ? c.ultimaMensagem + JANELA_24H : 0);

// ---------- Métricas de clique: o link do botão passa pelo servidor ----------
function linkRastreado(url, automacaoId, contatoId, depois = '', tag = '', espera = 0) {
  if (!url || !CFG.urlPublica || (!pode('metricas') && !depois && !tag)) return url; // "depois do clique" e etiqueta precisam passar pelo servidor
  const codigo = uidAtual() + '.' + crypto.randomBytes(6).toString('base64url');
  db.links[codigo] = { a: automacaoId || '', c: contatoId || '', u: url, em: Date.now(), cliques: 0, ...(depois ? { d: depois } : {}), ...(depois && espera ? { e: espera } : {}), ...(tag ? { t: tag } : {}) };
  const codigos = Object.keys(db.links);
  if (codigos.length > 20000) for (const k of codigos.slice(0, codigos.length - 20000)) delete db.links[k];
  salvar();
  return `${CFG.urlPublica}/l/${codigo}`;
}

// ---------- API do Instagram ----------
async function graph(metodo, caminho, corpo, params = {}) {
  const url = new URL(caminho.startsWith('http') ? caminho : hostGraph() + caminho);
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined) url.searchParams.set(k, v);
  if (!('access_token' in params)) url.searchParams.set('access_token', token()); // access_token: null = chamada sem token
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
    if (json.error?.code === 190 && !params.input_token) { db.conta.tokenValido = false; salvar(); } // token vencido ou revogado
    throw err;
  }
  return json;
}

// Envia texto e, se houver, um botão com link. Se o botão falhar, manda o link no texto.
// ---------- WhatsApp: envio pela Cloud API da Meta ----------
async function enviarWhatsApp(para, mensagem) {
  if (!wa().phoneNumberId) throw new Error('WhatsApp não conectado (Ajustes → WhatsApp)');
  return graph('POST', `${GRAPH_FB}/${wa().phoneNumberId}/messages`, { messaging_product: 'whatsapp', recipient_type: 'individual', to: para.replace(PREFIXO_WA, ''), ...mensagem }, { access_token: tokenWhatsApp() });
}
function mensagemWhatsApp({ texto, botaoTexto, botaoLink, botaoResposta }) {
  const corpoTexto = (texto || '').slice(0, 1024) || 'Aqui está 👇';
  if (botaoLink) return { type: 'interactive', interactive: { type: 'cta_url', body: { text: corpoTexto }, action: { name: 'cta_url', parameters: { display_text: (botaoTexto || 'Acessar').slice(0, 20), url: botaoLink } } } };
  if (botaoResposta) return { type: 'interactive', interactive: { type: 'button', body: { text: corpoTexto }, action: { buttons: [{ type: 'reply', reply: { id: botaoResposta.payload.slice(0, 256), title: botaoResposta.titulo.slice(0, 20) } }] } } };
  return { type: 'text', text: { body: (texto || '').slice(0, 4096), preview_url: true } };
}

async function enviar(destino, mensagem) {
  const r = await enviarCru(destino, mensagem);
  anotarEnvio(destino, mensagem.texto || '', r, mensagem.botaoLink ? { botoes: [mensagem.botaoTexto || 'Acessar'] } : {});
  return r;
}
async function enviarCru(destino, { texto, botaoTexto, botaoLink }) {
  if (ehWhatsApp(destino.id)) {
    try { return await enviarWhatsApp(destino.id, mensagemWhatsApp({ texto, botaoTexto, botaoLink })); }
    catch (e) {
      if (!botaoLink) throw e;
      console.warn('Botão do WhatsApp não aceito, enviando link no texto:', e.message);
      return enviarWhatsApp(destino.id, mensagemWhatsApp({ texto: `${texto || ''}\n\n👉 ${botaoLink}`.trim() }));
    }
  }
  const recipient = destino.commentId ? { comment_id: destino.commentId } : { id: destino.id };
  if (botaoLink) {
    try {
      return await graph('POST', `/${idConta()}/messages`, {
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
  return graph('POST', `/${idConta()}/messages`, { recipient, message: { text: (texto || '').slice(0, 1000) } });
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
// ---------- "Só entregar para quem me segue" ----------
const SEGUIR_PADRAO = 'Oi {nome}! Pra receber, é só me seguir (se ainda não segue) e tocar no botão abaixo 👇';
const SEGUIR_AINDA_NAO = 'Ainda não te encontrei nos meus seguidores 😅 Me segue e toca de novo no botão 👇';
const PAYLOAD_SEGUIR = 'DL_SEGUIR:';
const PAYLOAD_AUTOMACAO = 'DL_AUTO:'; // quebra-gelo ou item do menu fixo que dispara uma automação

// Mensagem com um botão de resposta (a pessoa toca e o sistema recebe o aviso "messaging_postbacks")
async function enviarBotaoResposta(destino, texto, titulo, payload) {
  const r = await enviarBotaoRespostaCru(destino, texto, titulo, payload);
  anotarEnvio(destino, texto, r, { botoes: [titulo] });
  return r;
}
async function enviarBotaoRespostaCru(destino, texto, titulo, payload) {
  if (ehWhatsApp(destino.id)) return enviarWhatsApp(destino.id, mensagemWhatsApp({ texto, botaoResposta: { titulo, payload } }));
  const recipient = destino.commentId ? { comment_id: destino.commentId } : { id: destino.id };
  try {
    return await graph('POST', `/${idConta()}/messages`, {
      recipient,
      message: { attachment: { type: 'template', payload: { template_type: 'button', text: texto.slice(0, 640), buttons: [{ type: 'postback', title: titulo.slice(0, 20), payload }] } } },
    });
  } catch (e) {
    console.warn('Botão de resposta não aceito, tentando resposta rápida:', e.message);
    return graph('POST', `/${idConta()}/messages`, {
      recipient,
      message: { text: texto.slice(0, 1000), quick_replies: [{ content_type: 'text', title: titulo.slice(0, 20), payload }] },
    });
  }
}

// A Meta só informa se a pessoa segue depois que ela mandou mensagem ou tocou num botão
async function segueAConta(contato) {
  if (ehWhatsApp(contato.id)) return true; // no WhatsApp não existe "seguir"
  const p = await graph('GET', `/${contato.id}`, null, { fields: 'is_user_follow_business,name,username' });
  if (p.username && !contato.username) contato.username = p.username;
  if (p.name && !contato.nome) contato.nome = p.name.split(' ')[0];
  return p.is_user_follow_business === true;
}

async function pedirParaSeguir(auto, contato, destino, primeiraVez) {
  const texto = preencher(primeiraVez ? auto.mensagemSeguir || SEGUIR_PADRAO : SEGUIR_AINDA_NAO, contato);
  const titulo = primeiraVez ? auto.botaoSeguir || 'Quero receber' : 'Já segui ✅';
  await enviarBotaoResposta(destino, texto, titulo, PAYLOAD_SEGUIR + auto.id);
  contato.estado = { seguir: auto.id };
  salvar();
}

// "Não repetir por X dias": marca e diz se a pessoa já recebeu esta automação há pouco
// Se a entrega falhar, a pessoa não fica marcada (pode tentar de novo)
function desmarcarRecebido(auto, contato) { if (contato?.recebeuAuto?.[auto.id]) { delete contato.recebeuAuto[auto.id]; salvar(); } }
function recebeuHaPouco(auto, contato) {
  const dias = Number(auto.naoRepetirDias || 0);
  if (!dias) return false;
  contato.recebeuAuto ||= {};
  const ultima = contato.recebeuAuto[auto.id] || 0;
  if (Date.now() - ultima < dias * 864e5) { registrar('pulado', contato.username, `Já recebeu esta automação nos últimos ${dias} dias`, auto.nome); return true; }
  contato.recebeuAuto[auto.id] = Date.now(); salvar();
  return false;
}

// Começa uma automação: se ela é "só para seguidores", confere antes de entregar
async function iniciarAutomacao(auto, contato, destino) {
  destino.fluxo = destino.fluxo || auto.nome;
  if (contato.roboPausado && !destino.manual) return; // você está atendendo essa pessoa
  if (auto.etiquetaOrigem && destino.origem && pode('etiquetas')) adicionarTag(contato, 'origem_' + destino.origem);
  if (!destino.commentId && !destino.manual && recebeuHaPouco(auto, contato)) return; // no comentário já foi conferido antes da resposta pública
  if (auto.pularClientes && contato.cliente && !destino.manual) { registrar('pulado', contato.username, 'Já é cliente: a automação não manda para quem já comprou', auto.nome); return; }
  if (!auto.soSeguidores || !pode('seguidores')) return dispararAutomacao(auto, contato, destino);
  if (destino.commentId) return pedirParaSeguir(auto, contato, destino, true); // no comentário ainda não dá para conferir
  let segue;
  try { segue = await segueAConta(contato); }
  catch (e) { registrar('erro', contato.username, 'Não consegui conferir se segue (link entregue mesmo assim): ' + e.message, auto.nome); segue = true; }
  if (segue) return dispararAutomacao(auto, contato, destino);
  await pedirParaSeguir(auto, contato, destino, true);
  registrar('pediu para seguir', contato.username, '', auto.nome);
}

async function dispararAutomacao(auto, contato, destino) {
  destino.fluxo = destino.fluxo || auto.nome;
  if (contato.estado?.seguir) contato.estado = null;
  if (auto.blocos?.length) {
    cancelarLembretes(contato.id, auto.id);
    await enviarBloco(auto, auto.blocos[0], contato, destino);
  } else if (auto.coletar && COLETA[auto.coletar] && !contato[auto.coletar] && pode('coleta')) {
    await enviar(destino, { texto: preencher(auto.perguntaColeta || (auto.coletar === 'email' ? 'Me passa seu melhor e-mail que eu já te mando 👇' : 'Me passa seu WhatsApp com DDD que eu já te mando 👇'), contato) });
    contato.estado = { coletar: auto.coletar, automacaoId: auto.id, tentativas: 0 };
  } else {
    await enviar(destino, { texto: preencher(auto.mensagem, contato), botaoTexto: auto.botaoTexto, botaoLink: linkRastreado(auto.botaoLink, auto.id, contato.id) });
  }
  if (pode('etiquetas')) adicionarTag(contato, auto.tag);
  auto.disparos = (auto.disparos || 0) + 1;
  salvar();
  emitirEvento('automacao.disparo', contato, { automacao: { id: auto.id, nome: auto.nome } });
}

// ---------- Fluxos: conversa em blocos ----------
// Cada bloco: mensagem + até 3 botões (ir para outro bloco ou abrir link), ou uma pergunta (e-mail/WhatsApp).
const PAYLOAD_BLOCO = 'DL_B:'; // DL_B:<automação>:<bloco>:<botão>
const blocoPorId = (auto, id) => (auto?.blocos || []).find((b) => b.id === id);
// No Grátis, só os primeiros blocos do fluxo funcionam
const blocoLiberado = (auto, bloco) => !!bloco && (pode('fluxoLongo') || auto.blocos.indexOf(bloco) < BLOCOS_GRATIS);
const PERGUNTA_PADRAO = { email: 'Me passa seu melhor e-mail que eu já te mando 👇', whatsapp: 'Me passa seu WhatsApp com DDD que eu já te mando 👇' };

function cancelarLembretes(contatoId, automacaoId) {
  const antes = db.lembretes.length;
  db.lembretes = db.lembretes.filter((l) => !(l.c === contatoId && (!automacaoId || l.a === automacaoId)));
  if (db.lembretes.length !== antes) salvar();
}
function agendarLembrete(auto, bloco, contato) {
  const horas = Number(bloco.lembrete?.horas || 0);
  if (!horas || !bloco.lembrete?.texto || !pode('lembretes')) return;
  const quando = Date.now() + horas * 3600e3;
  // A Meta só deixa mandar mensagem até 24h depois da última mensagem (ou toque) da pessoa
  if (!contato.ultimaMensagem || quando > contato.ultimaMensagem + JANELA_24H) return;
  cancelarLembretes(contato.id, auto.id);
  db.lembretes.push({ c: contato.id, a: auto.id, b: bloco.id, quando });
  salvar();
}

// Monta e envia a mensagem de um bloco (texto + botões) no Instagram ou no WhatsApp
// Fim do fluxo: bloco que não leva a lugar nenhum (sem "ir para bloco", sem "em seguida", sem "depois do clique")
const ehFimDoFluxo = (b) => !b.coletar && !b.seguir && !(b.botoes || []).some((x) => x.tipo !== 'link' || x.depois);
const PAYLOAD_HUMANO = 'DL_H:';
async function enviarMensagemBloco(auto, bloco, contato, destino, texto) {
  const r = await enviarMensagemBlocoCru(auto, bloco, contato, destino, texto);
  anotarEnvio(destino, preencher(texto || '', contato), r, { botoes: r?._botoes || [] });
  return r;
}
async function enviarMensagemBlocoCru(auto, bloco, contato, destino, texto) {
  const botoes = (bloco.botoes || []).slice(0, 3).map((b, i) => ({ ...b, payload: `${PAYLOAD_BLOCO}${auto.id}:${bloco.id}:${i}`, link: b.tipo === 'link' ? linkRastreado(urlDoBotao(b.url), auto.id, contato.id, b.depois, b.tagClique, b.espera) : '' }))
    .filter((b) => b.tipo !== 'link' || b.link); // variável vazia: o botão não vai (e fica registrado)
  if ((bloco.botoes || []).some((b) => b.tipo === 'link' && !urlDoBotao(b.url))) registrar('aviso', contato.username, 'Um botão ficou de fora: o link (variável) está vazio. Preencha em Ajustes → Variáveis.', auto.nome);
  const fp = db.falarComPessoa || {};
  if (fp.ativo && ehFimDoFluxo(bloco) && botoes.length < 3) botoes.push({ tipo: 'humano', titulo: fp.botao || 'Falar com uma pessoa', payload: PAYLOAD_HUMANO + auto.id });
  const marcar = (r) => { if (r && typeof r === 'object') Object.defineProperty(r, '_botoes', { value: botoes.map((b) => b.titulo), enumerable: false }); return r; };
  return marcar(await enviarBotoesDoBloco(destino, texto, contato, botoes));
}
async function enviarBotoesDoBloco(destino, texto, contato, botoes) {
  texto = preencher(texto || '', contato) || 'Aqui está 👇';
  if (!botoes.length) return enviarCru(destino, { texto });
  if (ehWhatsApp(destino.id)) {
    const links = botoes.filter((b) => b.tipo === 'link'), respostas = botoes.filter((b) => b.tipo !== 'link');
    if (!respostas.length && links.length === 1) return enviarCru(destino, { texto, botaoTexto: links[0].titulo, botaoLink: links[0].link });
    const corpo = [texto, ...links.map((b) => `👉 ${b.titulo}: ${b.link}`)].join('\n\n');
    if (!respostas.length) return enviarWhatsApp(destino.id, mensagemWhatsApp({ texto: corpo }));
    return enviarWhatsApp(destino.id, { type: 'interactive', interactive: { type: 'button', body: { text: corpo.slice(0, 1024) }, action: { buttons: respostas.map((b) => ({ type: 'reply', reply: { id: b.payload.slice(0, 256), title: b.titulo.slice(0, 20) } })) } } });
  }
  const recipient = destino.commentId ? { comment_id: destino.commentId } : { id: destino.id };
  try {
    return await graph('POST', `/${idConta()}/messages`, {
      recipient,
      message: { attachment: { type: 'template', payload: { template_type: 'button', text: texto.slice(0, 640), buttons: botoes.map((b) => (b.tipo === 'link' ? { type: 'web_url', url: b.link, title: b.titulo.slice(0, 20) } : { type: 'postback', title: b.titulo.slice(0, 20), payload: b.payload })) } } },
    });
  } catch (e) {
    console.warn('Botões não aceitos, enviando com respostas rápidas:', e.message);
    const links = botoes.filter((b) => b.tipo === 'link').map((b) => `👉 ${b.titulo}: ${b.link}`);
    const rapidas = botoes.filter((b) => b.tipo !== 'link').map((b) => ({ content_type: 'text', title: b.titulo.slice(0, 20), payload: b.payload }));
    return graph('POST', `/${idConta()}/messages`, { recipient, message: { text: [texto, ...links].join('\n\n').slice(0, 1000), ...(rapidas.length ? { quick_replies: rapidas } : {}) } });
  }
}

async function enviarBloco(auto, bloco, contato, destino, passos = 0) {
  if (!bloco || passos > 5 || !blocoLiberado(auto, bloco)) return; // passos: evita voltas sem fim (bloco A -> B -> A)
  if (pode('etiquetas')) adicionarTag(contato, bloco.tag);
  if (bloco.coletar && COLETA[bloco.coletar] && pode('coleta')) {
    if (contato[bloco.coletar]) return seguirDepois(auto, bloco.seguir, contato, destino, passos); // já temos esse dado: pula a pergunta
    await enviar(destino, { texto: preencher(bloco.texto || PERGUNTA_PADRAO[bloco.coletar], contato) });
    contato.estado = { coletar: bloco.coletar, automacaoId: auto.id, blocoId: bloco.id, tentativas: 0 };
    salvar();
    agendarLembrete(auto, bloco, contato);
    return;
  }
  await enviarMensagemBloco(auto, bloco, contato, destino, bloco.texto);
  const soLinks = (bloco.botoes || []).length && bloco.botoes.every((x) => x.tipo === 'link') && bloco.seguir;
  if ((bloco.botoes || []).length && !soLinks) {
    if (bloco.textoSegue) { contato.estado = { aguardaBotao: true, automacaoId: auto.id, blocoId: bloco.id }; salvar(); }
    return agendarLembrete(auto, bloco, contato);
  }
  // Bloco só com botões de link e "Em seguida": a conversa continua mesmo sem o clique
  // Sem botões: manda o próximo bloco em seguida (no comentário a Meta só deixa UMA mensagem)
  if (bloco.seguirHoras && blocoPorId(auto, bloco.seguir)) { // "Em seguida, depois de X horas"
    (db.aposClique ||= []).push({ c: contato.id, a: auto.id, b: bloco.seguir, quando: Date.now() + bloco.seguirHoras * 3600e3 }); salvar();
    return;
  }
  if (!destino.commentId) return seguirDepois(auto, bloco.seguir, contato, destino, passos);
}
async function seguirDepois(auto, blocoId, contato, destino, passos) {
  const proximo = blocoPorId(auto, blocoId);
  if (!proximo) return;
  await esperar(passos ? 1500 : 800); // um respiro entre as mensagens, como numa conversa
  return enviarBloco(auto, proximo, contato, destino, passos + 1);
}

// A pessoa tocou num botão de um fluxo
async function aoTocarBotaoDoFluxo(payload, contato, destino, tituloTocado) {
  const [autoId, blocoId, i] = payload.slice(PAYLOAD_BLOCO.length).split(':');
  const auto = db.automacoes.find((a) => a.id === autoId);
  const bloco = blocoPorId(auto, blocoId);
  const botao = bloco?.botoes?.[Number(i)];
  if (!auto || !botao) { registrar('botão', contato.username, tituloTocado || '', '— botão de um fluxo que mudou ou não existe mais'); return; }
  cancelarLembretes(contato.id, auto.id);
  if (contato.estado?.aguardaBotao) contato.estado = null;
  registrar('botão', contato.username, botao.titulo, auto.nome);
  emitirEvento('fluxo.botao', contato, { automacao: { id: auto.id, nome: auto.nome }, bloco: bloco.nome || bloco.id, botao: botao.titulo });
  destino.fluxo = auto.nome;
  try { await enviarBloco(auto, blocoPorId(auto, botao.bloco), contato, destino); }
  catch (e) { registrar('erro', contato.username, e.message, auto.nome); }
}

// De minuto em minuto: manda os lembretes que venceram, em todas as contas
async function cuidarDosLembretes() {
  const agora = Date.now();
  for (const uid of todosEspacos()) {
    await comConta(uid, async () => {
      await cuidarDosCarrinhos(agora).catch((e) => console.error('Carrinhos:', e));
      const prontos = (db.aposClique || []).filter((g) => g.quando <= agora);
      if (prontos.length) {
        db.aposClique = db.aposClique.filter((g) => g.quando > agora);
        salvar();
        for (const g of prontos) {
          const auto = db.automacoes.find((a) => a.id === g.a), bloco = blocoPorId(auto, g.b), contato = db.contatos[g.c];
          if (!acessoDa(uid).liberado || !auto?.ativa || !bloco || !contato || contato.roboPausado) continue;
          if (agora > (contato.ultimaMensagem || 0) + JANELA_24H - 60e3) { registrar('lembrete', contato.username, 'Não enviado: passou das 24h da última mensagem', auto.nome); continue; }
          await enviarBloco(auto, bloco, contato, { id: contato.id, fluxo: auto.nome }).catch((e) => registrar('erro', contato.username, e.message, auto.nome));
        }
      }
      const vencidos = db.lembretes.filter((l) => l.quando <= agora);
      if (!vencidos.length) return;
      db.lembretes = db.lembretes.filter((l) => l.quando > agora);
      salvar();
      for (const l of vencidos) {
        if (!acessoDa(uid).liberado) { db.lembretes = []; salvar(); break; }
        const auto = db.automacoes.find((a) => a.id === l.a), bloco = blocoPorId(auto, l.b), contato = db.contatos[l.c];
        if (!auto?.ativa || !bloco || !contato || contato.roboPausado) continue;
        if (agora > (contato.ultimaMensagem || 0) + JANELA_24H - 60e3) { registrar('lembrete', contato.username, 'Não enviado: passou das 24h da última mensagem', auto.nome); continue; }
        try {
          if (bloco.coletar) await enviar({ id: contato.id, fluxo: auto.nome }, { texto: preencher(bloco.lembrete.texto, contato) });
          else await enviarMensagemBloco(auto, bloco, contato, { id: contato.id, fluxo: auto.nome }, bloco.lembrete.texto);
          registrar('lembrete', contato.username, bloco.lembrete.texto.slice(0, 80), auto.nome);
        } catch (e) { registrar('erro', contato.username, 'Lembrete: ' + e.message, auto.nome); }
      }
    });
  }
}

// ---------- Resultados por post ----------
// Cada contato guarda o post em que comentou primeiro (origemPost); cliques, dados e vendas dele contam para esse post.
function contarNoPost(mediaId, campo, quanto = 1) {
  if (!mediaId) return;
  const e = (db.estatPosts[mediaId] ||= { comentarios: 0, gatilhos: 0, directs: 0, contatos: 0, dados: 0, cliques: 0, vendas: 0, valor: 0, ultimo: 0 });
  e[campo] = (e[campo] || 0) + quanto;
  e.ultimo = Date.now();
  salvar();
}

// ---------- Vendas pela Cakto ----------
// O aviso traz { secret, event, data }. Os nomes dos campos variam um pouco entre os tipos de aviso.
function lerAvisoCakto(corpo) {
  let d = corpo.data;
  if (Array.isArray(d)) d = d[0];
  d = d && typeof d === 'object' ? d : {};
  const c = d.customer || {};
  const link = [d.checkoutUrl, d.checkout_url, d.checkoutLink].find((u) => /^https?:\/\//.test(u || '')) || '';
  return {
    evento: String(corpo.event || '').trim(),
    id: String(d.id || d.refId || ''),
    nome: String(c.name || d.customerName || '').trim().slice(0, 80),
    email: String(c.email || d.customerEmail || '').trim().toLowerCase().slice(0, 120),
    telefone: String(c.phone || c.cellphone || d.customerCellphone || d.customerPhone || '').replace(/\D/g, '').slice(0, 15),
    produto: String(d.product?.name || d.offer?.name || d.productName || '').slice(0, 80),
    oferta: String(d.offer?.id || ''),
    valor: Number(d.amount ?? d.baseAmount ?? d.offer?.price ?? 0) || 0,
    link,
    quando: Date.parse(d.paidAt || d.createdAt || '') || Date.now(),
  };
}
// Telefone para comparar: DDD + últimos 8 números (ignora o 55 e o 9 a mais)
const chaveTelefone = (n) => { let d = String(n || '').replace(/\D/g, ''); if (d.startsWith('55') && d.length >= 12) d = d.slice(2); return d.length >= 10 ? d.slice(0, 2) + d.slice(-8) : ''; };
function contatoDaVenda(v) {
  const tel = chaveTelefone(v.telefone);
  return Object.values(db.contatos).find((c) => (v.email && c.email === v.email) || (tel && (chaveTelefone(c.whatsapp) === tel || (ehWhatsApp(c.id) && chaveTelefone(c.id.replace(PREFIXO_WA, '')) === tel)))) || null;
}
const NOME_EVENTO_CAKTO = { purchase_approved: 'Compra aprovada', purchase_refused: 'Compra recusada', refund: 'Reembolso', chargeback: 'Chargeback', checkout_abandonment: 'Carrinho abandonado', subscription_canceled: 'Assinatura cancelada', subscription_renewed: 'Assinatura renovada', subscription_created: 'Assinatura criada', subscription_paused: 'Assinatura pausada', subscription_reactivated: 'Assinatura reativada', subscription_renewal_refused: 'Renovação recusada', refund_requested: 'Pedido de reembolso', pix_gerado: 'Pix gerado', boleto_gerado: 'Boleto gerado', picpay_gerado: 'PicPay gerado' };
const reais = (v) => (v ? ' (R$ ' + Number(v).toFixed(2).replace('.', ',') + ')' : '');
function virouCliente(c, v) {
  if (!c.cliente && c.origemPost && v) { contarNoPost(c.origemPost, 'vendas'); contarNoPost(c.origemPost, 'valor', Number(v.valor) || 0); }
  c.cliente = true;
  adicionarTag(c, db.cakto.tagCliente || 'cliente');
  db.agendados = db.agendados.filter((a) => !(a.tipo === 'carrinho' && a.c === c.id)); // comprou: não lembra do carrinho
}
async function aoReceberCakto(corpo) {
  const v = lerAvisoCakto(corpo);
  const chave = v.evento + ':' + (v.id || `${v.email}:${v.oferta}:${v.quando}`);
  if (db.vendasIds.includes(chave)) return 'repetido';
  db.vendasIds.push(chave); if (db.vendasIds.length > 1000) db.vendasIds.splice(0, db.vendasIds.length - 1000);
  try { aplicarPlanoVendido(v); } catch (e) { console.error('Plano pela Cakto:', e); }
  const c = contatoDaVenda(v);
  db.vendas.unshift({ ...v, contato: c?.id || '', em: Date.now() });
  db.vendas.length = Math.min(db.vendas.length, 300);
  const nomeEv = NOME_EVENTO_CAKTO[v.evento] || v.evento;
  registrar('venda', c?.username || v.email || v.nome, `${nomeEv}: ${v.produto}${reais(v.valor)}`);
  if (c) anotar(c.id, 'evento', `${nomeEv}: ${v.produto || 'produto'}${reais(v.valor)}`);
  if (v.evento === 'purchase_approved' || v.evento === 'subscription_renewed') {
    if (c) {
      virouCliente(c, v);
      const janelaAberta = Date.now() < janelaAte(c);
      if (db.cakto.obrigado && janelaAberta && !c.roboPausado && v.evento === 'purchase_approved') {
        try { await enviar({ id: c.id, fluxo: 'Cakto' }, { texto: preencher(db.cakto.obrigado, c) }); } catch (e) { registrar('erro', c.username, 'Obrigado da compra: ' + e.message); }
      }
    }
  } else if (v.evento === 'checkout_abandonment') {
    const ca = db.cakto.carrinho;
    if (c && ca.ativo && !c.cliente) {
      db.agendados = db.agendados.filter((a) => !(a.tipo === 'carrinho' && a.c === c.id));
      db.agendados.push({ tipo: 'carrinho', c: c.id, quando: Date.now() + Math.max(5, Number(ca.minutos) || 30) * 60e3, link: v.link || ca.link || '', produto: v.produto });
    }
  } else if (['refund', 'chargeback', 'subscription_canceled'].includes(v.evento) && c) {
    adicionarTag(c, { refund: 'reembolso', chargeback: 'chargeback', subscription_canceled: 'assinatura-cancelada' }[v.evento]);
    if (v.evento !== 'subscription_canceled') { c.cliente = false; c.tags = c.tags.filter((x) => x !== (db.cakto.tagCliente || 'cliente')); }
  }
  salvar();
  return c ? 'ok' : 'sem contato';
}
// Contato passou e-mail/WhatsApp depois de comprar: liga a compra a ele
function conferirComprasAntigas(c) {
  for (const v of db.vendas) {
    if (v.contato || (v.evento !== 'purchase_approved' && v.evento !== 'subscription_renewed')) continue;
    if ((v.email && v.email === c.email) || (chaveTelefone(v.telefone) && chaveTelefone(v.telefone) === chaveTelefone(c.whatsapp))) {
      v.contato = c.id; virouCliente(c, v);
      anotar(c.id, 'evento', `Compra encontrada: ${v.produto || 'produto'}${reais(v.valor)}`);
    }
  }
}
async function cuidarDosCarrinhos(agora) {
  const vencidos = db.agendados.filter((a) => a.quando <= agora);
  if (!vencidos.length) return;
  db.agendados = db.agendados.filter((a) => a.quando > agora);
  salvar();
  for (const a of vencidos) {
    const c = db.contatos[a.c];
    if (!c || c.cliente || c.roboPausado || !db.cakto.carrinho.ativo) continue;
    if (agora > janelaAte(c) - 60e3) { registrar('carrinho', c.username, 'Lembrete não enviado: passou das 24h da última mensagem'); continue; }
    try {
      await enviar({ id: c.id, fluxo: 'Cakto' }, { texto: preencher(db.cakto.carrinho.texto, c), botaoTexto: 'Finalizar compra', botaoLink: a.link ? linkRastreado(a.link, 'cakto', c.id) : '' });
      registrar('carrinho', c.username, 'Lembrete do carrinho enviado' + (a.produto ? ': ' + a.produto : ''));
    } catch (e) { registrar('erro', c.username, 'Lembrete do carrinho: ' + e.message); }
  }
}

// "Próximo post que eu publicar": a automação se prende ao primeiro post publicado depois de salva
const POST_PROXIMO = '__proximo__';
// Ligada e dentro da agenda (se tiver datas de início e fim)
const ligada = (a) => a.ativa && (!a.de || Date.now() >= a.de) && (!a.ate || Date.now() <= a.ate);
const dataDoPost = new Map();
async function automacaoDoProximoPost(mediaId, texto) {
  if (!pode('proximoPost')) return null;
  const candidatas = db.automacoes.filter((a) => ligada(a) && a.gatilho === 'comentario' && a.postId === POST_PROXIMO && bateGatilho(a, texto));
  if (!candidatas.length || !mediaId) return null;
  let info = dataDoPost.get(mediaId);
  if (!info) {
    try {
      const m = await graph('GET', `/${mediaId}`, null, { fields: 'timestamp,caption' });
      info = { quando: Date.parse(m.timestamp) || 0, legenda: m.caption || '' };
      dataDoPost.set(mediaId, info);
    } catch (e) { registrar('erro', '', 'Próximo post: não consegui ler o post: ' + e.message); return null; }
  }
  const auto = candidatas.find((a) => info.quando >= (a.proximoDesde || a.criadaEm || 0));
  if (!auto) return null;
  auto.postId = mediaId;
  auto.postLegenda = (info.legenda || 'Post novo').slice(0, 120);
  auto.postIds = [mediaId];
  auto.postLegendas = [auto.postLegenda];
  salvar();
  registrar('próximo post', '', `A automação agora vale para o post "${auto.postLegenda.slice(0, 60)}"`, auto.nome);
  return auto;
}

async function aoComentar(valor, naLive = false) {
  const commentId = valor.comment_id || valor.id; // login unificado manda "comment_id"; o antigo manda "id"
  const autor = valor.from || {};
  if (!commentId || !autor.id) return;
  if (autor.id === db.conta.userId || autor.id === db.conta.id || (db.conta.username && autor.username === db.conta.username)) return; // ignora a própria conta
  if (db.comentariosProcessados.includes(commentId)) return;
  db.comentariosProcessados.unshift(commentId);
  db.comentariosProcessados.length = Math.min(db.comentariosProcessados.length, 2000);

  const mediaId = valor.media?.id || '';
  contarNoPost(mediaId, 'comentarios');
  // Na Live, primeiro as automações "Comentário em Live"; depois as de comentário em "todos os posts"
  let auto = naLive ? db.automacoes.find((a) => ligada(a) && a.gatilho === 'live' && bateGatilho(a, valor.text)) : null;
  if (!auto) auto = db.automacoes.find((a) => ligada(a) && a.gatilho === 'comentario' && a.postId !== POST_PROXIMO && valeNoPost(a, mediaId) && bateGatilho(a, valor.text));
  if (!auto && !naLive) auto = await automacaoDoProximoPost(mediaId, valor.text);
  if (!auto) return;
  contarNoPost(mediaId, 'gatilhos');

  const { contato, novo: contatoNovo } = upsertContato(autor.id, { username: autor.username });
  if (!contato.origemPost && mediaId) { contato.origemPost = mediaId; if (contatoNovo) contarNoPost(mediaId, 'contatos'); }
  registrar('comentário', autor.username, valor.text, auto.nome);
  anotar(autor.id, 'evento', `Comentou "${String(valor.text || '').slice(0, 120)}"`);

  // Uma vez por pessoa por publicação
  if (auto.umaVezPorPost && mediaId) {
    contato.postsRespondidos ||= [];
    const chavePost = auto.id + ':' + mediaId;
    if (contato.postsRespondidos.includes(chavePost)) { registrar('comentário', autor.username, 'Já recebeu nesta publicação: não respondi de novo', auto.nome); return; }
    contato.postsRespondidos.push(chavePost);
    if (contato.postsRespondidos.length > 200) contato.postsRespondidos.splice(0, contato.postsRespondidos.length - 200);
    salvar();
  }
  if (recebeuHaPouco(auto, contato)) return;
  const respostas = (auto.respostasPublicas || []).filter(Boolean);
  if (respostas.length) {
    try { await responderComentario(commentId, preencher(sortear(respostas), contato)); }
    catch (e) { registrar('erro', autor.username, 'Resposta pública: ' + e.message, auto.nome); }
  }
  if (contato.roboPausado) { registrar('comentário', autor.username, 'Robô pausado para essa pessoa: direct não enviado', auto.nome); return; }
  const tipoMidia = String(valor.media?.media_product_type || '').toUpperCase();
  const origem = naLive || tipoMidia === 'LIVE' ? 'live' : tipoMidia === 'REELS' ? 'reels' : 'post';
  try { await iniciarAutomacao(auto, contato, { commentId, id: autor.id, origem }); contarNoPost(mediaId, 'directs'); registrar('enviado', autor.username, auto.soSeguidores ? 'Direct enviado (pedindo para seguir)' : 'Direct enviado', auto.nome); }
  catch (e) { desmarcarRecebido(auto, contato); registrar('erro', autor.username, 'Direct: ' + e.message, auto.nome); }
}

// Descreve fotos, vídeos, áudios e mensagens com botões (de outros robôs) em vez de "[foto ou anexo]"
function descreverAnexos(anexos) {
  const NOMES = { image: '📷 Foto', video: '🎥 Vídeo', audio: '🎤 Áudio', file: '📎 Arquivo', share: '🔗 Compartilhou uma publicação', ig_reel: '🎬 Compartilhou um Reels', reel: '🎬 Compartilhou um Reels', story_mention: '[mencionou você no Story]', animated_image: '🖼️ GIF', sticker: '🙂 Figurinha', like_heart: '❤️' };
  const partes = (anexos || []).map((a) => {
    const pl = a.payload || {};
    const els = pl.generic?.elements || pl.elements || (pl.title || pl.subtitle || pl.text ? [pl] : []);
    if (a.type === 'template' || a.type === 'fallback' || els.length) {
      const txt = els.map((e) => [e.title, e.subtitle || e.text].filter(Boolean).join('\n') + ((e.buttons || pl.buttons || []).length ? '\n' + (e.buttons || pl.buttons).map((b) => `[${b.title}]`).join(' ') : '')).filter(Boolean).join('\n\n');
      return txt ? '🧩 ' + txt : '🧩 Mensagem com botões';
    }
    return NOMES[a.type] || '📎 Anexo';
  });
  return partes.join('\n');
}

async function aoReceberMensagem(ev) {
  const remetente = ev.sender?.id;
  // Cópia de uma mensagem que saiu da conta: se não foi o sistema, foi você pelo app do Instagram
  if (ev.message?.is_echo) {
    const para = ev.recipient?.id, mid = ev.message.mid;
    if (para && db.contatos[para] && !db.midsEnviados.includes(mid)) anotar(para, 'voce', ev.message.text || descreverAnexos(ev.message.attachments) || '📎 Anexo', { pelo: 'app' });
    return;
  }
  if (!remetente || remetente === db.conta.userId || remetente === db.conta.id) return;
  if (ev.read || ev.reaction) return;

  // Pedido de exclusão de dados (prometido na política de privacidade)
  if (/^apagar (os )?meus dados[.!]*$/.test(normalizar(ev.message?.text || ''))) {
    const antigo = db.contatos[remetente];
    delete db.contatos[remetente];
    if (antigo?.username) db.historico = db.historico.filter((h) => h.contato !== antigo.username);
    registrar('exclusão', '', 'Um contato pediu e teve os dados apagados');
    try { await enviar({ id: remetente }, { texto: 'Pronto! Apagamos os seus dados da nossa lista de contatos. 🗑️' }); }
    catch (e) { registrar('erro', '', 'Confirmação de exclusão: ' + e.message); }
    return;
  }

  // Chegou por um link ig.me com código (ex.: ig.me/m/conta?ref=bio): etiqueta com o código
  const ref = pode('linksCodigo') && (ev.referral?.ref || ev.message?.referral?.ref || ev.postback?.referral?.ref);
  if (ref) {
    const { contato: c } = upsertContato(remetente);
    const etiqueta = String(ref).toLowerCase().replace(/[^a-z0-9_=-]+/g, '-').slice(0, 40);
    if (!c.origem) c.origem = etiqueta;
    adicionarTag(c, etiqueta);
    if (!c.username) await buscarPerfil(c);
    registrar('origem', c.username, `Chegou pelo link ig.me com o código "${etiqueta}"`);
    if (!ev.message && !ev.postback) return; // só abriu a conversa pelo link: nada a responder
  }

  // Avisos que não são uma mensagem nova (mensagem editada, troca de atendimento, etc.): ignora
  if (!ev.message && !ev.postback) return;

  const { contato, novo } = upsertContato(remetente);
  contato.mensagemAnterior = contato.ultimaMensagem || 0;
  contato.ultimaMensagem = Date.now();
  {
    const anexosRec = ev.message?.attachments || [];
    const conteudo = ev.postback ? ev.postback.title || 'tocou num botão'
      : ev.message?.text || (anexosRec.length ? descreverAnexos(anexosRec) : '');
    anotar(remetente, 'pessoa', conteudo, ev.postback || ev.message?.quick_reply ? { botao: true } : {});
  }
  if (ev.canal === 'whatsapp') {
    const numero = remetente.replace(PREFIXO_WA, '');
    if (!contato.whatsapp) contato.whatsapp = numero;
    if (!contato.username) contato.username = '+' + numero;
    if (ev.nomePerfil && !contato.nome) contato.nome = ev.nomePerfil.split(' ')[0];
  }
  salvar();
  const destino = { id: remetente };
  const texto = ev.message?.text || ev.postback?.payload || '';
  if (!contato.username) buscarPerfil(contato);

  // 0) Resposta ao pedido de "me segue"
  const payload = ev.postback?.payload || ev.message?.quick_reply?.payload || '';
  // Pediu para falar com uma pessoa: pausa o robô e avisa você
  if (payload.startsWith(PAYLOAD_HUMANO)) {
    contato.roboPausado = true; contato.precisaDeVoce = true; contato.estado = null;
    cancelarLembretes(contato.id);
    anotar(contato.id, 'evento', 'Pediu para falar com você');
    registrar('pediu atendimento', contato.username, '', db.automacoes.find((a) => a.id === payload.slice(PAYLOAD_HUMANO.length))?.nome);
    try { await enviar(destino, { texto: preencher(db.falarComPessoa?.resposta || 'Certo! Já já eu te respondo por aqui 🙌', contato) }); }
    catch (e) { registrar('erro', contato.username, e.message); }
    return;
  }
  // Robô pausado: você está atendendo essa pessoa
  if (contato.roboPausado) {
    contato.precisaDeVoce = true; salvar();
    registrar('direct', contato.username, texto, '— robô pausado (responda você)');
    return;
  }
  const digitouQueSegue = contato.estado?.seguir && /^(ja segui|segui|pronto|ja sigo|sigo|ok)[ !.✅]*$/.test(normalizar(texto));
  if (payload.startsWith(PAYLOAD_BLOCO)) return aoTocarBotaoDoFluxo(payload, contato, destino, ev.postback?.title || texto);
  if (payload.startsWith(PAYLOAD_AUTOMACAO)) {
    const auto = db.automacoes.find((a) => a.id === payload.slice(PAYLOAD_AUTOMACAO.length));
    if (!auto) { registrar('direct', contato.username, ev.postback?.title || texto, '— botão de uma automação que não existe mais'); return; }
    registrar(ev.postback?.title ? 'botão' : 'direct', contato.username, ev.postback?.title || '', auto.nome);
    try { await iniciarAutomacao(auto, contato, destino); } catch (e) { registrar('erro', contato.username, e.message, auto.nome); }
    return;
  }
  if (payload.startsWith(PAYLOAD_SEGUIR) || digitouQueSegue) {
    const auto = db.automacoes.find((a) => a.id === (payload.startsWith(PAYLOAD_SEGUIR) ? payload.slice(PAYLOAD_SEGUIR.length) : contato.estado.seguir));
    if (!auto) return;
    let segue;
    try { segue = await segueAConta(contato); }
    catch (e) { registrar('erro', contato.username, 'Não consegui conferir se segue (link entregue mesmo assim): ' + e.message, auto.nome); segue = true; }
    try {
      if (segue) { await dispararAutomacao(auto, contato, destino); registrar('enviado', contato.username, 'Seguidor confirmado: link entregue', auto.nome); }
      else { await pedirParaSeguir(auto, contato, destino, false); registrar('ainda não segue', contato.username, '', auto.nome); }
    } catch (e) { registrar('erro', contato.username, e.message, auto.nome); }
    return;
  }

  // 0) Estava esperando um toque num botão e a pessoa digitou: vale como resposta e segue o fluxo
  if (contato.estado?.aguardaBotao) {
    const est = contato.estado; contato.estado = null; salvar();
    const auto = db.automacoes.find((a) => a.id === est.automacaoId), bloco = blocoPorId(auto, est.blocoId);
    if (auto?.ativa && bloco?.textoSegue && blocoPorId(auto, bloco.textoSegue)) {
      cancelarLembretes(contato.id, auto.id);
      registrar('resposta digitada', contato.username, texto, auto.nome);
      try { await enviarBloco(auto, blocoPorId(auto, bloco.textoSegue), contato, { ...destino, fluxo: auto.nome }); } catch (e) { registrar('erro', contato.username, e.message, auto.nome); }
      return;
    }
  }
  // 1) Está no meio de uma coleta (e-mail / WhatsApp)?
  if (contato.estado?.coletar) {
    const regra = COLETA[contato.estado.coletar];
    const auto = db.automacoes.find((a) => a.id === contato.estado.automacaoId);
    if (regra && regra.valida(texto)) {
      const estadoColeta = contato.estado;
      contato[contato.estado.coletar] = regra.limpa(texto);
      contato.estado = null;
      const campo = Object.keys(COLETA).find((k) => contato[k] === regra.limpa(texto)) || auto?.coletar;
      const blocoColeta = blocoPorId(auto, estadoColeta.blocoId);
      registrar('coletado', contato.username, `${campo}: ${texto}`, auto?.nome);
      anotar(contato.id, 'evento', `Passou o ${campo === 'email' ? 'e-mail' : 'WhatsApp'}`);
      if (contato.origemPost) contarNoPost(contato.origemPost, 'dados');
      conferirComprasAntigas(contato);
      emitirEvento('contato.dado_coletado', contato, { campo, valor: contato[campo], automacao: auto ? { id: auto.id, nome: auto.nome } : null });
      if (auto && blocoColeta) {
        cancelarLembretes(contato.id, auto.id);
        salvar();
        try { if (blocoPorId(auto, blocoColeta.seguir)) await seguirDepois(auto, blocoColeta.seguir, contato, destino, 1); else await enviar(destino, { texto: 'Recebido! ✅' }); }
        catch (e) { registrar('erro', contato.username, e.message, auto.nome); }
        return;
      }
      if (auto) await enviar(destino, { texto: preencher(auto.mensagem, contato), botaoTexto: auto.botaoTexto, botaoLink: linkRastreado(auto.botaoLink, auto.id, contato.id) });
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
    // Menção: só automações de menção (ou "qualquer resposta"); resposta ao story: palavra-chave
    const auto = pode('story') && db.automacoes.find((a) => ligada(a) && a.gatilho === 'story' && (ehMencao ? a.mencao || a.qualquer : !a.soMencao && bateGatilho(a, texto)));
    if (auto) {
      registrar(ehMencao ? 'menção no story' : 'resposta ao story', contato.username, texto, auto.nome);
      try { await iniciarAutomacao(auto, contato, { ...destino, origem: 'story' }); } catch (e) { desmarcarRecebido(auto, contato); registrar('erro', contato.username, e.message, auto.nome); }
      return;
    }
  }

  // 3) Palavra-chave no direct
  const canal = canalDoContato(remetente);
  const auto = db.automacoes.find((a) => ligada(a) && a.gatilho === 'dm' && ((a.canal || 'instagram') === canal || a.canal === 'todos') && bateGatilho(a, texto));
  if (auto) {
    registrar('direct', contato.username, texto, auto.nome);
    try { await iniciarAutomacao(auto, contato, { ...destino, origem: 'direct' }); } catch (e) { desmarcarRecebido(auto, contato); registrar('erro', contato.username, e.message, auto.nome); }
    return;
  }

  // 4) Boas-vindas: primeira conversa sem palavra-chave; não repete para a mesma pessoa em 7 dias
  const conversaNova = novo || Date.now() - (contato.mensagemAnterior || 0) > JANELA_24H;
  if (db.boasVindas.ativa && conversaNova && Date.now() - (contato.boasVindasEm || 0) > 7 * 864e5) {
    registrar('boas-vindas', contato.username, texto);
    contato.boasVindasEm = Date.now(); salvar();
    try { await enviar({ ...destino, fluxo: 'Boas-vindas' }, { texto: preencher(db.boasVindas.mensagem, contato), botaoTexto: db.boasVindas.botaoTexto, botaoLink: db.boasVindas.botaoLink ? linkRastreado(urlDoBotao(db.boasVindas.botaoLink), '', contato.id) : '' }); } catch (e) { registrar('erro', contato.username, e.message); }
    return;
  }
  contato.precisaDeVoce = true; salvar();
  registrar('direct', contato.username, texto, '— sem automação (responda você)');
}

// Alguém marcou a conta num post ou comentário de OUTRA pessoa: resposta pública (a Meta não permite direct aqui)
// O WhatsApp manda as mensagens noutro formato: converte para o formato que o resto do sistema já entende
function traduzirWhatsApp(valor) {
  if (valor.metadata?.phone_number_id && wa().phoneNumberId && valor.metadata.phone_number_id !== wa().phoneNumberId) return [];
  const nomes = Object.fromEntries((valor.contacts || []).map((c) => [c.wa_id, c.profile?.name || '']));
  return (valor.messages || []).map((m) => {
    const ev = { canal: 'whatsapp', sender: { id: PREFIXO_WA + m.from }, nomePerfil: nomes[m.from] || '', timestamp: Number(m.timestamp) * 1000 };
    if (m.type === 'interactive') {
      const r = m.interactive?.button_reply || m.interactive?.list_reply || {};
      ev.postback = { mid: m.id, payload: r.id || '', title: r.title || '' };
    } else if (m.type === 'button') {
      ev.postback = { mid: m.id, payload: m.button?.payload || m.button?.text || '', title: m.button?.text || '' };
    } else {
      ev.message = { mid: m.id, text: m.text?.body || m.image?.caption || m.video?.caption || m.document?.caption || '' };
    }
    if (m.referral?.source_url || m.referral?.ref) ev.referral = { ref: m.referral.ref || 'anuncio' };
    return ev;
  });
}

async function aoMencionar(valor) {
  const mediaId = valor.media_id;
  const commentId = valor.comment_id;
  if (!mediaId) return;
  const chave = 'mencao:' + (commentId || mediaId);
  if (db.comentariosProcessados.includes(chave)) return;
  db.comentariosProcessados.unshift(chave);
  db.comentariosProcessados.length = Math.min(db.comentariosProcessados.length, 2000);
  salvar();

  const autos = pode('mencao') ? db.automacoes.filter((a) => ligada(a) && a.gatilho === 'mencao') : [];
  if (!autos.length) return;

  let texto = '';
  let autor = '';
  try {
    if (commentId) {
      const r = await graph('GET', `/${idConta()}`, null, { fields: `mentioned_comment.comment_id(${commentId}){text,media{username}}` });
      texto = r.mentioned_comment?.text || '';
      autor = r.mentioned_comment?.media?.username || ''; // dono do post (a Meta não informa quem comentou)
    } else {
      const r = await graph('GET', `/${idConta()}`, null, { fields: `mentioned_media.media_id(${mediaId}){caption,username}` });
      texto = r.mentioned_media?.caption || '';
      autor = r.mentioned_media?.username || '';
    }
  } catch (e) {
    registrar('erro', '', 'Menção: não consegui ler o post ou comentário: ' + e.message);
    return;
  }
  if (autor && autor === db.conta.username) return; // a própria conta

  const auto = autos.find((a) => bateGatilho(a, texto));
  if (!auto) return;
  const respostas = (auto.respostasPublicas || []).filter(Boolean);
  registrar('menção', autor, texto, auto.nome);
  if (!respostas.length) return;
  try {
    const corpo = { media_id: mediaId, message: preencher(sortear(respostas), { username: autor }) };
    if (commentId) corpo.comment_id = commentId;
    await graph('POST', `/${idConta()}/mentions`, null, corpo);
    auto.disparos = (auto.disparos || 0) + 1;
    salvar();
    registrar('enviado', autor, 'Resposta pública à menção', auto.nome);
  } catch (e) { registrar('erro', autor, 'Resposta à menção: ' + e.message, auto.nome); }
}

async function buscarPerfil(contato) {
  if (ehWhatsApp(contato.id)) return;
  try {
    const p = await graph('GET', `/${contato.id}`, null, { fields: 'name,username' });
    contato.username = p.username || contato.username;
    contato.nome = (p.name || '').split(' ')[0] || contato.nome;
    salvar();
  } catch { /* nem sempre a Meta libera o perfil; tudo bem */ }
}

// ---------- Token ----------
// Token antigo (IGAA...): vence em 60 dias e é renovado sozinho a cada 20 dias.
async function renovarTokenSeNecessario(forcar = false) {
  if (!token() || !tokenDoInstagram()) return;
  const idade = Date.now() - (db.conta.tokenAtualizadoEm || 0);
  if (!forcar && db.conta.tokenAtualizadoEm && idade < 20 * 24 * 60 * 60 * 1000) return;
  try {
    const r = await graph('GET', 'https://graph.instagram.com/refresh_access_token', null, { grant_type: 'ig_refresh_token' });
    db.conta.token = r.access_token;
    db.conta.tokenAtualizadoEm = Date.now();
    db.conta.expiraEm = Date.now() + (r.expires_in || 0) * 1000;
    salvar();
    console.log('Token renovado. Válido por mais', Math.round(r.expires_in / 86400), 'dias.');
  } catch (e) {
    console.error('Não consegui renovar o token:', e.message);
  }
}

// Token do login unificado: a validade é a escolhida na configuração da Meta. Aqui só conferimos.
async function verificarToken() {
  if (!token() || tokenDoInstagram() || !CFG.metaAppId || !CFG.appSecret) return null;
  try {
    const r = await graph('GET', `${GRAPH_FB}/debug_token`, null, { input_token: token(), access_token: `${CFG.metaAppId}|${CFG.appSecret}` });
    const d = r.data || {};
    db.conta.tokenValido = !!d.is_valid;
    db.conta.expiraEm = d.expires_at ? d.expires_at * 1000 : 0; // 0 = não vence
    db.conta.permissoes = d.scopes || [];
    salvar();
    if (!d.is_valid) console.error('O token da Meta não é mais válido. Conecte de novo pelo painel.');
    return d;
  } catch (e) {
    console.error('Não consegui conferir o token:', e.message);
    return null;
  }
}

// Avisos que a conta assina. "mentions" só existe no login unificado (no antigo vem junto com "comments").
// Guarda de quem é cada conta (para os avisos da Meta irem para o cliente certo)
function registrarDono(tipo, id) {
  if (!id) return;
  const uid = uidAtual();
  for (const [k, v] of Object.entries(usuarios.indice[tipo])) if (v === uid && tipo === 'wa') delete usuarios.indice[tipo][k];
  usuarios.indice[tipo][String(id)] = uid;
  salvarUsuarios();
}
// Desconectar: tira a conta do índice (os avisos da Meta/Cakto deixam de chegar aqui) e apaga a chave guardada.
// Automações, contatos e ajustes continuam; é só conectar de novo.
function desconectarInstagram() {
  const uid = uidAtual();
  for (const [k, v] of Object.entries(usuarios.indice.ig)) if (v === uid) delete usuarios.indice.ig[k];
  salvarUsuarios();
  db.conta = structuredClone(DB_PADRAO.conta);
  registrar('ajuste', '', 'Instagram desconectado');
}
function desconectarWhatsAppConta() {
  const uid = uidAtual();
  for (const [k, v] of Object.entries(usuarios.indice.wa)) if (v === uid) delete usuarios.indice.wa[k];
  salvarUsuarios();
  db.canais.whatsapp = structuredClone(DB_PADRAO.canais.whatsapp);
  registrar('ajuste', '', 'WhatsApp desconectado');
}
function desconectarCakto() {
  db.cakto.segredo = ''; delete db.cakto.ultimoAviso; delete db.cakto.ultimoRecusado;
  registrar('ajuste', '', 'Cakto desconectada');
}
const CAMPOS_WEBHOOK = 'comments,live_comments,mentions,messages,messaging_postbacks,messaging_referral';
const CAMPOS_WEBHOOK_IG = 'comments,live_comments,messages,messaging_postbacks,messaging_referral';

async function conectarConta() {
  if (tokenDoInstagram()) {
    // Login do Instagram (antigo)
    const eu = await graph('GET', '/me', null, { fields: 'user_id,username' });
    db.conta.id = eu.id;
    db.conta.userId = eu.user_id || eu.id;
    db.conta.username = eu.username;
    registrarDono('ig', eu.id);
    if (eu.user_id) registrarDono('ig', eu.user_id);
    await graph('POST', '/me/subscribed_apps', null, { subscribed_fields: CAMPOS_WEBHOOK_IG });
    if (!db.conta.tokenAtualizadoEm) db.conta.tokenAtualizadoEm = Date.now();
    salvar();
    return eu;
  }
  // Login unificado: /me é o "usuário do sistema"; as contas do Instagram vêm de /me/assigned_instagram_accounts
  const r = await graph('GET', '/me/assigned_instagram_accounts', null, { fields: 'id,username' });
  const contas = r.data || [];
  if (!contas.length) throw new Error('Esse token não tem nenhuma conta do Instagram. Conecte de novo e marque a sua conta do Instagram.');
  const desejada = (process.env.IG_USERNAME || '').replace(/^@/, '').toLowerCase();
  const conta = (desejada && contas.find((c) => (c.username || '').toLowerCase() === desejada)) || contas[0];
  db.conta.id = conta.id;
  db.conta.userId = conta.id;
  db.conta.username = conta.username;
  registrarDono('ig', conta.id);
  await graph('POST', `/${conta.id}/subscribed_apps`, null, { subscribed_fields: CAMPOS_WEBHOOK });
  db.conta.tokenAtualizadoEm = Date.now();
  salvar();
  await verificarToken();
  return conta;
}

// ---------- Botão "Conectar com Facebook / Instagram" (login unificado) ----------
let provaCache = null;
const estadosLogin = new Map(); // estado -> validade (protege o retorno do login)
function urlRetorno(req) {
  const base = CFG.urlPublica || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
  return `${base}/conectar/retorno`;
}
const loginDisponivel = () => !!(CFG.metaAppId && CFG.configId && CFG.appSecret);

// Clique num link rastreado (/l/código): conta e leva para o endereço de verdade
function abrirLink(res, codigo) {
  const L = db.links[codigo];
  if (!L) return paginaAviso(res, 'Link não encontrado', 'Este link expirou ou não existe.', false);
  const primeiro = !L.cliques;
  L.cliques = (L.cliques || 0) + 1;
  const auto = db.automacoes.find((a) => a.id === L.a);
  const contato = db.contatos[L.c];
  if (auto) { auto.cliques = (auto.cliques || 0) + 1; if (primeiro) auto.cliquesUnicos = (auto.cliquesUnicos || 0) + 1; }
  if (contato) contato.ultimoClique = Date.now();
  salvar();
  let site = '';
  try { site = new URL(L.u).hostname; } catch { /* endereço estranho: só leva */ }
  registrar('clique', contato?.username || '', site, auto?.nome || (L.a === 'disparo' ? 'mensagem em massa' : ''));
  if (contato) anotar(contato.id, 'evento', `Abriu o link ${site}`);
  if (contato?.origemPost && primeiro) contarNoPost(contato.origemPost, 'cliques');
  if (contato && L.t) adicionarTag(contato, L.t);
  if (contato && auto) cancelarLembretes(contato.id, auto.id); // clicou: não precisa de lembrete
  emitirEvento('link.clique', contato, { link: L.u, automacao: auto ? { id: auto.id, nome: auto.nome } : null });
  if (primeiro && L.d && auto?.ativa && contato) {
    cancelarLembretes(contato.id, auto.id);
    const proximo = blocoPorId(auto, L.d);
    if (proximo && Date.now() < (contato.ultimaMensagem || 0) + JANELA_24H) {
      const uid = uidAtual();
      if (L.e) { // espera alguns minutos (a pessoa ainda está na página)
        (db.aposClique ||= []).push({ c: contato.id, a: auto.id, b: proximo.id, quando: Date.now() + L.e * 60e3 });
        salvar();
      } else setTimeout(() => comConta(uid, () => !contato.roboPausado && enviarBloco(auto, proximo, contato, { id: contato.id, fluxo: auto.nome }).catch((e) => registrar('erro', contato.username, e.message, auto.nome))), 1500);
    }
  }
  res.writeHead(302, { Location: L.u, 'Cache-Control': 'no-store' });
  return res.end();
}

function paginaAviso(res, titulo, texto, ok) {
  res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' });
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  res.end(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(titulo)} · Direct Lucrativo</title><link rel="icon" href="/favicon.ico" sizes="any">`
    + `<style>@font-face{font-family:Archivo;font-weight:800;src:url(/fontes/archivo-latin-800-normal.woff2) format('woff2')}@font-face{font-family:Inter;font-weight:400;src:url(/fontes/inter-latin-400-normal.woff2) format('woff2')}`
    + `body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0E100D;color:#F2F5EE;font:400 16px/1.55 Inter,system-ui,sans-serif;padding:24px}`
    + `main{max-width:440px;background:#161915;border:1px solid #272B24;border-radius:16px;padding:28px}img{height:40px;margin-bottom:22px}h1{font:800 24px Archivo,sans-serif;margin:0 0 8px;color:${ok ? '#9DFF3A' : '#FF6B6B'}}`
    + `a{display:inline-flex;margin-top:18px;height:48px;align-items:center;padding:0 20px;border-radius:12px;background:#9DFF3A;color:#0E100D;font:800 15px Archivo,sans-serif;text-decoration:none}</style></head>`
    + `<body><main><img src="/marca/logo-escuro.svg" alt="Direct Lucrativo"><h1>${esc(titulo)}</h1><p>${esc(texto)}</p><a href="/">Voltar ao painel</a></main></body></html>`);
}

// ---------- Servidor HTTP ----------
// Sessão antiga (uma senha só): continua valendo como administrador, para ninguém ser deslogado na troca
const sessaoAntiga = () => crypto.createHmac('sha256', CFG.senhaPainel || 'sem-senha').update('painel').digest('hex');
const DURACAO_SESSAO = 30 * 24 * 60 * 60 * 1000;
function lerCookie(req, nome) {
  const c = (req.headers.cookie || '').split(';').map((x) => x.trim()).find((x) => x.startsWith(nome + '='));
  return c ? decodeURIComponent(c.slice(nome.length + 1)) : '';
}
// Devolve o id do cliente logado (ou vazio)
function logado(req) {
  const valor = lerCookie(req, 'sessao');
  if (!valor) return '';
  if (CFG.senhaPainel && valor === sessaoAntiga() && !usuarios.usuarios[ADMIN]?.senha) return ADMIN; // vale até o administrador criar a senha própria
  const s = usuarios.sessoes[valor];
  if (!s || s.ate < Date.now() || !usuarios.usuarios[s.uid]) return '';
  return s.uid;
}
function abrirSessao(req, uid) {
  const valor = crypto.randomBytes(32).toString('base64url');
  const agora = Date.now();
  for (const [k, v] of Object.entries(usuarios.sessoes)) if (v.ate < agora) delete usuarios.sessoes[k];
  usuarios.sessoes[valor] = { uid, em: agora, ate: agora + DURACAO_SESSAO };
  salvarUsuarios();
  const seguro = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `sessao=${valor}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${DURACAO_SESSAO / 1000}${seguro}`;
}
function fecharSessao(req) {
  delete usuarios.sessoes[lerCookie(req, 'sessao')];
  salvarUsuarios();
}
// Senhas guardadas só como "scrypt$sal$resumo" (nunca a senha em si)
function resumoSenha(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  return `scrypt$${sal}$${crypto.scryptSync(senha, sal, 64).toString('hex')}`;
}
function senhaConfere(senha, guardada) {
  const [tipo, sal, resumo] = String(guardada || '').split('$');
  if (tipo !== 'scrypt' || !sal || !resumo) return false;
  const tentativa = crypto.scryptSync(String(senha), sal, 64);
  const certo = Buffer.from(resumo, 'hex');
  return certo.length === tentativa.length && crypto.timingSafeEqual(certo, tentativa);
}
function iguais(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const usuarioPorEmail = (email) => Object.values(usuarios.usuarios).find((u) => u.email && u.email === String(email || '').trim().toLowerCase());
const usuarioPublico = (u) => (u ? { id: u.id, nome: u.nome, email: u.email, plano: u.plano, admin: !!u.admin, temSenha: !!u.senha, fotoEm: u.foto ? u.fotoEm || 1 : 0 } : null);
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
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
  const chaves = [CFG.appSecret, CFG.appSecretInstagram].filter(Boolean);
  if (!chaves.length) return true; // sem APP_SECRET não dá para conferir (configure para mais segurança)
  const recebida = req.headers['x-hub-signature-256'] || '';
  return chaves.some((chave) => {
    const esperada = 'sha256=' + crypto.createHmac('sha256', chave).update(bruto).digest('hex');
    return recebida.length === esperada.length && crypto.timingSafeEqual(Buffer.from(recebida), Buffer.from(esperada));
  });
}
let ultimoAvisoAssinatura = 0;
// De quem é o aviso: pela conta do Instagram (entry.id) ou pelo número do WhatsApp
function donoDoAviso(corpo, entrada) {
  if (corpo.object === 'whatsapp_business_account') {
    const numero = (entrada.changes || []).map((m) => m.value?.metadata?.phone_number_id).find(Boolean);
    if (numero && usuarios.indice.wa[numero]) return usuarios.indice.wa[numero];
  } else if (usuarios.indice.ig[String(entrada.id)]) return usuarios.indice.ig[String(entrada.id)];
  // Enquanto só existe a conta do administrador, tudo vai para ela (como antes das contas de clientes)
  return todosEspacos().length === 1 ? ADMIN : '';
}

// Em quais posts a automação vale: vazio = todos; "__proximo__" = próximo post; ou até 3 posts escolhidos
const MAX_POSTS = 3;
function postsDaAutomacao(a) {
  if (a.postId === '__proximo__') return { postId: '__proximo__', postIds: [], postLegendas: [], postLegenda: String(a.postLegenda || '').slice(0, 120) };
  let ids = Array.isArray(a.postIds) ? a.postIds : a.postId ? [a.postId] : [];
  let legendas = Array.isArray(a.postLegendas) ? a.postLegendas : a.postId ? [a.postLegenda || ''] : [];
  ids = ids.map((x) => String(x || '').trim()).filter(Boolean).slice(0, MAX_POSTS);
  legendas = ids.map((_, i) => String(legendas[i] || '').slice(0, 120));
  return { postId: ids[0] || '', postIds: ids, postLegendas: legendas, postLegenda: legendas[0] || '' };
}
const valeNoPost = (a, mediaId) => {
  const ids = a.postIds?.length ? a.postIds : a.postId ? [a.postId] : [];
  return !ids.length || ids.includes(mediaId);
};

// Fluxo: até 20 blocos, cada um com até 3 botões
const textoCurto = (v, n) => String(v || '').trim().slice(0, n);
const idSeguro = (v) => String(v || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
function limparBlocos(blocos) {
  if (!Array.isArray(blocos)) return [];
  const lista = blocos.slice(0, 20).map((b) => ({
    id: idSeguro(b.id) || novoId(),
    nome: textoCurto(b.nome, 40),
    texto: String(b.texto || '').slice(0, 640),
    coletar: ['email', 'whatsapp'].includes(b.coletar) ? b.coletar : '',
    botoes: (Array.isArray(b.botoes) ? b.botoes : []).slice(0, 3).map((x) => ({
      titulo: textoCurto(x.titulo, 20) || 'Continuar',
      tipo: x.tipo === 'link' ? 'link' : 'bloco',
      bloco: idSeguro(x.bloco),
      url: urlValida(x.url) ? String(x.url).trim().slice(0, 1000) : '',
      depois: idSeguro(x.depois),
      espera: Math.min(1380, Math.max(0, Math.round(Number(x.espera) || 0))), // minutos entre o clique e o próximo bloco
      tagClique: textoCurto(x.tagClique, 40),
    })).filter((x) => (x.tipo === 'link' ? x.url : true)),
    seguir: idSeguro(b.seguir),
    seguirHoras: Math.min(23, Math.max(0, Number(b.seguirHoras) || 0)), // "Em seguida" depois de X horas (0 = na hora)
    textoSegue: idSeguro(b.textoSegue), // se a pessoa digitar em vez de tocar num botão, vai para este bloco
    tag: textoCurto(b.tag, 40),
    lembrete: { horas: Math.min(23, Math.max(0, Number(b.lembrete?.horas) || 0)), texto: String(b.lembrete?.texto || '').slice(0, 640) },
  }));
  for (const b of lista) if (b.coletar) b.botoes = []; // bloco de pergunta: a pessoa responde digitando
  return lista;
}

// Pastas: as criadas pelo cliente + as que já estão em alguma automação
function listaDePastas() {
  return [...new Set([...(db.pastas || []), ...db.automacoes.map((a) => a.pasta).filter(Boolean)])].sort((x, y) => x.localeCompare(y, 'pt-BR', { numeric: true }));
}
// ---------- Iscas: cada isca vira uma automação de comentário a partir de um modelo único ----------
const MODELO_ISCA = {
  pagina: 'https://headrodri.com.br/iscas',
  publicas: 'Te mandei no Direct! 📩\nEnviado! Confere seu Direct 👀',
  msg1: 'Oi! Vi que você comentou [PALAVRA]. 👋\n\nAntes de te mandar: você já me segue? 😂\n\nÉ aqui que eu posto os próximos passos pra transformar seu conhecimento em produto lucrativo com IA, um de cada vez.',
  botaoSim: 'Já sigo, manda aí', botaoSeguir: 'Vou seguir agora',
  msgSeguir: 'Boa! Segue lá e toca aqui quando seguir. 👇', botaoSegui: 'Segui, pode mandar',
  msg2: 'Tá aqui seu [PALAVRA] 👇', botaoEntrega: 'PEGAR O MATERIAL',
  minutosPergunta: 2,
  msg3: '[PERGUNTA]\n\nAh, e o [PALAVRA] é só uma das etapas.\n\nO caminho inteiro, pra descobrir e estruturar seu produto em aproximadamente 40 minutos com a IA fazendo a parte pesada, é o Produto Lucrativo: 👇',
  horas: 3,
  msg4: 'Conseguiu abrir o [PALAVRA]? Faz ele hoje, leva poucos minutos.\n\nE se quiser o processo completo, com todas as etapas na ordem, é o Produto Lucrativo, R$ 47. 👇',
  botaoProduto: 'Produto Lucrativo', linkProduto: 'https://headrodri.com.br/produto-lucrativo',
  pasta: 'Iscas · Vídeos',
};
const modeloIsca = () => ({ ...MODELO_ISCA, ...(db.modeloIsca || {}) });
const slugIsca = (t) => normalizar(t).replace(/[^a-z0-9]/g, '').slice(0, 30);
function automacaoDaIsca(i, antiga) {
  const m = modeloIsca(), produto = /^https?:\/\//.test(m.linkProduto || '') ? [{ titulo: m.botaoProduto || 'Produto Lucrativo', tipo: 'link', url: m.linkProduto }] : [], P = i.nome, troca = (t) => String(t || '').replace(/\[PALAVRA\]/g, P).replace(/\[PERGUNTA\]/g, i.pergunta || '').replace(/\s+([!?.,])/g, '$1').trim();
  return limparAutomacao({
    ...(antiga || {}), id: antiga?.id, nome: antiga?.nome || `Isca ${P}`, pasta: antiga?.pasta || m.pasta, gatilho: 'comentario', palavras: i.palavras, primeiraPalavra: true, naoRepetirDias: 7,
    qualquer: false, exata: false, postIds: [], postId: '', ativa: !!i.ativa, respostasPublicas: String(m.publicas || '').split('\n').map((x) => x.trim()).filter(Boolean),
    blocos: [
      { id: 'confirma', nome: 'Confirmação + seguir', texto: troca(m.msg1), botoes: [{ titulo: m.botaoSim, tipo: 'bloco', bloco: 'entrega' }, { titulo: m.botaoSeguir, tipo: 'bloco', bloco: 'seguir' }], textoSegue: 'entrega' },
      { id: 'seguir', nome: 'Vou seguir agora', texto: troca(m.msgSeguir), botoes: [{ titulo: m.botaoSegui, tipo: 'bloco', bloco: 'entrega' }], textoSegue: 'entrega' },
      { id: 'entrega', nome: 'Entrega', tag: 'isca-' + i.slug, texto: troca(m.msg2), botoes: [{ titulo: m.botaoEntrega, tipo: 'link', url: `${m.pagina}?isca=${i.slug}` }], seguir: 'pergunta', seguirHoras: (Number(m.minutosPergunta) || 0) / 60 },
      { id: 'pergunta', nome: 'Pergunta', texto: troca(m.msg3), botoes: produto, seguir: m.msg4 ? 'lembrete' : '', seguirHoras: Number(m.horas) || 3 },
      ...(m.msg4 ? [{ id: 'lembrete', nome: 'Algumas horas depois', texto: troca(m.msg4), botoes: produto }] : []),
    ],
    disparos: antiga?.disparos || 0, criadaEm: antiga?.criadaEm,
  });
}
// Cria ou atualiza a automação ligada à isca
function sincronizarIsca(i) {
  const k = db.automacoes.findIndex((a) => a.id === i.automacaoId);
  const antiga = k >= 0 ? db.automacoes[k] : null;
  const a = automacaoDaIsca(i, antiga);
  if (antiga) db.automacoes[k] = { ...a, cliques: antiga.cliques || 0, cliquesUnicos: antiga.cliquesUnicos || 0 };
  else { db.automacoes.unshift(a); i.automacaoId = a.id; }
  if (a.pasta && !(db.pastas ||= []).includes(a.pasta)) db.pastas.push(a.pasta);
  return a;
}
const iscaPublica = (i) => ({ slug: i.slug, nome: i.nome, desc: i.desc, link: i.link });

const nomeDePasta = (v) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, 40);

function limparAutomacao(a) {
  const lista = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\n,]/)).map((s) => s.trim()).filter(Boolean);
  return {
    id: a.id || novoId(),
    nome: String(a.nome || 'Sem nome').slice(0, 80),
    pasta: String(a.pasta || '').trim().slice(0, 40), // pasta só para organizar a lista (ex.: "Mapa do Produto")
    ativa: a.ativa !== false,
    gatilho: ['comentario', 'dm', 'story', 'mencao', 'live'].includes(a.gatilho) ? a.gatilho : 'comentario',
    canal: a.gatilho === 'dm' && ['instagram', 'whatsapp', 'todos'].includes(a.canal) ? a.canal : 'instagram',
    palavras: lista(a.palavras),
    qualquer: !!a.qualquer,
    exata: !!a.exata,
    mencao: !!a.mencao,
    ...postsDaAutomacao(a),
    proximoDesde: Number(a.proximoDesde || 0),
    respostasPublicas: (Array.isArray(a.respostasPublicas) ? a.respostasPublicas : String(a.respostasPublicas || '').split('\n')).map((s) => s.trim()).filter(Boolean),
    mensagem: String(a.mensagem || ''),
    botaoTexto: String(a.botaoTexto || '').slice(0, 20),
    botaoLink: /^https?:\/\//.test(a.botaoLink || '') ? a.botaoLink : '',
    coletar: ['email', 'whatsapp'].includes(a.coletar) ? a.coletar : '',
    perguntaColeta: String(a.perguntaColeta || ''),
    soSeguidores: !!a.soSeguidores,
    pularClientes: !!a.pularClientes,
    etiquetaOrigem: !!a.etiquetaOrigem,
    umaVezPorPost: !!a.umaVezPorPost,
    primeiraPalavra: !!a.primeiraPalavra,
    naoRepetirDias: Math.min(90, Math.max(0, Math.round(Number(a.naoRepetirDias) || 0))), // mesma pessoa não recebe de novo por X dias
    soMencao: !!a.soMencao,
    de: Number(a.de) || 0,
    ate: Number(a.ate) || 0,
    mensagemSeguir: String(a.mensagemSeguir || '').slice(0, 640),
    botaoSeguir: String(a.botaoSeguir || '').slice(0, 20),
    tag: String(a.tag || '').trim().slice(0, 40),
    blocos: limparBlocos(a.blocos),
    disparos: Number(a.disparos || 0),
    criadaEm: a.criadaEm || Date.now(),
  };
}

const TIPOS = { svg: 'image/svg+xml', png: 'image/png', ico: 'image/x-icon', woff2: 'font/woff2', html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8' };
const compactados = new Map(); // arquivo -> versão compactada (gzip), para a página carregar mais rápido
function arquivoPublico(res, relativo, req) {
  const arquivo = path.join(__dirname, 'public', relativo);
  if (!arquivo.startsWith(path.join(__dirname, 'public') + path.sep) || !fs.existsSync(arquivo)) { res.writeHead(404); return res.end('não encontrado'); }
  const ext = relativo.split('.').pop();
  const headers = { 'Content-Type': TIPOS[ext] || 'application/octet-stream', 'Cache-Control': ext === 'html' ? 'no-cache' : 'public, max-age=604800' };
  let conteudo = fs.readFileSync(arquivo);
  if (req && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && ['html', 'js', 'svg'].includes(ext)) {
    const chave = arquivo + ':' + fs.statSync(arquivo).mtimeMs;
    if (!compactados.has(chave)) compactados.set(chave, zlib.gzipSync(conteudo, { level: 9 }));
    conteudo = compactados.get(chave);
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  }
  res.writeHead(200, headers);
  res.end(conteudo);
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
    if (!assinaturaValida(req, bruto)) {
      if (Date.now() - ultimoAvisoAssinatura > 60000) { // no máximo 1 registro por minuto
        ultimoAvisoAssinatura = Date.now();
        registrar('erro', '', 'Aviso da Meta recusado: a assinatura não confere. Confira se o APP_SECRET na Railway é a "Chave secreta do app" (Configurações do app → Básico).');
      }
      res.writeHead(401); return res.end('assinatura inválida');
    }
    res.writeHead(200); res.end('EVENT_RECEIVED'); // responde rápido; processa depois
    let corpo;
    try { corpo = JSON.parse(bruto.toString('utf8')); } catch { return; }
    for (const entrada of corpo.entry || []) {
      const uid = donoDoAviso(corpo, entrada);
      if (!uid) { console.warn('Aviso de uma conta que não está no Direct Lucrativo:', entrada.id); continue; }
      if (!acessoDa(uid).liberado) continue; // acesso terminou: o robô para até a pessoa assinar
      await comConta(uid, async () => {
        for (const mudanca of entrada.changes || []) {
          if (mudanca.field === 'comments' || (mudanca.field === 'live_comments' && pode('lives'))) await aoComentar(mudanca.value || {}, mudanca.field === 'live_comments').catch((e) => console.error(e));
          if (mudanca.field === 'mentions') await aoMencionar(mudanca.value || {}).catch((e) => console.error(e));
          if (mudanca.field === 'messages' && mudanca.value?.messaging_product === 'whatsapp' && pode('whatsapp')) {
            for (const ev of traduzirWhatsApp(mudanca.value)) await aoReceberMensagem(ev).catch((e) => console.error(e));
          }
        }
        for (const ev of entrada.messaging || []) await aoReceberMensagem(ev).catch((e) => console.error(e));
      });
    }
    return;
  }

  if (p === '/saude') return json(res, 200, { ok: true });
  if (p === '/api/sessao') return json(res, 200, { logado: !!logado(req) }, { 'Cache-Control': 'no-store' });

  // --- Iscas (pública): a página de captura do site pergunta nome, frase e link da isca ---
  const pubIsca = p.match(/^\/api\/publico\/iscas\/(u_[a-z0-9]+|c_[a-z0-9]+)$/);
  if (pubIsca) {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60' };
    if (!usuarios.usuarios[pubIsca[1]] && !todosEspacos().includes(pubIsca[1])) return json(res, 404, { erro: 'conta não encontrada' }, cors);
    const lista = espaco(pubIsca[1]).iscas || [];
    const pedida = slugIsca(url.searchParams.get('isca') || '');
    const i = lista.find((x) => x.slug === pedida && x.ativa);
    return json(res, i ? 200 : 404, i ? iscaPublica(i) : { erro: 'isca não encontrada' }, cors);
  }

  // --- Prova social (pública): só números reais e depoimentos aprovados pelo administrador ---
  if (p === '/api/publico/prova') {
    const agora = Date.now();
    if (!provaCache || agora - provaCache.em > 10 * 60e3) {
      let mensagens = 0, contatos = 0, dados = 0;
      for (const uid of todosEspacos()) {
        const e = espaco(uid);
        mensagens += e.automacoes.reduce((t, a) => t + (a.disparos || 0), 0);
        const cs = Object.values(e.contatos);
        contatos += cs.length; dados += cs.filter((c) => c.email || c.whatsapp).length;
      }
      const contas = Object.values(usuarios.usuarios).filter((u) => !u.admin).length;
      provaCache = { em: agora, dados: { contas, mensagens, contatos, dados } };
    }
    const admin = url.searchParams.get('previa') === '1' && usuarios.usuarios[logado(req)]?.admin;
    const dep = (usuarios.depoimentos || []).filter((d) => d.aprovado || admin).slice(0, 12).map(({ nome, perfil, tipo, texto, resultado, aprovado }) => ({ nome, perfil, tipo, texto, resultado, ...(admin ? { aprovado } : {}) }));
    return json(res, 200, { numeros: provaCache.dados, depoimentos: dep, previa: !!admin }, { 'Cache-Control': admin ? 'no-store' : 'public, max-age=300' });
  }

  // --- Aviso de venda da Cakto: /cakto/<conta> ---
  const avisoCakto = p.match(/^\/cakto\/([uc]_[a-z0-9]+)$/);
  if (avisoCakto && req.method === 'POST') {
    const conta = avisoCakto[1];
    if (!espacoExiste(conta)) return json(res, 404, { erro: 'conta não encontrada' });
    let corpo = {};
    try { corpo = JSON.parse((await lerCorpo(req)).toString() || '{}'); } catch { return json(res, 400, { erro: 'JSON inválido' }); }
    return comConta(conta, async () => {
      const segredo = db.cakto.segredo;
      if (!segredo || !iguais(String(corpo.secret || ''), segredo)) { db.cakto.ultimoRecusado = Date.now(); salvar(); registrar('erro', '', 'Aviso da Cakto recusado: chave secreta não confere'); return json(res, 401, { erro: 'chave secreta não confere' }); }
      db.cakto.ultimoAviso = Date.now(); salvar();
      try { return json(res, 200, { ok: true, resultado: await aoReceberCakto(corpo) }); }
      catch (e) { console.error('Cakto:', e); return json(res, 200, { ok: false }); }
    });
  }

  // --- Login unificado: ida para a Meta (só para quem está logado no painel) ---
  if (p === '/conectar' && req.method === 'GET') {
    const quem = logado(req);
    if (!quem) { res.writeHead(302, { Location: '/entrar' }); return res.end(); }
    if (!loginDisponivel()) return paginaAviso(res, 'Falta configurar', 'Cadastre META_APP_ID, META_CONFIG_ID e APP_SECRET na Railway para usar este botão.', false);
    const estado = crypto.randomBytes(16).toString('hex');
    for (const [k, v] of estadosLogin) if (v.ate < Date.now()) estadosLogin.delete(k);
    estadosLogin.set(estado, { ate: Date.now() + 15 * 60 * 1000, uid: contaDaSessao(req, quem) });
    const destino = new URL('https://www.facebook.com/' + CFG.versaoGraph + '/dialog/oauth');
    destino.searchParams.set('client_id', CFG.metaAppId);
    destino.searchParams.set('config_id', CFG.configId);
    destino.searchParams.set('redirect_uri', urlRetorno(req));
    destino.searchParams.set('response_type', 'code');
    destino.searchParams.set('state', estado);
    destino.searchParams.set('override_default_response_type', 'true'); // como no link gerado pela Meta
    destino.searchParams.set('prompt', 'login'); // mostra as opções Instagram e Facebook
    res.writeHead(302, { Location: destino.toString() });
    return res.end();
  }
  // --- Login unificado: volta da Meta com o código, que vira o token ---
  if (p === '/conectar/retorno' && req.method === 'GET') {
    const estado = url.searchParams.get('state') || '';
    const validade = estadosLogin.get(estado);
    estadosLogin.delete(estado);
    if (!validade || validade.ate < Date.now()) return paginaAviso(res, 'Conexão expirada', 'Volte ao painel e clique em "Conectar com Facebook / Instagram" de novo.', false);
    if (url.searchParams.get('error')) return paginaAviso(res, 'Conexão cancelada', url.searchParams.get('error_description') || 'A conexão não foi concluída. Tente de novo pelo painel.', false);
    const codigo = url.searchParams.get('code');
    if (!codigo) return paginaAviso(res, 'Conexão não concluída', 'A Meta não devolveu o código de acesso. Tente de novo pelo painel.', false);
    return comConta(validade.uid, async () => { try {
      const r = await graph('GET', `${GRAPH_FB}/oauth/access_token`, null, {
        client_id: CFG.metaAppId, client_secret: CFG.appSecret, redirect_uri: urlRetorno(req), code: codigo, access_token: null,
      });
      db.conta.token = r.access_token;
      db.conta.tokenAtualizadoEm = Date.now();
      salvar();
      const conta = await conectarConta();
      registrar('conexão', conta.username, 'Conta conectada pelo login unificado da Meta');
      return paginaAviso(res, 'Conta conectada', `Tudo certo: @${conta.username} está ligada ao Direct Lucrativo.`, true);
    } catch (e) {
      registrar('erro', '', 'Conexão pelo login unificado: ' + e.message);
      return paginaAviso(res, 'Não deu certo', e.message, false);
    } });
  }

  // --- Link rastreado: conta o clique e leva para o endereço de verdade ---
  const curto = p.match(/^\/l\/(?:([A-Za-z0-9_]{1,24})\.)?([A-Za-z0-9_-]{6,16})$/);
  if (curto) {
    const dono = !curto[1] ? ADMIN : /^[uc]_/.test(curto[1]) ? curto[1] : 'u_' + curto[1]; // links antigos não tinham o "u_"
    if (!espacoExiste(dono)) return paginaAviso(res, 'Link não encontrado', 'Este link expirou ou não existe.', false);
    return comConta(dono, () => abrirLink(res, (curto[1] ? curto[1] + '.' : '') + curto[2]));
  }


  // --- Arquivos da marca (logo, ícones e fontes) ---
  if (p === '/favicon.ico') return arquivoPublico(res, 'marca/favicon.ico');
  if (p === '/site.webmanifest') return json(res, 200, MANIFESTO, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
  const estatico = p.match(/^\/(marca|fontes)\/([a-z0-9][a-z0-9.-]*\.(svg|png|ico|woff2))$/);
  if (estatico) return arquivoPublico(res, `${estatico[1]}/${estatico[2]}`);
  if (p === '/marca' || p === '/marca/') return arquivoPublico(res, 'marca/index.html');
  // Página de apresentação e vendas
  if (p === '/vendas' || p === '/vendas/') return arquivoPublico(res, 'vendas/index.html', req);
  if (p === '/vendas/vendas.js') return arquivoPublico(res, 'vendas/vendas.js', req);
  // Página de entrada (login dos clientes)
  if (p === '/entrar' || p === '/entrar/') return arquivoPublico(res, 'entrar/index.html', req);
  // Página de criar conta (separada do login)
  if (p === '/criar-conta' || p === '/criar-conta/') return arquivoPublico(res, 'criar-conta/index.html', req);

  // --- Painel ---
  if (p === '/' || p === '/painel') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', 'painel.html')));
  }
  if (p === '/politica-de-privacidade') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Política de privacidade · Direct Lucrativo</title><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/marca/favicon.svg" type="image/svg+xml"><style>@font-face{font-family:Archivo;font-weight:800;src:url(/fontes/archivo-latin-800-normal.woff2) format('woff2')}@font-face{font-family:Inter;font-weight:400;src:url(/fontes/inter-latin-400-normal.woff2) format('woff2')}body{margin:0;background:#F2F5EE;color:#0E100D;font:400 17px/1.55 Inter,system-ui,sans-serif}main{max-width:680px;margin:0 auto;padding:40px 22px 60px}img{height:48px;display:block;margin-bottom:36px}h1{font:800 36px/1.1 Archivo,system-ui,sans-serif;letter-spacing:-.02em;margin:0 0 18px}p{max-width:65ch}footer{margin-top:40px;font-size:13px;color:#4A5245}</style></head><body><main><img src="/marca/logo-claro.svg" alt="Direct Lucrativo"><h1>Política de privacidade</h1><p>O Direct Lucrativo responde, de forma automática, comentários e mensagens enviados às contas do Instagram que usam a ferramenta. Guardamos apenas o nome de usuário, as mensagens trocadas com a conta e os dados que a pessoa decidir enviar (como e-mail ou WhatsApp), usados só para responder e entregar o que foi pedido. Nada é vendido ou repassado. Para pedir a exclusão dos seus dados, envie "APAGAR MEUS DADOS" no direct da conta com que você conversou.</p><footer>Direct Lucrativo · um produto NDL · Negócio Digital Lucrativo</footer></main></body></html>`);
  }

  if (!p.startsWith('/api/')) { res.writeHead(404); return res.end('não encontrado'); }

  if ((p === '/api/login' || p === '/api/cadastro') && req.method === 'POST') {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const agora = Date.now();
    const tent = (tentativasLogin.get(ip) || []).filter((t) => agora - t < 15 * 60 * 1000);
    if (tent.length >= 10) return json(res, 429, { erro: 'Muitas tentativas. Espere 15 minutos e tente de novo.' });
    let dados = {};
    try { dados = JSON.parse((await lerCorpo(req)).toString() || '{}'); } catch { return json(res, 400, { erro: 'Pedido inválido' }); }
    const errou = (msg) => { tent.push(agora); tentativasLogin.set(ip, tent); return json(res, 401, { erro: msg }); };
    const email = String(dados.email || '').trim().toLowerCase();
    const senha = String(dados.senha || '');

    if (p === '/api/cadastro') {
      const nome = String(dados.nome || '').trim().slice(0, 80);
      if (!nome) return json(res, 400, { erro: 'Digite o seu nome' });
      if (!EMAIL_VALIDO.test(email)) return json(res, 400, { erro: 'Digite um e-mail válido' });
      if (senha.length < 8) return json(res, 400, { erro: 'A senha precisa ter pelo menos 8 caracteres' });
      if (usuarioPorEmail(email)) return json(res, 400, { erro: 'Já existe uma conta com esse e-mail. Use "Entrar".' });
      const uid = 'u_' + crypto.randomBytes(6).toString('hex');
      const pendente = usuarios.planosPendentes?.[email];
      usuarios.usuarios[uid] = { id: uid, nome, email, senha: resumoSenha(senha), plano: pendente || 'gratis', admin: false, criadoEm: agora, testeAte: agora + DIAS_DE_USO * 864e5 };
      if (pendente) delete usuarios.planosPendentes[email];
      espacos.set(uid, normalizarEspaco({}));
      salvarConta(uid);
      salvarUsuarios();
      tentativasLogin.delete(ip);
      comConta(uid, () => registrar('conta', '', 'Conta criada'));
      return json(res, 200, { ok: true, usuario: usuarioPublico(usuarios.usuarios[uid]) }, { 'Set-Cookie': abrirSessao(req, uid) });
    }

    // Entrar: e-mail e senha da conta, ou a senha antiga do painel (administrador, enquanto ele não criar uma senha própria)
    const admin = usuarios.usuarios[ADMIN];
    let uid = '';
    const u = email ? usuarioPorEmail(email) : null;
    if (u && u.senha && senhaConfere(senha, u.senha)) uid = u.id;
    else if (CFG.senhaPainel && !admin.senha && iguais(senha, CFG.senhaPainel) && (!email || !admin.email || email === admin.email)) uid = ADMIN;
    // Acesso de emergência: ADMIN_EMAIL + PAINEL_SENHA (as duas na Railway) sempre entram como administrador
    else if (CFG.senhaPainel && CFG.adminEmail && email === CFG.adminEmail && iguais(senha, CFG.senhaPainel)) uid = ADMIN;
    if (!uid) return errou('E-mail ou senha incorretos');
    tentativasLogin.delete(ip);
    return json(res, 200, { ok: true, usuario: usuarioPublico(usuarios.usuarios[uid]) }, { 'Set-Cookie': abrirSessao(req, uid) });
  }
  const uidLogado = logado(req);
  if (!uidLogado) return json(res, 401, { erro: 'Faça login' });
  return comConta(contaDaSessao(req, uidLogado), () => rotasDaConta(req, res, p, url, uidLogado));
}

// Tudo daqui para baixo roda dentro do espaço de dados do cliente logado
async function rotasDaConta(req, res, p, url, uidLogado) {

  const corpo = ['POST', 'PUT'].includes(req.method) ? JSON.parse((await lerCorpo(req)).toString() || '{}') : {};

  if (p === '/api/logout') { fecharSessao(req); return json(res, 200, { ok: true }, { 'Set-Cookie': 'sessao=; Path=/; Max-Age=0' }); }

  // --- Depoimentos: o cliente conta a experiência; só aparece no site depois que o administrador aprova ---
  if (p === '/api/depoimento' && req.method === 'POST') {
    const u = usuarios.usuarios[uidLogado];
    const texto = String(corpo.texto || '').trim().slice(0, 500);
    if (texto.length < 20) return json(res, 400, { erro: 'Conte um pouco mais (pelo menos uma frase)' });
    if (!corpo.autoriza) return json(res, 400, { erro: 'Marque a autorização para podermos mostrar no site' });
    usuarios.depoimentos ||= [];
    usuarios.depoimentos = usuarios.depoimentos.filter((d) => d.uid !== u.id);
    usuarios.depoimentos.unshift({ id: novoId(), uid: u.id, nome: String(corpo.nome || u.nome || '').trim().slice(0, 60), perfil: String(corpo.perfil || '').trim().replace(/^@?/, '@').slice(0, 40), tipo: String(corpo.tipo || '').trim().slice(0, 40), texto, resultado: String(corpo.resultado || '').trim().slice(0, 80), autoriza: !!corpo.autoriza, aprovado: false, em: Date.now() });
    salvarUsuarios();
    return json(res, 200, { ok: true });
  }
  if (p === '/api/admin/depoimentos' && usuarios.usuarios[uidLogado]?.admin) {
    usuarios.depoimentos ||= [];
    if (req.method === 'POST') {
      const d = usuarios.depoimentos.find((x) => x.id === corpo.id);
      if (!d) return json(res, 404, { erro: 'Depoimento não encontrado' });
      if (corpo.apagar) usuarios.depoimentos = usuarios.depoimentos.filter((x) => x !== d);
      else {
        for (const k of ['nome', 'perfil', 'tipo', 'texto', 'resultado']) if (typeof corpo[k] === 'string') d[k] = corpo[k].trim().slice(0, k === 'texto' ? 500 : 80);
        if (typeof corpo.aprovado === 'boolean') {
          if (corpo.aprovado && /MODELO/i.test(d.texto + d.nome)) return json(res, 400, { erro: 'Troque o texto MODELO pelo relato real antes de aprovar' });
          d.aprovado = corpo.aprovado;
        }
      }
      salvarUsuarios();
    }
    return json(res, 200, usuarios.depoimentos);
  }

  // --- Minhas contas ---
  if (p === '/api/contas' || p.startsWith('/api/contas/')) {
    const u = usuarios.usuarios[uidLogado];
    const minhas = contasDoUsuario(u);
    u.prefContas ||= {};
    const resumo = (id) => {
      const e = espaco(id), pref = u.prefContas[id] || {};
      return { id, nome: nomeDaConta(id), instagram: e.conta.username || '', whatsapp: e.canais.whatsapp.numero || '', contatos: Object.keys(e.contatos).length, automacoes: e.automacoes.length, plano: comConta(id, planoAtual), principal: id === u.id, fixada: !!pref.fixada, oculta: !!pref.oculta, ativa: id === uidAtual(), criadaEm: usuarios.espacos[id]?.criadoEm || u.criadoEm || 0 };
    };
    if (p === '/api/contas' && req.method === 'GET') return json(res, 200, minhas.map(resumo).sort((a, b) => b.fixada - a.fixada || a.criadaEm - b.criadaEm));
    if (p === '/api/contas' && req.method === 'POST') {
      const nome = String(corpo.nome || '').trim().slice(0, 60);
      if (!nome) return json(res, 400, { erro: 'Dê um nome para a conta' });
      if (minhas.length >= 50) return json(res, 400, { erro: 'Limite de 50 contas' });
      const id = 'c_' + crypto.randomBytes(6).toString('hex');
      usuarios.espacos[id] = { id, nome, dono: u.id, criadoEm: Date.now() };
      u.contas = [...(u.contas || []), id];
      espacos.set(id, normalizarEspaco({}));
      salvarConta(id);
      const sessao = sessaoDoPedido(req);
      if (sessao) sessao.conta = id; // já entra na conta nova
      salvarUsuarios();
      comConta(id, () => registrar('conta', '', 'Conta criada'));
      return json(res, 200, comConta(id, () => resumo(id)));
    }
    const m = p.match(/^\/api\/contas\/([a-z0-9_]+)(\/entrar)?$/);
    if (!m || !minhas.includes(m[1])) return json(res, 404, { erro: 'Conta não encontrada' });
    const id = m[1];
    if (m[2] && req.method === 'POST') {
      const sessao = sessaoDoPedido(req);
      if (!sessao) return json(res, 400, { erro: 'Entre de novo com e-mail e senha para trocar de conta' });
      sessao.conta = id;
      salvarUsuarios();
      return json(res, 200, comConta(id, () => resumo(id)));
    }
    if (!m[2] && req.method === 'POST') {
      if (typeof corpo.nome === 'string' && corpo.nome.trim()) {
        if (usuarios.espacos[id]) usuarios.espacos[id].nome = corpo.nome.trim().slice(0, 60);
        else u.nomeConta = corpo.nome.trim().slice(0, 60);
      }
      const pref = (u.prefContas[id] ||= {});
      if (typeof corpo.fixada === 'boolean') pref.fixada = corpo.fixada;
      if (typeof corpo.oculta === 'boolean') pref.oculta = corpo.oculta;
      salvarUsuarios();
      return json(res, 200, comConta(id, () => resumo(id)));
    }
  }

  // Zerar: números, histórico, contatos ou tudo (sempre guarda uma cópia antes)
  if (p === '/api/zerar' && req.method === 'POST') {
    const oQue = corpo.o;
    if (!['numeros', 'historico', 'contatos', 'tudo', 'conexoes', 'vendas'].includes(oQue)) return json(res, 400, { erro: 'O que zerar?' });
    if (oQue === 'tudo' && String(corpo.confirmar || '').trim().toUpperCase() !== 'ZERAR') return json(res, 400, { erro: 'Digite ZERAR para confirmar' });
    try {
      const pasta = path.join(CFG.pastaDados, 'backups', 'zerar');
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(path.join(pasta, `${new Date().toISOString().replace(/[:.]/g, '-')}-${uidLogado}-${oQue}.json`), JSON.stringify(db));
      const guardadas = fs.readdirSync(pasta).sort();
      for (const f of guardadas.slice(0, Math.max(0, guardadas.length - 50))) fs.rmSync(path.join(pasta, f), { force: true });
    } catch (e) { return json(res, 500, { erro: 'Não consegui guardar a cópia de segurança, nada foi apagado: ' + e.message }); }
    const zerarNumeros = (a) => { a.disparos = 0; a.cliques = 0; a.cliquesUnicos = 0; };
    if (oQue === 'numeros') {
      const alvo = corpo.automacaoId ? db.automacoes.filter((a) => a.id === corpo.automacaoId) : db.automacoes;
      if (corpo.automacaoId && !alvo.length) return json(res, 404, { erro: 'Automação não encontrada' });
      alvo.forEach(zerarNumeros);
      for (const L of Object.values(db.links)) if (!corpo.automacaoId || L.a === corpo.automacaoId) L.cliques = 0; // os links continuam funcionando
      if (!corpo.automacaoId) db.estatPosts = {};
      registrar('zerado', '', corpo.automacaoId ? `Números da automação "${alvo[0].nome}" zerados` : 'Números de todas as automações zerados');
    }
    if (oQue === 'conexoes') { desconectarInstagram(); desconectarWhatsAppConta(); desconectarCakto(); registrar('zerado', '', 'Todas as conexões desconectadas'); }
    if (oQue === 'vendas') { // apaga as vendas registradas (ex.: os testes da Cakto); a conexão com a Cakto continua
      db.vendas = []; db.agendados = (db.agendados || []).filter((a) => a.tipo !== 'carrinho');
      for (const e of Object.values(db.estatPosts || {})) { e.vendas = 0; e.valor = 0; }
      for (const c of Object.values(db.contatos)) { if (c.cliente) { c.cliente = false; c.tags = (c.tags || []).filter((t) => t !== (db.cakto.tagCliente || 'cliente')); } }
      registrar('zerado', '', 'Vendas apagadas');
    }
    if (oQue === 'historico') db.historico = [];
    if (oQue === 'contatos') { db.contatos = {}; db.lembretes = []; db.aposClique = []; registrar('zerado', '', 'Contatos apagados'); }
    if (oQue === 'tudo') {
      // Começar do zero: apaga automações, contatos, histórico, números e lembretes.
      // Fica: login, conexão do Instagram e do WhatsApp e os demais ajustes.
      db.automacoes = []; db.contatos = {}; db.historico = []; db.lembretes = []; db.aposClique = []; db.links = {}; db.estatPosts = {};
      registrar('zerado', '', 'Tudo zerado: começando do zero');
    }
    salvar();
    return json(res, 200, { ok: true });
  }

  // Administrador: clientes e planos (enquanto a Cakto não libera sozinha)
  if (p.startsWith('/api/admin/')) {
    if (!usuarios.usuarios[uidLogado]?.admin) return json(res, 403, { erro: 'Só para o administrador' });
    if (p === '/api/admin/clientes') {
      const lista = Object.values(usuarios.usuarios).filter((u) => !u.admin).map((u) => {
        const e = espaco(u.id);
        return { ...usuarioPublico(u), criadoEm: u.criadoEm, testeAte: u.testeAte || 0, instagram: e.conta.username || '', whatsapp: e.canais.whatsapp.numero || '', automacoes: e.automacoes.length, contatos: Object.keys(e.contatos).length };
      }).sort((a, b) => b.criadoEm - a.criadoEm);
      return json(res, 200, lista);
    }
    // Passa a conexão (Instagram/WhatsApp) e os dados do administrador para uma conta vazia, sem reconectar nada
    if (p === '/api/admin/transferir' && req.method === 'POST') {
      const destino = usuarios.usuarios[corpo.uid];
      if (!destino || destino.admin) return json(res, 400, { erro: 'Conta de destino não encontrada' });
      const de = espaco(uidLogado), para = espaco(destino.id);
      if (para.conta.id || para.canais.whatsapp.phoneNumberId || para.automacoes.length || Object.keys(para.contatos).length) return json(res, 400, { erro: 'A conta de destino já tem dados. Só dá para transferir para uma conta vazia.' });
      if (!de.conta.id && !de.canais.whatsapp.phoneNumberId && !de.automacoes.length) return json(res, 400, { erro: 'Não há conexão nem dados para transferir.' });
      // Cópia de segurança antes de mexer
      const pasta = path.join(CFG.pastaDados, 'backups', 'transferencias');
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(path.join(pasta, `${Date.now()}-${uidLogado}-para-${destino.id}.json`), JSON.stringify({ de: espaco(uidLogado), para: espaco(destino.id) }));
      espacos.set(destino.id, normalizarEspaco(JSON.parse(JSON.stringify(de))));
      espacos.set(uidLogado, normalizarEspaco({}));
      for (const tipo of ['ig', 'wa']) for (const [k, v] of Object.entries(usuarios.indice[tipo])) if (v === uidLogado) usuarios.indice[tipo][k] = destino.id;
      salvarConta(destino.id); salvarConta(uidLogado); salvarUsuarios();
      comConta(destino.id, () => registrar('conta', '', 'Conexões e dados recebidos da conta do administrador'));
      return json(res, 200, { ok: true, instagram: espaco(destino.id).conta.username || '' });
    }
    // Instalar um pacote pronto (automações desligadas, variáveis, boas-vindas) na conta principal de um usuário
    if (p === '/api/admin/instalar' && req.method === 'POST') {
      const alvo = usuarios.usuarios[corpo.uid];
      if (!alvo) return json(res, 400, { erro: 'Usuário não encontrado' });
      const criadas = [], puladas = [];
      comConta(alvo.id, () => {
        if (corpo.variaveis) db.variaveis = { ...(db.variaveis || {}), ...corpo.variaveis };
        if (corpo.boasVindas) db.boasVindas = { ativa: false, ...corpo.boasVindas };
        for (const bruta of (corpo.automacoes || []).slice().reverse()) {
          if (db.automacoes.some((x) => x.nome === bruta.nome)) { puladas.push(bruta.nome); continue; }
          const a = limparAutomacao({ ...bruta, id: undefined, ativa: false });
          if (a.blocos.length) a.mensagem = a.blocos[0].texto;
          db.automacoes.unshift(a); criadas.unshift(a.nome);
        }
        registrar('pacote', '', `Pacote instalado: ${criadas.length} automações (desligadas)`);
        salvar();
      });
      return json(res, 200, { criadas, puladas });
    }
    // Ver e editar as automações de um cliente (suporte), sem mudar mais nada da conta
    if (p === '/api/admin/automacoes' && req.method === 'GET') {
      const alvo = usuarios.usuarios[url.searchParams.get('uid')];
      if (!alvo) return json(res, 400, { erro: 'Usuário não encontrado' });
      return json(res, 200, comConta(alvo.id, () => ({ automacoes: db.automacoes, variaveis: db.variaveis || {} })));
    }
    if (p === '/api/admin/automacao' && req.method === 'POST') {
      const alvo = usuarios.usuarios[corpo.uid];
      if (!alvo) return json(res, 400, { erro: 'Usuário não encontrado' });
      return comConta(alvo.id, () => {
        const i = db.automacoes.findIndex((x) => x.id === corpo.automacao?.id);
        if (i < 0) return json(res, 404, { erro: 'Automação não encontrada (o suporte só edita automações que já existem)' });
        const antiga = db.automacoes[i];
        const a = limparAutomacao({ ...corpo.automacao, ativa: typeof corpo.ligar === 'boolean' ? corpo.ligar : antiga.ativa }); // suporte só liga/desliga quando pedido
        if (a.blocos.length) { a.mensagem = a.blocos[0].texto; a.coletar = ''; a.botaoLink = ''; a.botaoTexto = ''; }
        db.automacoes[i] = { ...a, disparos: antiga.disparos, cliques: antiga.cliques || 0, cliquesUnicos: antiga.cliquesUnicos || 0, criadaEm: antiga.criadaEm };
        registrar('ajuste', '', `Automação "${a.nome}" ajustada pelo suporte`);
        salvar();
        return json(res, 200, db.automacoes[i]);
      });
    }
    // Passar iscas para o cadastro de iscas do cliente, ligando cada uma à automação que já existe (pelo nome)
    if (p === '/api/admin/iscas' && req.method === 'POST') {
      const alvo = usuarios.usuarios[corpo.uid];
      if (!alvo) return json(res, 400, { erro: 'Usuário não encontrado' });
      return comConta(alvo.id, () => {
        db.iscas ||= [];
        if (corpo.modelo) { db.modeloIsca = { ...(db.modeloIsca || {}), ...corpo.modelo }; for (const i of db.iscas) sincronizarIsca(i); }
        const feitas = [];
        for (const x of corpo.iscas || []) {
          const slug = slugIsca(x.slug || x.nome);
          if (!slug || db.iscas.some((i) => i.slug === slug)) continue;
          const auto = db.automacoes.find((a) => a.nome === x.automacao);
          const i = { slug, nome: String(x.nome).slice(0, 20), palavras: x.palavras, desc: x.desc || '', link: x.link, pergunta: x.pergunta || '', ativa: auto ? auto.ativa : x.ativa !== false, automacaoId: auto?.id, criadaEm: Date.now() };
          db.iscas.push(i); sincronizarIsca(i); feitas.push(i.nome);
        }
        salvar();
        return json(res, 200, { feitas });
      });
    }
    // Testar uma palavra-chave na conta do cliente, ligadas ou desligadas
    if (p === '/api/admin/simular' && req.method === 'POST') {
      const alvo = usuarios.usuarios[corpo.uid];
      if (!alvo) return json(res, 400, { erro: 'Usuário não encontrado' });
      const tipo = corpo.gatilho || 'comentario';
      return json(res, 200, comConta(alvo.id, () => ({ dispararia: db.automacoes.filter((a) => a.gatilho === tipo && bateGatilho(a, corpo.texto)).map((a) => ({ nome: a.nome, ligada: ligada(a) })) })));
    }
    if (p === '/api/admin/plano' && req.method === 'POST') {
      const u = usuarios.usuarios[corpo.uid];
      if (!u || u.admin) return json(res, 400, { erro: 'Cliente não encontrado' });
      if (ORDEM_PLANOS[corpo.plano] === undefined) return json(res, 400, { erro: 'Plano inválido' });
      u.plano = corpo.plano;
      u.planoAtualizadoEm = Date.now();
      salvarUsuarios();
      registrar('plano', '', `${u.nome} (${u.email}) agora está no plano ${NOME_PLANO[u.plano]}`);
      return json(res, 200, usuarioPublico(u));
    }
    return json(res, 404, { erro: 'rota não encontrada' });
  }

  // Minha conta: nome, e-mail e senha
  if (p === '/api/eu') return json(res, 200, usuarioPublico(usuarios.usuarios[uidLogado]));
  // Foto de perfil (o painel já manda reduzida, quadrada)
  if (p === '/api/perfil/foto') {
    const u = usuarios.usuarios[uidLogado];
    if (req.method === 'POST') {
      const foto = String(corpo.foto || '');
      if (foto && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) || foto.length > 400000)) return json(res, 400, { erro: 'Imagem inválida ou grande demais' });
      if (foto) { u.foto = foto; u.fotoEm = Date.now(); } else { delete u.foto; delete u.fotoEm; }
      salvarUsuarios();
      return json(res, 200, usuarioPublico(u));
    }
    if (!u.foto) { res.writeHead(404); return res.end(); }
    const [, tipo, dados] = u.foto.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'private, max-age=31536000' });
    return res.end(Buffer.from(dados, 'base64'));
  }
  if (p === '/api/minha-conta' && req.method === 'POST') {
    const u = usuarios.usuarios[uidLogado];
    if (u.senha && !senhaConfere(corpo.senhaAtual || '', u.senha)) return json(res, 400, { erro: 'A senha atual não confere' });
    const email = String(corpo.email ?? u.email).trim().toLowerCase();
    if (email && !EMAIL_VALIDO.test(email)) return json(res, 400, { erro: 'Digite um e-mail válido' });
    if (email && usuarioPorEmail(email) && usuarioPorEmail(email).id !== u.id) return json(res, 400, { erro: 'Esse e-mail já é de outra conta' });
    if (corpo.novaSenha && String(corpo.novaSenha).length < 8) return json(res, 400, { erro: 'A nova senha precisa ter pelo menos 8 caracteres' });
    if (!u.senha && !corpo.novaSenha) return json(res, 400, { erro: 'Crie uma senha para a sua conta' });
    if (!email) return json(res, 400, { erro: 'Digite o seu e-mail' });
    u.nome = String(corpo.nome ?? u.nome).trim().slice(0, 80) || u.nome;
    u.email = email;
    if (corpo.novaSenha) u.senha = resumoSenha(String(corpo.novaSenha));
    salvarUsuarios();
    return json(res, 200, usuarioPublico(u));
  }

  if (p === '/api/estado') {
    const contatos = Object.values(db.contatos);
    const agora = Date.now();
    return json(res, 200, {
      conta: {
        username: db.conta.username, conectada: !!db.conta.userId, temToken: !!token(), tokenAtualizadoEm: db.conta.tokenAtualizadoEm, assinaturaAtiva: !!CFG.appSecret,
        tipoToken: !token() ? '' : tokenDoInstagram() ? 'instagram' : 'unificado', expiraEm: db.conta.expiraEm, permissoes: db.conta.permissoes || [], tokenValido: db.conta.tokenValido,
        loginDisponivel: loginDisponivel(), urlRetorno: urlRetorno(req),
      },
      boasVindas: db.boasVindas,
      falarComPessoa: db.falarComPessoa,
      variaveis: db.variaveis || {},
      estatPosts: db.estatPosts,
      cakto: { ...db.cakto, segredo: undefined, temSegredo: !!db.cakto.segredo, url: (CFG.urlPublica || '') + '/cakto/' + uidAtual(), vendas: db.vendas.slice(0, 15).map((v) => ({ ...v, contatoNome: db.contatos[v.contato]?.username || '' })) },
      respostasProntas: db.respostasProntas,
      precisaDeVoce: Object.values(db.contatos).filter((c) => c.precisaDeVoce).length,
      automacoes: db.automacoes,
      pastas: listaDePastas(),
      numeros: {
        contatos7: contatos.filter((c) => agora - (c.primeiroContato || 0) < 7 * 864e5).length,
        vendas7: db.vendas.filter((v) => v.evento === 'purchase_approved' && agora - (v.em || 0) < 7 * 864e5).length,
        vendasValor7: db.vendas.filter((v) => v.evento === 'purchase_approved' && agora - (v.em || 0) < 7 * 864e5).reduce((t, v) => t + (Number(v.valor) || 0), 0),
        contatos: contatos.length,
        emails: contatos.filter((c) => c.email).length,
        whatsapps: contatos.filter((c) => c.whatsapp).length,
        janelaAberta: contatos.filter((c) => agora - c.ultimaMensagem < JANELA_24H).length,
        disparosTotais: db.automacoes.reduce((s, a) => s + (a.disparos || 0), 0),
        cliquesTotais: Object.values(db.links).reduce((s, l) => s + (l.cliques ? 1 : 0), 0),
      },
      usuario: usuarioPublico(usuarios.usuarios[uidLogado]),
      contaAtiva: { id: uidAtual(), nome: nomeDaConta(uidAtual()), principal: uidAtual() === uidLogado },
      totalContas: contasDoUsuario(usuarios.usuarios[uidLogado]).length,
      plano: planoAtual(),
      acesso: acessoDa(uidAtual()),
      limite: { automacoes: Number.isFinite(limiteAutomacoes()) ? limiteAutomacoes() : 0, ligadas: db.automacoes.filter((a) => a.ativa).length },
      recursos: recursosLiberados(),
      perfilDirect: db.perfilDirect,
      whatsapp: { conectado: !!wa().phoneNumberId, numero: wa().numero, nome: wa().nomeVerificado, phoneNumberId: wa().phoneNumberId, wabaId: wa().wabaId, temTokenProprio: !!wa().token },
      integracao: db.integracao,
      medeCliques: !!CFG.urlPublica,
      tags: [...new Set(contatos.flatMap((c) => c.tags))].sort(),
      historico: db.historico.slice(0, 80),
    });
  }

  if (p === '/api/instagram/desconectar' && req.method === 'POST') { desconectarInstagram(); salvar(); return json(res, 200, { ok: true }); }
  if (p === '/api/conectar' && req.method === 'POST') {
    try { const eu = await conectarConta(); return json(res, 200, { ok: true, username: eu.username }); }
    catch (e) { return json(res, 400, { erro: e.message }); }
  }

  if (p === '/api/token' && req.method === 'POST') {
    if (!corpo.token) return json(res, 400, { erro: 'Cole o token' });
    db.conta.token = corpo.token.trim(); db.conta.tokenAtualizadoEm = Date.now(); db.conta.expiraEm = null; db.conta.permissoes = []; db.conta.tokenValido = null; salvar();
    try { const eu = await conectarConta(); return json(res, 200, { ok: true, username: eu.username }); }
    catch (e) { return json(res, 400, { erro: e.message }); }
  }

  if (p === '/api/posts') {
    try {
      const r = await graph('GET', `/${idConta()}/media`, null, { fields: 'id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp', limit: '30' });
      return json(res, 200, r.data || []);
    } catch (e) { return json(res, 400, { erro: e.message }); }
  }

  if (p === '/api/automacoes' && req.method === 'POST') {
    const a = limparAutomacao(corpo);
    if (a.blocos.length) { a.mensagem = a.blocos[0].texto; a.coletar = ''; a.botaoLink = ''; a.botaoTexto = ''; }
    const bloqueio = bloqueioDaAutomacao(a);
    if (bloqueio) return json(res, 403, { erro: bloqueio, plano: true });
    const lim = limiteAutomacoes();
    if (a.ativa && db.automacoes.filter((x) => x.ativa && x.id !== a.id).length >= lim) return json(res, 403, { erro: `Seu plano permite ${lim} automações ligadas ao mesmo tempo. Desligue uma ou mude de plano em /vendas#planos.`, plano: true });
    const i = db.automacoes.findIndex((x) => x.id === a.id);
    const antiga = i >= 0 ? db.automacoes[i] : null;
    if (a.postId === POST_PROXIMO) a.proximoDesde = antiga?.postId === POST_PROXIMO && antiga.proximoDesde ? antiga.proximoDesde : Date.now();
    if (antiga) db.automacoes[i] = { ...a, disparos: antiga.disparos, cliques: antiga.cliques || 0, cliquesUnicos: antiga.cliquesUnicos || 0, criadaEm: antiga.criadaEm };
    else db.automacoes.unshift(a);
    if (a.pasta && !(db.pastas ||= []).includes(a.pasta)) db.pastas.push(a.pasta);
    salvar();
    return json(res, 200, a);
  }
  // Pastas: criar, renomear (leva as automações junto) e excluir (só vazia)
  if (p === '/api/pastas' && req.method === 'POST') {
    const nome = nomeDePasta(corpo.nome), novo = nomeDePasta(corpo.novo);
    db.pastas ||= [];
    if (corpo.acao === 'criar') {
      if (!nome) return json(res, 400, { erro: 'Dê um nome para a pasta' });
      if (listaDePastas().some((x) => x.toLowerCase() === nome.toLowerCase())) return json(res, 400, { erro: 'Já existe uma pasta com esse nome' });
      db.pastas.push(nome);
    } else if (corpo.acao === 'renomear') {
      if (!nome || !novo) return json(res, 400, { erro: 'Dê o novo nome da pasta' });
      if (novo.toLowerCase() !== nome.toLowerCase() && listaDePastas().some((x) => x.toLowerCase() === novo.toLowerCase())) return json(res, 400, { erro: 'Já existe uma pasta com esse nome' });
      db.pastas = db.pastas.map((x) => (x === nome ? novo : x)); if (!db.pastas.includes(novo)) db.pastas.push(novo);
      for (const a of db.automacoes) if (a.pasta === nome) a.pasta = novo;
    } else if (corpo.acao === 'excluir') {
      if (db.automacoes.some((a) => a.pasta === nome)) return json(res, 400, { erro: 'A pasta ainda tem automações. Exclua ou mova as automações antes.' });
      db.pastas = db.pastas.filter((x) => x !== nome);
    } else return json(res, 400, { erro: 'Ação inválida' });
    salvar();
    return json(res, 200, { pastas: listaDePastas() });
  }
  if (p.startsWith('/api/automacoes/') && req.method === 'DELETE') {
    db.automacoes = db.automacoes.filter((a) => a.id !== p.split('/').pop());
    salvar();
    return json(res, 200, { ok: true });
  }

  // Quebra-gelos (até 4 perguntas) e menu fixo do direct: cada item dispara uma automação ou abre um link
  if (p === '/api/perfil-direct' && req.method === 'POST') {
    if (!pode('perfilDirect')) return json(res, 403, { erro: avisoPlano('perfilDirect'), plano: true });
    const quebraGelos = (Array.isArray(corpo.quebraGelos) ? corpo.quebraGelos : [])
      .map((q) => ({ pergunta: String(q.pergunta || '').trim().slice(0, 80), automacaoId: String(q.automacaoId || '') }))
      .filter((q) => q.pergunta && db.automacoes.some((a) => a.id === q.automacaoId)).slice(0, 4);
    const menu = (Array.isArray(corpo.menu) ? corpo.menu : [])
      .map((m) => ({ titulo: String(m.titulo || '').trim().slice(0, 30), tipo: m.tipo === 'link' ? 'link' : 'automacao', url: /^https?:\/\//.test(m.url || '') ? m.url : '', automacaoId: String(m.automacaoId || '') }))
      .filter((m) => m.titulo && (m.tipo === 'link' ? m.url : db.automacoes.some((a) => a.id === m.automacaoId))).slice(0, 5);
    try {
      const alvo = `/${idConta()}/messenger_profile`;
      const apagar = [];
      if (quebraGelos.length) await graph('POST', alvo, { platform: 'instagram', ice_breakers: [{ locale: 'default', call_to_actions: quebraGelos.map((q) => ({ question: q.pergunta, payload: PAYLOAD_AUTOMACAO + q.automacaoId })) }] });
      else apagar.push('ice_breakers');
      if (menu.length) await graph('POST', alvo, { platform: 'instagram', persistent_menu: [{ locale: 'default', composer_input_disabled: false, call_to_actions: menu.map((m) => (m.tipo === 'link' ? { type: 'web_url', title: m.titulo, url: m.url } : { type: 'postback', title: m.titulo, payload: PAYLOAD_AUTOMACAO + m.automacaoId })) }] });
      else apagar.push('persistent_menu');
      if (apagar.length) await graph('DELETE', alvo, { platform: 'instagram', fields: apagar });
    } catch (e) { return json(res, 400, { erro: 'A Meta recusou: ' + e.message }); }
    db.perfilDirect = { quebraGelos, menu };
    salvar();
    registrar('ajuste', '', `Direct atualizado: ${quebraGelos.length} pergunta(s) de quebra-gelo e ${menu.length} item(ns) no menu`);
    return json(res, 200, db.perfilDirect);
  }

  // WhatsApp: conectar o número (ID do número + token da Cloud API) e mandar um teste
  if (p === '/api/whatsapp' && req.method === 'POST') {
    if (!corpo.desconectar && !pode('whatsapp')) return json(res, 403, { erro: avisoPlano('whatsapp'), plano: true });
    if (corpo.desconectar) { desconectarWhatsAppConta(); salvar(); return json(res, 200, { ok: true }); }
    const phoneNumberId = String(corpo.phoneNumberId || '').replace(/\D/g, '');
    const tokenNovo = String(corpo.token || '').trim() || wa().token;
    if (!phoneNumberId) return json(res, 400, { erro: 'Cole o "Identificação do número de telefone" (Phone number ID)' });
    try {
      const n = await graph('GET', `${GRAPH_FB}/${phoneNumberId}`, null, { fields: 'display_phone_number,verified_name', access_token: tokenNovo || token() });
      const dono = usuarios.indice.wa[phoneNumberId];
      if (dono && dono !== uidAtual()) return json(res, 400, { erro: 'Esse número de WhatsApp já está conectado em outra conta do Direct Lucrativo.' });
      db.canais.whatsapp = { phoneNumberId, wabaId: String(corpo.wabaId || wa().wabaId || '').replace(/\D/g, ''), token: tokenNovo, numero: n.display_phone_number || '', nomeVerificado: n.verified_name || '', conectadoEm: Date.now() };
      registrarDono('wa', phoneNumberId);
      salvar();
      registrar('conexão', n.display_phone_number || '', 'WhatsApp conectado' + (n.verified_name ? ` (${n.verified_name})` : ''));
      return json(res, 200, { ok: true, numero: n.display_phone_number, nome: n.verified_name });
    } catch (e) { return json(res, 400, { erro: 'A Meta não aceitou: ' + e.message }); }
  }
  if (p === '/api/whatsapp/teste' && req.method === 'POST') {
    if (!pode('whatsapp')) return json(res, 403, { erro: avisoPlano('whatsapp'), plano: true });
    const para = String(corpo.para || '').replace(/\D/g, '');
    if (para.length < 10) return json(res, 400, { erro: 'Digite o número com DDI e DDD, ex.: 5511912345678' });
    try {
      // Fora da janela de 24h o WhatsApp só aceita "modelos". O hello_world já vem aprovado em toda conta.
      await enviarWhatsApp(para, { type: 'template', template: { name: 'hello_world', language: { code: 'en_US' } } });
      return json(res, 200, { ok: true });
    } catch (e) { return json(res, 400, { erro: e.message }); }
  }

  // Integração com outros sistemas (webhook de saída)
  if (p === '/api/integracao' && req.method === 'POST') {
    if (!pode('integracoes')) return json(res, 403, { erro: avisoPlano('integracoes'), plano: true });
    const url = String(corpo.url || '').trim();
    if (url && !/^https:\/\//.test(url)) return json(res, 400, { erro: 'O endereço precisa começar com https://' });
    db.integracao = { url, segredo: db.integracao?.segredo || crypto.randomBytes(16).toString('hex') };
    if (corpo.novoSegredo) db.integracao.segredo = crypto.randomBytes(16).toString('hex');
    salvar();
    return json(res, 200, db.integracao);
  }
  if (p === '/api/integracao/teste' && req.method === 'POST') {
    if (!pode('integracoes')) return json(res, 403, { erro: avisoPlano('integracoes'), plano: true });
    if (!db.integracao?.url) return json(res, 400, { erro: 'Cadastre o endereço primeiro' });
    const exemplo = { id: 'teste', username: 'contato.exemplo', nome: 'Contato', email: 'exemplo@email.com', whatsapp: '', tags: ['teste'], origem: 'bio' };
    const ok = await emitirEvento('teste', exemplo, { mensagem: 'Teste do Direct Lucrativo' });
    return ok ? json(res, 200, { ok: true }) : json(res, 400, { erro: 'O endereço não respondeu com sucesso. Veja o Histórico.' });
  }

  if (p === '/api/boas-vindas' && req.method === 'POST') {
    db.boasVindas = { ativa: !!corpo.ativa, mensagem: String(corpo.mensagem || ''), botaoTexto: String(corpo.botaoTexto || '').trim().slice(0, 20), botaoLink: urlValida(corpo.botaoLink) ? String(corpo.botaoLink).trim() : '' };
    salvar();
    return json(res, 200, db.boasVindas);
  }

  if (p === '/api/simular' && req.method === 'POST') {
    const tipo = corpo.gatilho || 'comentario';
    const auto = db.automacoes.find((a) => ligada(a) && a.gatilho === tipo && bateGatilho(a, corpo.texto));
    return json(res, 200, { automacao: auto ? auto.nome : null });
  }

  // --- Conversas ---
  if (p === '/api/conversas') {
    const lista = Object.values(db.contatos).filter((c) => c.msgs?.length).sort((a, b) => (b.ultimaConversa || 0) - (a.ultimaConversa || 0)).slice(0, 300)
      .map((c) => ({ id: c.id, username: c.username, nome: c.nome, canal: c.canal || canalDoContato(c.id), tags: c.tags, naoLidas: c.naoLidas || 0, precisaDeVoce: !!c.precisaDeVoce, roboPausado: !!c.roboPausado, ultima: [...c.msgs].reverse().find((m) => m.de !== 'evento') || c.msgs.at(-1), quando: c.ultimaConversa || 0, janelaAte: janelaAte(c) }));
    return json(res, 200, lista);
  }
  const conv = p.match(/^\/api\/conversas\/([^/]+)(?:\/(enviar|fluxo))?$/);
  if (conv) {
    const c = db.contatos[decodeURIComponent(conv[1])];
    if (!c) return json(res, 404, { erro: 'Contato não encontrado' });
    const ficha = () => ({ ...c, estado: undefined, msgs: c.msgs || [], janelaAte: janelaAte(c) });
    if (!conv[2] && req.method === 'GET') { if (c.naoLidas) { c.naoLidas = 0; salvar(); } return json(res, 200, ficha()); }
    const dentroDaJanela = () => Date.now() < janelaAte(c);
    if (conv[2] === 'enviar' && req.method === 'POST') {
      const texto = String(corpo.texto || '').trim().slice(0, 1000);
      if (!texto) return json(res, 400, { erro: 'Escreva a mensagem' });
      if (!dentroDaJanela()) return json(res, 400, { erro: 'Passou de 24h da última mensagem dessa pessoa: a Meta não deixa responder agora.' });
      try { await enviar({ id: c.id, voce: true }, { texto }); } catch (e) { return json(res, 400, { erro: e.message }); }
      c.precisaDeVoce = false; salvar();
      registrar('você respondeu', c.username, texto.slice(0, 80));
      return json(res, 200, ficha());
    }
    if (conv[2] === 'fluxo' && req.method === 'POST') {
      const auto = db.automacoes.find((a) => a.id === corpo.automacaoId);
      if (!auto) return json(res, 400, { erro: 'Escolha a automação' });
      if (!dentroDaJanela()) return json(res, 400, { erro: 'Passou de 24h da última mensagem dessa pessoa: a Meta não deixa mandar agora.' });
      c.roboPausado = false; c.precisaDeVoce = false; // o fluxo precisa do robô ligado para continuar
      try { await iniciarAutomacao(auto, c, { id: c.id, manual: true }); } catch (e) { return json(res, 400, { erro: e.message }); }
      registrar('fluxo enviado por você', c.username, '', auto.nome);
      return json(res, 200, ficha());
    }
    if (!conv[2] && req.method === 'POST') {
      if (typeof corpo.roboPausado === 'boolean') { c.roboPausado = corpo.roboPausado; if (!corpo.roboPausado) c.estado = null; anotar(c.id, 'evento', corpo.roboPausado ? 'Você pausou o robô' : 'Você ligou o robô de novo'); }
      if (typeof corpo.precisaDeVoce === 'boolean') c.precisaDeVoce = corpo.precisaDeVoce;
      if (typeof corpo.notas === 'string') c.notas = corpo.notas.slice(0, 3000);
      if (Array.isArray(corpo.tags)) c.tags = [...new Set(corpo.tags.map((x) => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 50);
      if (typeof corpo.email === 'string') c.email = corpo.email.trim().toLowerCase().slice(0, 120);
      if (typeof corpo.whatsapp === 'string') c.whatsapp = corpo.whatsapp.replace(/\D/g, '').slice(0, 15);
      salvar();
      return json(res, 200, ficha());
    }
  }
  if (p === '/api/respostas-prontas' && req.method === 'POST') {
    db.respostasProntas = (Array.isArray(corpo.lista) ? corpo.lista : []).slice(0, 50).map((r) => ({ titulo: String(r.titulo || '').trim().slice(0, 40), texto: String(r.texto || '').trim().slice(0, 1000) })).filter((r) => r.texto);
    salvar();
    return json(res, 200, db.respostasProntas);
  }
  if (p === '/api/iscas' && req.method === 'GET') {
    return json(res, 200, { iscas: (db.iscas || []).map((i) => ({ ...i, pedidos: db.automacoes.find((a) => a.id === i.automacaoId)?.disparos || 0, automacaoExiste: db.automacoes.some((a) => a.id === i.automacaoId) })), modelo: modeloIsca(), padrao: MODELO_ISCA, conta: uidAtual() });
  }
  if (p === '/api/iscas' && req.method === 'POST') {
    const nome = String(corpo.nome || '').trim().slice(0, 20);
    const slug = slugIsca(corpo.slug || nome);
    const palavras = (Array.isArray(corpo.palavras) ? corpo.palavras : String(corpo.palavras || '').split(/[,\n]/)).map((x) => x.trim()).filter(Boolean).slice(0, 10);
    const link = String(corpo.link || '').trim();
    if (!nome || !slug) return json(res, 400, { erro: 'Dê um nome para a isca (ex.: AULA)' });
    if (!palavras.length) return json(res, 400, { erro: 'Coloque pelo menos uma palavra-chave' });
    if (!/^https:\/\//.test(link)) return json(res, 400, { erro: 'O link da isca precisa começar com https://' });
    db.iscas ||= [];
    const outra = db.iscas.find((x) => x.slug === slug && x.slug !== corpo.slugOriginal);
    if (outra) return json(res, 400, { erro: `Já existe uma isca chamada ${outra.nome}` });
    const palavraUsada = db.iscas.filter((x) => x.slug !== (corpo.slugOriginal || slug)).find((x) => x.palavras.some((w) => palavras.some((v) => soLetras(v) === soLetras(w))));
    if (palavraUsada) return json(res, 400, { erro: `A palavra já é usada pela isca ${palavraUsada.nome}` });
    let i = db.iscas.find((x) => x.slug === (corpo.slugOriginal || slug));
    const dados = { slug, nome, palavras, link, desc: String(corpo.desc || '').trim().slice(0, 160), pergunta: String(corpo.pergunta || '').trim().slice(0, 300), ativa: corpo.ativa !== false };
    if (i) Object.assign(i, dados); else { i = { ...dados, criadaEm: Date.now() }; db.iscas.push(i); }
    const lim = limiteAutomacoes();
    if (i.ativa && db.automacoes.filter((x) => x.ativa && x.id !== i.automacaoId).length >= lim) i.ativa = false;
    const a = sincronizarIsca(i);
    registrar('ajuste', '', `Isca ${i.nome} salva${i.ativa ? ' e ligada' : ''}`);
    salvar();
    return json(res, 200, { isca: i, automacao: a.nome, aviso: dados.ativa && !i.ativa ? `Seu plano permite ${lim} automações ligadas: a isca foi salva desligada.` : '' });
  }
  if (p === '/api/iscas/modelo' && req.method === 'POST') {
    const novo = {};
    for (const k of Object.keys(MODELO_ISCA)) if (corpo.modelo && k in corpo.modelo) novo[k] = k === 'horas' ? Math.min(23, Math.max(1, Number(corpo.modelo[k]) || 3)) : k === 'minutosPergunta' ? Math.min(60, Math.max(0, Number(corpo.modelo[k]) || 0)) : String(corpo.modelo[k] ?? '').slice(0, k.startsWith('botao') ? 20 : 640);
    if (novo.pagina && !/^https:\/\//.test(novo.pagina)) return json(res, 400, { erro: 'O endereço da página precisa começar com https://' });
    db.modeloIsca = corpo.padrao ? null : novo;
    for (const i of db.iscas || []) sincronizarIsca(i); // vale para todas as iscas
    registrar('ajuste', '', 'Modelo das mensagens das iscas atualizado');
    salvar();
    return json(res, 200, { modelo: modeloIsca() });
  }
  const iscaApagar = p.match(/^\/api\/iscas\/([a-z0-9]+)$/);
  if (iscaApagar && req.method === 'DELETE') {
    const i = (db.iscas || []).find((x) => x.slug === iscaApagar[1]);
    if (!i) return json(res, 404, { erro: 'Isca não encontrada' });
    db.iscas = db.iscas.filter((x) => x !== i);
    db.automacoes = db.automacoes.filter((a) => a.id !== i.automacaoId);
    registrar('ajuste', '', `Isca ${i.nome} excluída`);
    salvar();
    return json(res, 200, { ok: true });
  }
  if (p === '/api/variaveis' && req.method === 'POST') {
    const v = {};
    for (const [k, val] of Object.entries(corpo.variaveis || {}).slice(0, 40)) {
      const nome = String(k).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 30);
      if (/^[A-Z][A-Z0-9_]{1,29}$/.test(nome)) v[nome] = String(val || '').trim().slice(0, 1000);
    }
    db.variaveis = v; salvar();
    return json(res, 200, v);
  }
  if (p === '/api/cakto' && req.method === 'POST') {
    const ca = db.cakto;
    if (corpo.desconectar) { desconectarCakto(); salvar(); return json(res, 200, { ok: true }); }
    if (typeof corpo.segredo === 'string' && corpo.segredo.trim()) ca.segredo = corpo.segredo.trim().slice(0, 200);
    if (corpo.apagarSegredo) ca.segredo = '';
    if (typeof corpo.tagCliente === 'string') ca.tagCliente = corpo.tagCliente.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 40) || 'cliente';
    if (typeof corpo.obrigado === 'string') ca.obrigado = corpo.obrigado.slice(0, 640);
    if (corpo.carrinho) ca.carrinho = { ativo: corpo.carrinho.ativo !== false, minutos: Math.min(1380, Math.max(5, Number(corpo.carrinho.minutos) || 30)), texto: String(corpo.carrinho.texto || '').slice(0, 640) || DB_PADRAO.cakto.carrinho.texto, link: /^https?:\/\//.test(corpo.carrinho.link || '') ? String(corpo.carrinho.link).trim() : '' };
    salvar();
    return json(res, 200, { ok: true });
  }
  if (p === '/api/falar-com-pessoa' && req.method === 'POST') {
    db.falarComPessoa = { ativo: corpo.ativo !== false, botao: String(corpo.botao || 'Falar com uma pessoa').trim().slice(0, 20) || 'Falar com uma pessoa', resposta: String(corpo.resposta || '').trim().slice(0, 640) || 'Certo! Já já eu te respondo por aqui 🙌' };
    salvar();
    return json(res, 200, db.falarComPessoa);
  }
  if (p === '/api/contatos') {
    const lista = Object.values(db.contatos).sort((a, b) => b.ultimaInteracao - a.ultimaInteracao).map(({ msgs, ...c }) => c);
    return json(res, 200, lista);
  }
  if (p === '/api/contatos.csv') {
    if (!pode('planilha')) return json(res, 403, { erro: avisoPlano('planilha'), plano: true });
    const linhas = [['canal', 'usuario', 'nome', 'email', 'whatsapp', 'tags', 'origem', 'primeiro_contato', 'ultima_interacao'].join(',')];
    for (const c of Object.values(db.contatos)) {
      linhas.push([canalDoContato(c.id), c.username, c.nome, c.email, c.whatsapp, c.tags.join(' | '), c.origem || '', new Date(c.primeiroContato).toISOString(), new Date(c.ultimaInteracao).toISOString()].map(csv).join(','));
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
    if (!pode('disparo')) return json(res, 403, { erro: avisoPlano('disparo'), plano: true });
    const agora = Date.now();
    const alvos = Object.values(db.contatos).filter((c) => agora - c.ultimaMensagem < JANELA_24H && (!corpo.tag || c.tags.includes(corpo.tag)) && (!corpo.canal || canalDoContato(c.id) === corpo.canal));
    if (!corpo.mensagem) return json(res, 400, { erro: 'Escreva a mensagem' });
    json(res, 200, { enviando: alvos.length });
    let ok = 0;
    for (const c of alvos) {
      try { await enviar({ id: c.id }, { texto: preencher(corpo.mensagem, c), botaoTexto: corpo.botaoTexto, botaoLink: linkRastreado(corpo.botaoLink, 'disparo', c.id) }); ok++; }
      catch (e) { registrar('erro', c.username, 'Disparo: ' + e.message); }
      await esperar(400);
    }
    registrar('disparo', '', `${ok} de ${alvos.length} mensagens enviadas`, corpo.tag ? 'tag: ' + corpo.tag : 'todos');
    return;
  }

  json(res, 404, { erro: 'rota não encontrada' });
}

const tentativasLogin = new Map(); // ip -> horários das senhas erradas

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
    console.log(`Contas no Direct Lucrativo: ${Object.keys(usuarios.usuarios).length}`);
    if (!loginDisponivel()) console.warn('ℹ️  Botão "Conectar com Facebook / Instagram" desligado: faltam META_APP_ID, META_CONFIG_ID ou APP_SECRET');
  });
  for (const sinal of ['SIGTERM', 'SIGINT']) {
    process.on(sinal, () => { try { salvarAgora(); } catch (e) { console.error(e); } process.exit(0); });
  }
  fazerBackup();
  setInterval(fazerBackup, 6 * 60 * 60 * 1000);
  const cuidarDoToken = () => { for (const uid of todosEspacos()) comConta(uid, () => { renovarTokenSeNecessario(); verificarToken(); }); };
  cuidarDoToken();
  setInterval(cuidarDoToken, 12 * 60 * 60 * 1000);
  setInterval(() => cuidarDosLembretes().catch((e) => console.error('Lembretes:', e)), 60 * 1000);
}

module.exports = { servidor, _interno: { acessoDa, descreverAnexos, cuidarDosLembretes, aoComentar, aoReceberMensagem, aoMencionar, bateGatilho, limparAutomacao, fazerBackup, comConta, get db() { return db; }, get usuarios() { return usuarios; } } };
