// Testes do Direct Lucrativo com uma "Meta de mentira": nenhuma chamada real à internet.
// Rode com:  npm test
const crypto = require('crypto'), fs = require('fs'), path = require('path'), os = require('os');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-'));
Object.assign(process.env, { DATA_DIR: dir, VERIFY_TOKEN: 'frase', PAINEL_SENHA: 'senha', APP_SECRET: 'segredo-meta', META_APP_ID: '111', META_CONFIG_ID: '222', PUBLIC_URL: 'https://exemplo.up.railway.app', IG_TOKEN: '' });
const chamadas = [];
const seguidores = new Set(); // quem "segue" a conta na Meta de mentira
let tokenAtual = 'EAAunificado';
global.fetch = async (url, op = {}) => {
  const u = new URL(url); const corpo = op.body ? JSON.parse(op.body) : null;
  chamadas.push({ m: op.method || 'GET', host: u.host, p: u.pathname, q: Object.fromEntries(u.searchParams), corpo });
  const r = (d) => ({ ok: true, status: 200, json: async () => d });
  if (u.pathname.endsWith('/me/assigned_instagram_accounts')) return r({ data: [{ id: '178414', username: 'head_rodri' }] });
  if (u.pathname.endsWith('/subscribed_apps')) return r({ success: true });
  if (u.pathname.endsWith('/debug_token')) return r({ data: { is_valid: true, expires_at: 0, scopes: ['instagram_basic', 'instagram_manage_comments', 'instagram_manage_messages', 'pages_show_list'] } });
  if (u.pathname.endsWith('/oauth/access_token')) return r({ access_token: 'EAAdoLogin', token_type: 'bearer' });
  if (u.pathname.endsWith('/messages')) return r({ recipient_id: '999', message_id: 'm1' });
  if (u.pathname.endsWith('/replies')) return r({ id: 'c2' });
  if (u.pathname.endsWith('/media')) return r({ data: [{ id: 'p1', caption: 'post' }] });
  if (u.pathname.endsWith('/me') && u.host === 'graph.instagram.com') return r({ id: '178414', user_id: '178414', username: 'head_rodri' });
  if (/\/\d+$/.test(u.pathname) && (u.searchParams.get('fields') || '').startsWith('mentioned_comment')) return r({ mentioned_comment: { text: 'Olha o @head_rodri aqui', media: { username: 'loja.amiga' } } });
  if (/\/\d+$/.test(u.pathname) && (u.searchParams.get('fields') || '').startsWith('mentioned_media')) return r({ mentioned_media: { caption: 'Aula incrível com head_rodri', username: 'aluna.bia' } });
  if (u.pathname.endsWith('/mentions')) return r({ id: 'c77' });
  if (/\/\d+$/.test(u.pathname) && (u.searchParams.get('fields') || '').includes('is_user_follow_business')) { const id = u.pathname.split('/').pop(); return r({ is_user_follow_business: seguidores.has(id), name: 'Pessoa ' + id, username: 'pessoa' + id }); }
  if (/\/\d+$/.test(u.pathname)) return r({ name: 'Ana Souza', username: 'ana.souza' });
  return { ok: false, status: 404, json: async () => ({ error: { message: 'rota não simulada ' + u.pathname } }) };
};
const { servidor, _interno } = require(path.join(__dirname, '..', 'server.js'));
const ok = (cond, msg) => { console.log((cond ? '✅ ' : '❌ ') + msg); if (!cond) process.exitCode = 1; };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
servidor.listen(0, async () => {
  const B = 'http://127.0.0.1:' + servidor.address().port;
  const http = require('http');
  const req = (metodo, caminho, corpo, headers = {}) => new Promise((res) => {
    const d = corpo ? (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) : null;
    const r = http.request(B + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...headers } }, (x) => { let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => res({ status: x.statusCode, headers: x.headers, body: b })); });
    if (d) r.write(d); r.end();
  });
  const l = await req('POST', '/api/login', { senha: 'senha' }); const ck = l.headers['set-cookie'][0].split(';')[0];
  const H = { cookie: ck };

  console.log('\n— 1. Colar token do login unificado');
  chamadas.length = 0;
  let r = await req('POST', '/api/token', { token: 'EAAunificado' }, H);
  ok(r.status === 200 && JSON.parse(r.body).username === 'head_rodri', 'conectou como @head_rodri');
  ok(chamadas.every((c) => c.host === 'graph.facebook.com'), 'usou só graph.facebook.com');
  ok(chamadas.some((c) => c.p === '/v27.0/me/assigned_instagram_accounts'), 'buscou a conta do Instagram ligada ao token');
  const sub = chamadas.find((c) => c.p === '/v27.0/178414/subscribed_apps');
  ok(sub && sub.m === 'POST' && sub.q.subscribed_fields === 'comments,live_comments,mentions,messages,messaging_postbacks,messaging_referral', 'assinou os 6 avisos da conta 178414 (inclui Live, menções e origem)');
  ok(chamadas.some((c) => c.p === '/v27.0/debug_token' && c.q.access_token === '111|segredo-meta'), 'conferiu a validade do token');
  let est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.conta.tipoToken === 'unificado' && est.conta.expiraEm === 0 && est.conta.loginDisponivel, 'painel mostra: login unificado, não vence, botão de conectar ligado');

  console.log('\n— 2. Criar automação de comentário e receber um comentário (formato novo, com comment_id)');
  await req('POST', '/api/automacoes', { nome: 'QUERO', gatilho: 'comentario', palavras: 'quero', respostasPublicas: 'Te mandei no direct!', mensagem: 'Oi {nome}! Aqui está 👇', botaoTexto: 'Acessar', botaoLink: 'https://exemplo.com', tag: 'teste' }, H);
  chamadas.length = 0;
  const assinar = (b, chave = 'segredo-meta') => 'sha256=' + crypto.createHmac('sha256', chave).update(b).digest('hex');
  const comentario = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', time: 1, changes: [{ field: 'comments', value: { from: { id: '555', username: 'ana.souza' }, comment_id: 'C123', text: 'Eu QUERO!!', media: { id: 'M1' } } }] }] });
  r = await req('POST', '/webhook', comentario, { 'x-hub-signature-256': assinar(comentario) });
  await espera(300);
  ok(r.status === 200, 'aviso aceito (assinatura com a chave do app da Meta)');
  const resp = chamadas.find((c) => c.p === '/v27.0/C123/replies');
  ok(resp && resp.corpo.message === 'Te mandei no direct!', 'respondeu o comentário em público');
  const dm = chamadas.find((c) => c.p === '/v27.0/178414/messages');
  ok(dm && dm.corpo.recipient.comment_id === 'C123' && dm.corpo.message.attachment.payload.buttons[0].url === 'https://exemplo.com', 'mandou o direct com botão para quem comentou');
  ok(chamadas.every((c) => c.host === 'graph.facebook.com'), 'tudo via graph.facebook.com');

  console.log('\n— 3. Mensagem no direct (formato novo)');
  await req('POST', '/api/automacoes', { nome: 'EBOOK', gatilho: 'dm', palavras: 'ebook', mensagem: 'Aqui está o ebook' }, H);
  chamadas.length = 0;
  const msg = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', time: 1, messaging: [{ sender: { id: '777' }, recipient: { id: '178414' }, timestamp: 1, message: { mid: 'x', text: 'quero o ebook' } }] }] });
  await req('POST', '/webhook', msg, { 'x-hub-signature-256': assinar(msg) });
  await espera(300);
  const dm2 = chamadas.find((c) => c.p === '/v27.0/178414/messages' && c.corpo.recipient.id === '777');
  ok(dm2 && dm2.corpo.message.text === 'Aqui está o ebook', 'respondeu a palavra-chave no direct');
  ok(chamadas.some((c) => c.p === '/v27.0/777' && c.q.fields === 'name,username'), 'buscou o nome de quem mandou');

  console.log('\n— 4. Eco da própria conta e assinatura errada');
  chamadas.length = 0;
  const eco = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'comments', value: { from: { id: '178414', username: 'head_rodri' }, comment_id: 'C9', text: 'quero' } }] }] });
  await req('POST', '/webhook', eco, { 'x-hub-signature-256': assinar(eco) }); await espera(200);
  ok(!chamadas.some((c) => c.p.endsWith('/messages')), 'ignora comentário da própria conta');
  r = await req('POST', '/webhook', msg, { 'x-hub-signature-256': assinar(msg, 'chave-errada') });
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(r.status === 401 && est.historico.some((h) => h.tipo === 'erro' && /assinatura não confere/.test(h.texto)), 'assinatura errada é recusada e aparece no Histórico');

  console.log('\n— 5. Botão "Conectar com Facebook / Instagram"');
  r = await req('GET', '/conectar', null, {});
  ok(r.status === 302 && r.headers.location === '/', 'sem login no painel, volta para a tela de senha');
  r = await req('GET', '/conectar', null, H);
  const ida = new URL(r.headers.location);
  ok(ida.host === 'www.facebook.com' && ida.searchParams.get('config_id') === '222' && ida.searchParams.get('client_id') === '111' && ida.searchParams.get('redirect_uri') === 'https://exemplo.up.railway.app/conectar/retorno', 'leva para o login oficial da Meta com app, configuração e endereço de retorno certos');
  r = await req('GET', '/conectar/retorno?code=abc&state=falso');
  ok(r.status === 400, 'retorno com "state" falso é recusado');
  chamadas.length = 0;
  r = await req('GET', '/conectar/retorno?code=abc&state=' + ida.searchParams.get('state'));
  const troca = chamadas.find((c) => c.p === '/v27.0/oauth/access_token');
  ok(troca && troca.q.client_secret === 'segredo-meta' && troca.q.code === 'abc' && !('access_token' in troca.q), 'trocou o código pelo token (sem mandar token antigo junto)');
  ok(r.status === 200 && /head_rodri/.test(r.body) && _interno.db.conta.token === 'EAAdoLogin', 'salvou o token novo e mostrou "Conta conectada"');
  r = await req('GET', '/conectar/retorno?code=abc&state=' + ida.searchParams.get('state'));
  ok(r.status === 400, 'o mesmo "state" não pode ser usado duas vezes');

  console.log('\n— 6. Token antigo (IGAA...) continua funcionando');
  chamadas.length = 0;
  r = await req('POST', '/api/token', { token: 'IGAAantigo' }, H);
  ok(r.status === 200 && chamadas.every((c) => c.host === 'graph.instagram.com'), 'conectou usando graph.instagram.com');
  ok(chamadas.find((c) => c.p.endsWith('/subscribed_apps')).q.subscribed_fields === 'comments,live_comments,messages,messaging_postbacks,messaging_referral', 'no modelo antigo assina os avisos sem "mentions" (que não existe lá)');
  chamadas.length = 0;
  await req('POST', '/webhook', comentario.replace('C123', 'C124'), { 'x-hub-signature-256': assinar(comentario.replace('C123', 'C124')) }); await espera(300);
  ok(chamadas.some((c) => c.host === 'graph.instagram.com' && c.p === '/v27.0/178414/messages'), 'mandou o direct pelo endereço antigo');

  console.log('\n— 7. "APAGAR MEUS DADOS" no direct');
  await req('POST', '/api/token', { token: 'EAAunificado' }, H);
  let contatosAntes = JSON.parse((await req('GET', '/api/contatos', null, H)).body);
  ok(contatosAntes.some((c) => c.id === '777'), 'o contato 777 existe antes do pedido');
  chamadas.length = 0;
  const apagar = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '777' }, recipient: { id: '178414' }, message: { mid: 'y', text: 'Apagar meus dados!' } }] }] });
  await req('POST', '/webhook', apagar, { 'x-hub-signature-256': assinar(apagar) }); await espera(300);
  const contatosDepois = JSON.parse((await req('GET', '/api/contatos', null, H)).body);
  ok(!contatosDepois.some((c) => c.id === '777'), 'o contato foi apagado');
  ok(chamadas.some((c) => c.p.endsWith('/messages') && c.corpo.recipient.id === '777' && /Apagamos/.test(c.corpo.message.text)), 'a pessoa recebeu a confirmação');
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.historico[0].tipo === 'exclusão' && !est.historico.some((h) => h.contato === 'ana.souza' && h.tipo === 'direct'), 'o Histórico registra a exclusão sem guardar o nome');

  console.log('\n— 8. Limite de tentativas de senha');
  let ultimo;
  for (let i = 0; i < 11; i++) ultimo = await req('POST', '/api/login', { senha: 'errada' + i }, { 'x-forwarded-for': '9.9.9.9' });
  ok(ultimo.status === 429, 'depois de 10 senhas erradas, bloqueia por 15 minutos');
  r = await req('POST', '/api/login', { senha: 'senha' }, { 'x-forwarded-for': '8.8.8.8' });
  ok(r.status === 200, 'outra pessoa (outro endereço) continua entrando normalmente');

  console.log('\n— 9. Token revogado na Meta');
  const fetchOriginal = global.fetch;
  global.fetch = async (url, op) => (url.toString().includes('/subscribed_apps') ? { ok: false, status: 400, json: async () => ({ error: { message: 'Error validating access token', code: 190 } }) } : fetchOriginal(url, op));
  await req('POST', '/api/conectar', {}, H);
  global.fetch = fetchOriginal;
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.conta.tokenValido === false, 'o painel passa a avisar que a conexão não vale mais');

  console.log('\n— 10. Backup');
  _interno.fazerBackup();
  const backups = fs.readdirSync(path.join(dir, 'backups'));
  ok(backups.length === 1 && /^db-\d{4}-\d{2}-\d{2}\.json$/.test(backups[0]), 'cópia de segurança do dia criada');

  console.log('\n— 11. Comentário em Live');
  await req('POST', '/api/token', { token: 'EAAunificado' }, H);
  chamadas.length = 0;
  const live = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'live_comments', value: { from: { id: '556', username: 'carla.live' }, comment_id: 'L1', text: 'QUERO', media: { id: 'LIVE1' } } }] }] });
  await req('POST', '/webhook', live, { 'x-hub-signature-256': assinar(live) }); await espera(300);
  ok(chamadas.some((c) => c.p === '/v27.0/178414/messages' && c.corpo.recipient.comment_id === 'L1'), 'quem comentou QUERO na Live recebeu o direct');

  console.log('\n— 12. Menções em post e comentário de outra pessoa');
  await req('POST', '/api/automacoes', { nome: 'Menções', gatilho: 'mencao', qualquer: true, respostasPublicas: 'Valeu pela menção!' }, H);
  chamadas.length = 0;
  const menCom = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'mentions', value: { comment_id: 'MC1', media_id: 'MM1' } }] }] });
  await req('POST', '/webhook', menCom, { 'x-hub-signature-256': assinar(menCom) }); await espera(300);
  let resp2 = chamadas.find((c) => c.p === '/v27.0/178414/mentions');
  ok(resp2 && resp2.m === 'POST' && resp2.q.comment_id === 'MC1' && resp2.q.media_id === 'MM1' && resp2.q.message === 'Valeu pela menção!', 'respondeu em público o comentário que marcou a conta');
  ok(!chamadas.some((c) => c.p.endsWith('/messages')), 'não tentou mandar direct (a Meta não permite)');
  chamadas.length = 0;
  await req('POST', '/webhook', menCom, { 'x-hub-signature-256': assinar(menCom) }); await espera(200);
  ok(!chamadas.some((c) => c.p.endsWith('/mentions')), 'a mesma menção não é respondida duas vezes');
  const menPost = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'mentions', value: { media_id: 'MP1' } }] }] });
  await req('POST', '/webhook', menPost, { 'x-hub-signature-256': assinar(menPost) }); await espera(300);
  resp2 = chamadas.find((c) => c.p === '/v27.0/178414/mentions');
  ok(resp2 && resp2.q.media_id === 'MP1' && !resp2.q.comment_id, 'comentou no post que marcou a conta na legenda');
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.historico.some((h) => h.tipo === 'menção' && h.contato === 'aluna.bia'), 'o Histórico mostra quem marcou (dono do post)');

  console.log('\n— 13. Origem pelo link ig.me');
  chamadas.length = 0;
  const abriu = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '888' }, recipient: { id: '178414' }, referral: { ref: 'Bio', source: 'SHORTLINKS', type: 'OPEN_THREAD' } }] }] });
  await req('POST', '/webhook', abriu, { 'x-hub-signature-256': assinar(abriu) }); await espera(300);
  let cts = JSON.parse((await req('GET', '/api/contatos', null, H)).body);
  let c888 = cts.find((c) => c.id === '888');
  ok(c888 && c888.origem === 'bio' && c888.tags.includes('bio'), 'quem abriu a conversa pelo link ganhou origem e etiqueta "bio"');
  ok(!chamadas.some((c) => c.p.endsWith('/messages')) && !c888.ultimaMensagem, 'só abrir pelo link não gera resposta nem abre a janela de 24h');
  const comRef = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '889' }, recipient: { id: '178414' }, message: { mid: 'r1', text: 'quero o ebook', referral: { ref: 'anuncio-black', source: 'SHORTLINKS', type: 'OPEN_THREAD' } } }] }] });
  chamadas.length = 0;
  await req('POST', '/webhook', comRef, { 'x-hub-signature-256': assinar(comRef) }); await espera(300);
  cts = JSON.parse((await req('GET', '/api/contatos', null, H)).body);
  ok(cts.find((c) => c.id === '889').origem === 'anuncio-black', 'mensagem vinda do link guarda a origem "anuncio-black"');
  ok(chamadas.some((c) => c.p.endsWith('/messages') && c.corpo.recipient.id === '889'), 'e a automação da palavra respondeu normalmente');
  const planilha = (await req('GET', '/api/contatos.csv', null, H)).body;
  ok(/,origem,/.test(planilha.split("\n")[0]) && /"anuncio-black"/.test(planilha), 'a planilha (CSV) tem a coluna origem');

  console.log('\n— 14. Avisos extras da Meta (mensagem editada, reação, visto, troca de atendimento)');
  await req('POST', '/api/boas-vindas', { ativa: true, mensagem: 'Oi!' }, H);
  chamadas.length = 0;
  const extras = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', time: 1,
    messaging: [
      { sender: { id: '990' }, recipient: { id: '178414' }, timestamp: 1, message_edit: { mid: 'e1', text: 'texto editado', num_edit: 1 } },
      { sender: { id: '991' }, recipient: { id: '178414' }, timestamp: 1, reaction: { mid: 'e2', action: 'react', reaction: 'love' } },
      { sender: { id: '992' }, recipient: { id: '178414' }, timestamp: 1, read: { mid: 'e3' } },
      { sender: { id: '993' }, recipient: { id: '178414' }, timestamp: 1, pass_thread_control: { new_owner_app_id: '1' } },
    ],
    standby: [{ sender: { id: '994' }, recipient: { id: '178414' }, message: { mid: 'e4', text: 'oi' } }] }] });
  await req('POST', '/webhook', extras, { 'x-hub-signature-256': assinar(extras) }); await espera(300);
  cts = JSON.parse((await req('GET', '/api/contatos', null, H)).body);
  ok(!chamadas.some((c) => c.p.endsWith('/messages')), 'nenhum desses avisos gerou mensagem (nem boas-vindas)');
  ok(!cts.some((c) => ['990', '991', '992', '993', '994'].includes(c.id)), 'nenhum virou contato novo');

  console.log('\n— 15. Só entregar para quem me segue');
  await req('POST', '/api/boas-vindas', { ativa: false, mensagem: '' }, H);
  await req('POST', '/api/automacoes', { nome: 'Seguidores DM', gatilho: 'dm', palavras: 'vip', mensagem: 'Link VIP 👇', botaoTexto: 'Entrar', botaoLink: 'https://vip.com', soSeguidores: true, mensagemSeguir: 'Me segue pra liberar, {nome}!', botaoSeguir: 'Liberar' }, H);
  const dmVip = (id, extra) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id }, recipient: { id: '178414' }, ...extra }] }] });
  const envia = async (b) => { await req('POST', '/webhook', b, { 'x-hub-signature-256': assinar(b) }); await espera(300); };
  const msgsPara = (id) => chamadas.filter((c) => c.p.endsWith('/messages') && c.corpo.recipient.id === id);
  // a) quem já segue recebe direto
  seguidores.add('701'); chamadas.length = 0;
  await envia(dmVip('701', { message: { mid: 'v1', text: 'vip' } }));
  ok(msgsPara('701').some((c) => c.corpo.message.attachment?.payload.buttons[0].url === 'https://vip.com'), 'quem já segue recebe o link na hora');
  // b) quem não segue recebe o pedido com botão
  chamadas.length = 0;
  await envia(dmVip('702', { message: { mid: 'v2', text: 'vip' } }));
  let m702 = msgsPara('702')[0];
  ok(m702 && /Me segue pra liberar, \S+!/.test(m702.corpo.message.attachment.payload.text) && m702.corpo.message.attachment.payload.buttons[0].type === 'postback' && m702.corpo.message.attachment.payload.buttons[0].title === 'Liberar', 'quem não segue recebe "me segue" com o botão "Liberar"');
  const payloadSeguir = m702.corpo.message.attachment.payload.buttons[0].payload;
  // c) tocou sem seguir: pede de novo com "Já segui"
  chamadas.length = 0;
  await envia(dmVip('702', { postback: { mid: 'p1', title: 'Liberar', payload: payloadSeguir } }));
  m702 = msgsPara('702')[0];
  ok(m702 && /Ainda não te encontrei/.test(m702.corpo.message.attachment.payload.text) && m702.corpo.message.attachment.payload.buttons[0].title === 'Já segui ✅', 'tocou sem seguir: recebe "ainda não te encontrei" com "Já segui"');
  // d) seguiu e tocou: recebe o link
  seguidores.add('702'); chamadas.length = 0;
  await envia(dmVip('702', { postback: { mid: 'p2', title: 'Já segui ✅', payload: payloadSeguir } }));
  ok(msgsPara('702').some((c) => c.corpo.message.attachment?.payload.buttons[0].url === 'https://vip.com'), 'seguiu e tocou: recebe o link');
  // e) digitou "já segui" em vez de tocar
  chamadas.length = 0;
  await envia(dmVip('703', { message: { mid: 'v3', text: 'vip' } }));
  seguidores.add('703'); chamadas.length = 0;
  await envia(dmVip('703', { message: { mid: 'v4', text: 'Já segui!' } }));
  ok(msgsPara('703').some((c) => c.corpo.message.attachment?.payload.buttons[0].url === 'https://vip.com'), 'quem digita "já segui" também recebe o link');
  // f) comentário: primeiro sempre o botão (a Meta só deixa conferir depois do toque)
  await req('POST', '/api/automacoes', { nome: 'Seguidores comentário', gatilho: 'comentario', palavras: 'eu quero vip', mensagem: 'Link VIP 👇', botaoLink: 'https://vip.com', soSeguidores: true }, H);
  seguidores.add('704'); chamadas.length = 0;
  const comVip = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'comments', value: { from: { id: '704', username: 'pessoa704' }, comment_id: 'CV1', text: 'eu quero vip', media: { id: 'M9' } } }] }] });
  await envia(comVip);
  const priv = chamadas.find((c) => c.p.endsWith('/messages') && c.corpo.recipient.comment_id === 'CV1');
  ok(priv && priv.corpo.message.attachment.payload.buttons[0].type === 'postback' && priv.corpo.message.attachment.payload.buttons[0].title === 'Quero receber', 'comentário: a resposta privada vai com o botão "Quero receber" (sem link ainda)');
  chamadas.length = 0;
  await envia(dmVip('704', { postback: { mid: 'p3', title: 'Quero receber', payload: priv.corpo.message.attachment.payload.buttons[0].payload } }));
  ok(msgsPara('704').some((c) => c.corpo.message.attachment?.payload.buttons[0].url === 'https://vip.com'), 'quem comentou, segue e tocou no botão recebe o link');

  await espera(500); // deixa o sistema terminar de salvar
  servidor.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nAlgum teste falhou.' : '\nTodos os testes passaram.');
});
