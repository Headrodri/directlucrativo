// Testes do Direct Lucrativo com uma "Meta de mentira": nenhuma chamada real à internet.
// Rode com:  npm test
const crypto = require('crypto'), fs = require('fs'), path = require('path'), os = require('os');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-'));
Object.assign(process.env, { DATA_DIR: dir, VERIFY_TOKEN: 'frase', PAINEL_SENHA: 'senha', ADMIN_EMAIL: 'Adm@Teste.com', APP_SECRET: 'segredo-meta', META_APP_ID: '111', META_CONFIG_ID: '222', PUBLIC_URL: 'https://exemplo.up.railway.app', IG_TOKEN: '' });
const chamadas = [];
const seguidores = new Set(); // quem "segue" a conta na Meta de mentira
let tokenAtual = 'EAAunificado';
global.fetch = async (url, op = {}) => {
  const u = new URL(url); const corpo = op.body ? JSON.parse(op.body) : null;
  chamadas.push({ m: op.method || 'GET', host: u.host, p: u.pathname, q: Object.fromEntries(u.searchParams), corpo, headers: op.headers || {} });
  const r = (d) => ({ ok: true, status: 200, json: async () => d });
  if (u.pathname.endsWith('/me/assigned_instagram_accounts')) return r({ data: u.searchParams.get('access_token') === 'EAAclienteB' ? [{ id: '200200', username: 'cliente.b' }] : [{ id: '178414', username: 'head_rodri' }] });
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
  if (u.pathname.endsWith('/messenger_profile')) return r({ result: 'success' });
  if (u.pathname.endsWith('/1098') && (u.searchParams.get('fields') || '').includes('display_phone_number')) return r({ display_phone_number: '+55 11 90000-0000', verified_name: 'Head Rodri', id: '1098' });
  if (u.host === 'hook.exemplo') return { ok: true, status: 200, json: async () => ({}) };
  if (/\/(NOVO|VELHO)\d*$/.test(u.pathname) && (u.searchParams.get('fields') || '').includes('timestamp')) return r({ timestamp: u.pathname.includes('NOVO') ? new Date(Date.now() + 60000).toISOString() : '2020-01-01T00:00:00+0000', caption: u.pathname.includes('NOVO') ? 'Reels novo do lançamento' : 'post antigo' });
  if (/\/\d+$/.test(u.pathname) && (u.searchParams.get('fields') || '').includes('is_user_follow_business')) { const id = u.pathname.split('/').pop(); return r({ is_user_follow_business: seguidores.has(id), name: 'Pessoa ' + id, username: 'pessoa' + id }); }
  if (/\/\d+$/.test(u.pathname)) return r({ name: 'Ana Souza', username: 'ana.souza' });
  return { ok: false, status: 404, json: async () => ({ error: { message: 'rota não simulada ' + u.pathname } }) };
};
const { servidor, _interno } = require(path.join(__dirname, '..', 'server.js'));
// O link do botão passa pelo servidor (/l/código) para contar o clique: descobre para onde ele leva
const destinoReal = (u) => { const m = String(u || '').match(/\/l\/([A-Za-z0-9_.-]+)$/); return m ? _interno.db.links[m[1]]?.u : u; };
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
  ok(dm && dm.corpo.recipient.comment_id === 'C123' && destinoReal(dm.corpo.message.attachment.payload.buttons[0].url) === 'https://exemplo.com', 'mandou o direct com botão para quem comentou');
  ok(chamadas.every((c) => c.host === 'graph.facebook.com'), 'tudo via graph.facebook.com');

  console.log('\n— 3. Mensagem no direct (formato novo)');
  await req('POST', '/api/automacoes', { nome: 'EBOOK', gatilho: 'dm', palavras: 'ebook', mensagem: 'Aqui está o ebook' }, H);
  chamadas.length = 0;
  const msg = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', time: 1, messaging: [{ sender: { id: '777' }, recipient: { id: '178414' }, timestamp: 1, message: { mid: 'x', text: 'quero o ebook' } }] }] });
  await req('POST', '/webhook', msg, { 'x-hub-signature-256': assinar(msg) });
  await espera(300);
  const dm2 = chamadas.find((c) => c.p === '/v27.0/178414/messages' && c.corpo?.recipient?.id === '777');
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
  ok(r.status === 302 && r.headers.location === '/entrar', 'sem login, leva para a página de entrada');
  r = await req('GET', '/criar-conta', null, {});
  ok(r.status === 200 && /Criar sua conta/.test(r.body) && !/abaEntrar/.test(r.body), 'página de criar conta separada do login');
  r = await req('GET', '/entrar', null, {});
  ok(r.status === 200 && /Entrar no painel/.test(r.body) && !/Criar conta grátis/.test(r.body) && /href="\/criar-conta" target="_blank"/.test(r.body), 'página de entrar só tem login, senha e o link pequeno para criar conta');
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
  ok(chamadas.some((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.id === '777' && /Apagamos/.test(c.corpo.message.text)), 'a pessoa recebeu a confirmação');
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
  ok(backups.length === 1 && /^\d{4}-\d{2}-\d{2}$/.test(backups[0]) && fs.existsSync(path.join(dir, 'backups', backups[0], 'usuarios.json')) && fs.existsSync(path.join(dir, 'backups', backups[0], 'contas', 'u_admin.json')), 'cópia de segurança do dia criada (usuários e todas as contas)');

  console.log('\n— 11. Comentário em Live');
  await req('POST', '/api/token', { token: 'EAAunificado' }, H);
  chamadas.length = 0;
  const live = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'live_comments', value: { from: { id: '556', username: 'carla.live' }, comment_id: 'L1', text: 'QUERO', media: { id: 'LIVE1' } } }] }] });
  await req('POST', '/webhook', live, { 'x-hub-signature-256': assinar(live) }); await espera(300);
  ok(chamadas.some((c) => c.p === '/v27.0/178414/messages' && c.corpo?.recipient?.comment_id === 'L1'), 'quem comentou QUERO na Live recebeu o direct');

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
  ok(chamadas.some((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.id === '889'), 'e a automação da palavra respondeu normalmente');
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
  const msgsPara = (id) => chamadas.filter((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.id === id);
  // a) quem já segue recebe direto
  seguidores.add('701'); chamadas.length = 0;
  await envia(dmVip('701', { message: { mid: 'v1', text: 'vip' } }));
  ok(msgsPara('701').some((c) => destinoReal(c.corpo.message.attachment?.payload.buttons[0].url) === 'https://vip.com'), 'quem já segue recebe o link na hora');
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
  ok(msgsPara('702').some((c) => destinoReal(c.corpo.message.attachment?.payload.buttons[0].url) === 'https://vip.com'), 'seguiu e tocou: recebe o link');
  // e) digitou "já segui" em vez de tocar
  chamadas.length = 0;
  await envia(dmVip('703', { message: { mid: 'v3', text: 'vip' } }));
  seguidores.add('703'); chamadas.length = 0;
  await envia(dmVip('703', { message: { mid: 'v4', text: 'Já segui!' } }));
  ok(msgsPara('703').some((c) => destinoReal(c.corpo.message.attachment?.payload.buttons[0].url) === 'https://vip.com'), 'quem digita "já segui" também recebe o link');
  // f) comentário: primeiro sempre o botão (a Meta só deixa conferir depois do toque)
  await req('POST', '/api/automacoes', { nome: 'Seguidores comentário', gatilho: 'comentario', palavras: 'eu quero vip', mensagem: 'Link VIP 👇', botaoLink: 'https://vip.com', soSeguidores: true }, H);
  seguidores.add('704'); chamadas.length = 0;
  const comVip = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'comments', value: { from: { id: '704', username: 'pessoa704' }, comment_id: 'CV1', text: 'eu quero vip', media: { id: 'M9' } } }] }] });
  await envia(comVip);
  const priv = chamadas.find((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.comment_id === 'CV1');
  ok(priv && priv.corpo.message.attachment.payload.buttons[0].type === 'postback' && priv.corpo.message.attachment.payload.buttons[0].title === 'Quero receber', 'comentário: a resposta privada vai com o botão "Quero receber" (sem link ainda)');
  chamadas.length = 0;
  await envia(dmVip('704', { postback: { mid: 'p3', title: 'Quero receber', payload: priv.corpo.message.attachment.payload.buttons[0].payload } }));
  ok(msgsPara('704').some((c) => destinoReal(c.corpo.message.attachment?.payload.buttons[0].url) === 'https://vip.com'), 'quem comentou, segue e tocou no botão recebe o link');

  console.log('\n— 16. Métricas de clique');
  chamadas.length = 0;
  await req('POST', '/api/automacoes', { nome: 'Clique', gatilho: 'dm', palavras: 'clique', mensagem: 'Toma 👇', botaoTexto: 'Abrir', botaoLink: 'https://loja.com/oferta' }, H);
  await envia(dmVip('720', { message: { mid: 'k1', text: 'clique' } }));
  const btn = msgsPara('720')[0].corpo.message.attachment.payload.buttons[0];
  ok(btn.url.startsWith('https://exemplo.up.railway.app/l/') && destinoReal(btn.url) === 'https://loja.com/oferta', 'o botão leva para um link do servidor que aponta para a oferta');
  const caminho = new URL(btn.url).pathname;
  r = await req('GET', caminho);
  ok(r.status === 302 && r.headers.location === 'https://loja.com/oferta', 'ao clicar, a pessoa vai para a oferta');
  await req('GET', caminho);
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  const aClique = est.automacoes.find((a) => a.nome === 'Clique');
  ok(aClique.cliques === 2 && aClique.cliquesUnicos === 1 && aClique.disparos === 1, 'a automação conta 1 pessoa que clicou (2 cliques no total)');
  ok(est.historico.some((h) => h.tipo === 'clique' && h.texto === 'loja.com'), 'o Histórico mostra o clique');
  r = await req('GET', '/l/naoexiste123');
  ok(r.status === 400, 'link inexistente mostra aviso, sem erro');
  await req('POST', '/api/automacoes', { ...aClique, nome: 'Clique editada' }, H);
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.automacoes.find((a) => a.id === aClique.id).cliquesUnicos === 1, 'editar a automação não zera os cliques');

  console.log('\n— 17. Gatilho "próximo post que eu publicar"');
  await req('POST', '/api/automacoes', { nome: 'Lançamento', gatilho: 'comentario', palavras: 'lancamento', postId: '__proximo__', mensagem: 'Lista de espera 👇', botaoLink: 'https://lista.com' }, H);
  chamadas.length = 0;
  const comPost = (id, media) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'comments', value: { from: { id: '730', username: 'fa' }, comment_id: id, text: 'lancamento', media: { id: media } } }] }] });
  await envia(comPost('P1', 'VELHO1'));
  ok(!chamadas.some((c) => c.p.endsWith('/messages')), 'comentário num post antigo não dispara');
  await envia(comPost('P2', 'NOVO1'));
  ok(chamadas.some((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.comment_id === 'P2'), 'comentário no primeiro post publicado depois dispara');
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  const lanc = est.automacoes.find((a) => a.nome === 'Lançamento');
  ok(lanc.postId === 'NOVO1' && lanc.postLegenda === 'Reels novo do lançamento', 'a automação passa a valer só para esse post');

  console.log('\n— 17b. Uma automação em até 3 posts');
  r = await req('POST', '/api/automacoes', { nome: 'Três posts', gatilho: 'comentario', palavras: ['trio', 'tres'], postIds: ['M1', 'M2', 'M3', 'M4'], postLegendas: ['um', 'dois', 'tres', 'quatro'], respostasPublicas: ['Te mandei no direct', 'Dá uma olhada no direct', 'Te mandei, dá uma olhada'], mensagem: 'Oi 👇' }, H);
  const trio = JSON.parse(r.body);
  ok(trio.postIds.length === 3 && trio.postIds.join() === 'M1,M2,M3' && trio.postLegendas[2] === 'tres', 'guarda no máximo 3 posts');
  ok(trio.palavras.join() === 'trio,tres' && trio.respostasPublicas.length === 3, 'guarda as palavras-chave e as 3 respostas');
  const comTrio = (id, media) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'comments', value: { from: { id: '731', username: 'fb' }, comment_id: id, text: 'trio', media: { id: media } } }] }] });
  chamadas.length = 0;
  await envia(comTrio('T1', 'M2'));
  ok(chamadas.some((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.comment_id === 'T1'), 'comentário no 2º post escolhido dispara');
  chamadas.length = 0;
  await envia(comTrio('T2', 'M4'));
  ok(!chamadas.some((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.comment_id === 'T2'), 'comentário em post não escolhido não dispara');
  r = await req('POST', '/api/automacoes', { ...trio, postIds: [], postLegendas: [], postId: '' }, H);
  ok(JSON.parse(r.body).postIds.length === 0 && JSON.parse(r.body).postId === '', 'voltar para "todos os posts" limpa os posts escolhidos');
  await req('DELETE', '/api/automacoes/' + trio.id, null, H);

  console.log('\n— 17c. Fluxo em blocos (Pacote A)');
  const fluxo = {
    nome: 'Fluxo presente', gatilho: 'comentario', palavras: ['presente'], respostasPublicas: ['Te mandei no direct'],
    blocos: [
      { id: 'b1', nome: 'Abertura', texto: 'Oi {nome}! Toca pra receber', botoes: [{ titulo: 'Quero meu presente', tipo: 'bloco', bloco: 'b2' }] },
      { id: 'b2', nome: 'Pergunta', texto: 'Você já vende?', botoes: [{ titulo: 'Já vendo', tipo: 'bloco', bloco: 'b3' }, { titulo: 'Começando', tipo: 'bloco', bloco: 'b4' }], lembrete: { horas: 2, texto: 'Ainda tá aí?' } },
      { id: 'b3', nome: 'Já vende', texto: 'Seu presente', tag: 'ja-vende', botoes: [{ titulo: 'Pegar presente', tipo: 'link', url: 'https://presente.com', depois: 'b5' }] },
      { id: 'b4', nome: 'Começando', texto: 'Me passa seu e-mail', coletar: 'email', seguir: 'b5', tag: 'iniciante' },
      { id: 'b5', nome: 'VIP', texto: 'Entra no grupo VIP', botoes: [{ titulo: 'Entrar', tipo: 'link', url: 'https://grupo.com' }] },
    ],
  };
  r = await req('POST', '/api/automacoes', fluxo, H);
  const fx = JSON.parse(r.body);
  ok(fx.blocos.length === 5 && fx.blocos[3].botoes.length === 0 && fx.mensagem === 'Oi {nome}! Toca pra receber', 'guarda os 5 blocos (bloco de pergunta sem botões)');
  const comFluxo = JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'comments', value: { from: { id: '760', username: 'flu' }, comment_id: 'F1', text: 'presente' } }] }] });
  chamadas.length = 0;
  await envia(comFluxo);
  const abre = chamadas.find((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.comment_id === 'F1');
  const bt1 = abre?.corpo.message.attachment?.payload.buttons[0];
  ok(bt1?.type === 'postback' && bt1.payload === `DL_B:${fx.id}:b1:0` && bt1.title === 'Quero meu presente', 'comentário: manda o bloco 1 com o botão que continua a conversa');
  ok(chamadas.filter((c) => c.p.endsWith('/messages')).length === 1, 'no comentário manda só UMA mensagem (regra da Meta)');
  const toque = (payload, title) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '760' }, recipient: { id: '178414' }, postback: { mid: 'pb' + Math.random(), title, payload } }] }] });
  chamadas.length = 0;
  await envia(toque(`DL_B:${fx.id}:b1:0`, 'Quero meu presente'));
  let m = msgsPara('760').at(-1);
  ok(m?.corpo.message.attachment?.payload.text === 'Você já vende?' && m.corpo.message.attachment.payload.buttons.length === 2, 'tocar no botão leva ao bloco 2, com as 2 opções');
  ok(_interno.db.lembretes.some((l) => l.c === '760' && l.b === 'b2'), 'agendou o lembrete do bloco 2');
  _interno.db.lembretes.find((l) => l.c === '760').quando = Date.now() - 1;
  chamadas.length = 0;
  await _interno.cuidarDosLembretes();
  m = msgsPara('760').at(-1);
  ok(m?.corpo.message.attachment?.payload.text === 'Ainda tá aí?' && m.corpo.message.attachment.payload.buttons.length === 2, 'lembrete sai na hora certa, com os mesmos botões');
  ok(!_interno.db.lembretes.some((l) => l.c === '760'), 'lembrete enviado sai da fila');
  chamadas.length = 0;
  await envia(toque(`DL_B:${fx.id}:b2:0`, 'Já vendo'));
  m = msgsPara('760').at(-1);
  const linkPresente = m?.corpo.message.attachment?.payload.buttons[0].url;
  ok(destinoReal(linkPresente) === 'https://presente.com' && _interno.db.contatos['760'].tags.includes('ja-vende'), '"Já vendo" leva ao bloco 3 com o link e a etiqueta');
  chamadas.length = 0;
  r = await req('GET', new URL(linkPresente).pathname, null, {}); await espera(2000);
  ok(r.status === 302 && msgsPara('760').some((c) => c.corpo.message.attachment?.payload.text === 'Entra no grupo VIP'), 'depois do clique no link, manda o bloco do grupo VIP');
  // Caminho do "Começando": pergunta o e-mail e depois segue
  const toque2 = (payload) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '761' }, recipient: { id: '178414' }, postback: { mid: 'pc' + Math.random(), title: 'x', payload } }] }] });
  const texto761 = (text) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '761' }, recipient: { id: '178414' }, message: { mid: 'tx' + Math.random(), text } }] }] });
  chamadas.length = 0;
  await envia(toque2(`DL_B:${fx.id}:b2:1`));
  ok(msgsPara('761').at(-1)?.corpo.message.text === 'Me passa seu e-mail' && _interno.db.contatos['761'].estado?.blocoId === 'b4', '"Começando" pergunta o e-mail');
  chamadas.length = 0;
  await envia(texto761('ana@teste.com')); await espera(1200);
  ok(_interno.db.contatos['761'].email === 'ana@teste.com' && msgsPara('761').some((c) => c.corpo.message.attachment?.payload.text === 'Entra no grupo VIP'), 'guarda o e-mail e segue para o bloco do grupo VIP');
  await req('DELETE', '/api/automacoes/' + fx.id, null, H);

  console.log('\n— 17d. Zerar números, histórico, contatos ou tudo');
  r = await req('POST', '/api/automacoes', { nome: 'Para zerar', gatilho: 'dm', palavras: 'zz', mensagem: 'oi', botaoLink: 'https://zz.com' }, H);
  const az = JSON.parse(r.body);
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '770' }, recipient: { id: '178414' }, message: { mid: 'z1', text: 'zz' } }] }] }));
  _interno.db.contatos['770'].email = 'zz@teste.com';
  let antesZ = _interno.db.automacoes.find((a) => a.id === az.id).disparos;
  r = await req('POST', '/api/zerar', { o: 'numeros', automacaoId: az.id }, H);
  ok(antesZ === 1 && r.status === 200 && _interno.db.automacoes.find((a) => a.id === az.id).disparos === 0 && _interno.db.contatos['770']?.email === 'zz@teste.com', 'zerar números da automação mantém os contatos e o e-mail');
  ok(fs.readdirSync(path.join(dir, 'backups', 'zerar')).length === 1, 'guardou uma cópia antes de zerar');
  r = await req('POST', '/api/zerar', { o: 'historico' }, H);
  ok(r.status === 200 && _interno.db.historico.length === 0 && Object.keys(_interno.db.contatos).length > 0, 'limpar o histórico não mexe nos contatos');
  ok((await req('POST', '/api/zerar', { o: 'tudo' }, H)).status === 400, 'zerar tudo sem digitar ZERAR é recusado');
  await req('DELETE', '/api/automacoes/' + az.id, null, H);

  console.log('\n— 17e. Conversas (Pacote B)');
  r = await req('POST', '/api/automacoes', { nome: 'Conversa', gatilho: 'dm', palavras: ['oferta'], blocos: [{ id: 'c1', texto: 'Aqui está a oferta', botoes: [{ titulo: 'Ver oferta', tipo: 'link', url: 'https://oferta.com' }] }] }, H);
  const ac = JSON.parse(r.body);
  const dm780 = (text) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '780' }, recipient: { id: '178414' }, message: { mid: 'm' + Math.random(), text } }] }] });
  chamadas.length = 0;
  await envia(dm780('oferta'));
  const ultimaMsg = msgsPara('780').at(-1);
  const bts = ultimaMsg?.corpo.message.attachment?.payload.buttons || [];
  ok(bts.length === 2 && bts[1].type === 'postback' && bts[1].title === 'Falar com uma pessoa' && bts[1].payload === 'DL_H:' + ac.id, 'fim do fluxo ganha o botão "Falar com uma pessoa"');
  let cv = JSON.parse((await req('GET', '/api/conversas/780', null, H)).body);
  ok(cv.msgs.some((m) => m.de === 'pessoa' && m.t === 'oferta') && cv.msgs.some((m) => m.de === 'robo' && m.fluxo === 'Conversa' && m.botoes?.includes('Ver oferta')), 'guarda o que a pessoa e o robô mandaram (com o nome do fluxo)');
  await envia(dm780('quanto custa? parcela?'));
  let lista = JSON.parse((await req('GET', '/api/conversas', null, H)).body);
  ok(lista[0].id === '780' && lista[0].precisaDeVoce && lista[0].naoLidas >= 1, 'mensagem sem automação vai para "Precisa de você"');
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '780' }, recipient: { id: '178414' }, postback: { mid: 'h1', title: 'Falar com uma pessoa', payload: 'DL_H:' + ac.id } }] }] }));
  cv = JSON.parse((await req('GET', '/api/conversas/780', null, H)).body);
  ok(cv.roboPausado && cv.precisaDeVoce && cv.naoLidas === 0 && cv.msgs.some((m) => m.de === 'evento' && m.t === 'Pediu para falar com você'), 'tocar em "Falar com uma pessoa" pausa o robô e avisa você');
  chamadas.length = 0;
  await envia(dm780('oferta'));
  ok(!msgsPara('780').length, 'com o robô pausado, a palavra-chave não dispara');
  chamadas.length = 0;
  r = await req('POST', '/api/conversas/780/enviar', { texto: 'Parcela em 12x sim!' }, H);
  ok(r.status === 200 && msgsPara('780').some((c) => c.corpo.message.text === 'Parcela em 12x sim!') && JSON.parse(r.body).msgs.at(-1).de === 'voce' && !JSON.parse(r.body).precisaDeVoce, 'você responde pelo app e sai de "Precisa de você"');
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '178414' }, recipient: { id: '780' }, message: { mid: 'app1', text: 'Mandei pelo celular', is_echo: true } }] }] }));
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '178414' }, recipient: { id: '780' }, message: { mid: 'm1', text: 'Parcela em 12x sim!', is_echo: true } }] }] }));
  cv = JSON.parse((await req('GET', '/api/conversas/780', null, H)).body);
  ok(cv.msgs.some((m) => m.de === 'voce' && m.t === 'Mandei pelo celular' && m.pelo === 'app') && cv.msgs.filter((m) => m.t === 'Parcela em 12x sim!').length === 1, 'o que você manda pelo app do Instagram aparece, sem duplicar o que o sistema mandou');
  r = await req('POST', '/api/conversas/780', { roboPausado: false, notas: 'Quer parcelar', tags: ['quer-mentoria'] }, H);
  cv = JSON.parse(r.body);
  ok(!cv.roboPausado && cv.notas === 'Quer parcelar' && cv.tags.includes('quer-mentoria'), 'ligar o robô de novo, anotações e etiquetas na ficha');
  _interno.db.contatos['780'].ultimaMensagem = Date.now() - 25 * 3600e3;
  ok((await req('POST', '/api/conversas/780/enviar', { texto: 'oi' }, H)).status === 400, 'depois de 24h a resposta é recusada (regra da Meta)');
  ok(!JSON.parse((await req('GET', '/api/contatos', null, H)).body).some((c) => c.msgs), 'a lista de contatos não carrega as conversas inteiras');
  await req('DELETE', '/api/automacoes/' + ac.id, null, H);

  console.log('\n— 17f. Vendas pela Cakto (Pacote C)');
  await req('POST', '/api/cakto', { segredo: 'segredo-cakto', obrigado: 'Obrigado pela compra, {nome}! 🎉', carrinho: { ativo: true, minutos: 30, texto: 'Ficou alguma dúvida?', link: 'https://pay.cakto.com.br/abc' } }, H);
  const dmC = (id, text) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id }, recipient: { id: '178414' }, message: { mid: 'k' + Math.random(), text } }] }] });
  await envia(dmC('800', 'oi')); _interno.db.contatos['800'].email = 'comprador@teste.com';
  await envia(dmC('801', 'oi')); _interno.db.contatos['801'].whatsapp = '71984473342';
  const cakto = (corpo) => req('POST', '/cakto/u_admin', corpo, {});
  ok((await cakto({ secret: 'errado', event: 'purchase_approved', data: {} })).status === 401, 'aviso com chave secreta errada é recusado');
  chamadas.length = 0;
  r = await cakto({ secret: 'segredo-cakto', event: 'purchase_approved', data: { id: 'V1', customer: { name: 'Ana', email: 'Comprador@teste.com', phone: '' }, offer: { id: 'of1', name: 'Mentoria', price: 497 }, amount: 497 } });
  let c800 = _interno.db.contatos['800'];
  ok(r.status === 200 && c800.cliente && c800.tags.includes('cliente') && c800.msgs.some((m) => m.t.startsWith('Compra aprovada: Mentoria')), 'compra aprovada: acha o contato pelo e-mail, marca como cliente e anota na conversa');
  ok(msgsPara('800').some((c) => c.corpo.message.text?.startsWith('Obrigado pela compra')), 'manda o obrigado (conversa aberta)');
  r = await cakto({ secret: 'segredo-cakto', event: 'purchase_approved', data: { id: 'V1', customer: { email: 'comprador@teste.com' } } });
  ok(JSON.parse(r.body).resultado === 'repetido', 'aviso repetido da Cakto não conta duas vezes');
  // Carrinho abandonado (formato do aviso de abandono: campos soltos), achando pelo telefone com 55 e sem o 9
  r = await cakto({ secret: 'segredo-cakto', event: 'checkout_abandonment', data: { customerName: 'Bia', customerEmail: 'bia@x.com', customerCellphone: '+55 71 8447-3342', offer: { id: 'of1', name: 'Mentoria' }, checkoutUrl: 'https://pay.cakto.com.br/xyz', createdAt: new Date().toISOString() } });
  const ag = _interno.db.agendados.find((x) => x.c === '801');
  ok(ag && ag.link === 'https://pay.cakto.com.br/xyz', 'carrinho abandonado: acha pelo telefone e agenda o lembrete com o link do checkout');
  ag.quando = Date.now() - 1; chamadas.length = 0;
  await _interno.cuidarDosLembretes();
  const lemb = msgsPara('801').at(-1);
  ok(lemb?.corpo.message.attachment?.payload.text === 'Ficou alguma dúvida?' && destinoReal(lemb.corpo.message.attachment.payload.buttons[0].url) === 'https://pay.cakto.com.br/xyz', 'manda o lembrete do carrinho com o botão "Finalizar compra"');
  await cakto({ secret: 'segredo-cakto', event: 'checkout_abandonment', data: { customerEmail: 'comprador@teste.com', offer: { id: 'of2' }, createdAt: '2026-01-01T00:00:00Z' } });
  ok(!_interno.db.agendados.some((x) => x.c === '800'), 'quem já é cliente não recebe lembrete de carrinho');
  // Automação que pula clientes
  r = await req('POST', '/api/automacoes', { nome: 'Oferta só p/ quem não comprou', gatilho: 'dm', palavras: ['promo'], mensagem: 'Promo!', pularClientes: true }, H);
  const ap = JSON.parse(r.body); chamadas.length = 0;
  await envia(dmC('800', 'promo')); await envia(dmC('801', 'promo'));
  ok(!msgsPara('800').some((c) => c.corpo.message.text === 'Promo!') && msgsPara('801').some((c) => c.corpo.message.text === 'Promo!'), '"pular quem já comprou": cliente não recebe a oferta, os outros sim');
  await req('DELETE', '/api/automacoes/' + ap.id, null, H);
  // Compra de quem ainda não é contato: liga depois, quando a pessoa passar o e-mail
  await cakto({ secret: 'segredo-cakto', event: 'purchase_approved', data: { id: 'V2', customer: { email: 'depois@teste.com' }, offer: { name: 'Curso' }, amount: 97 } });
  r = await req('POST', '/api/automacoes', { nome: 'Pede email', gatilho: 'dm', palavras: ['material'], blocos: [{ id: 'e1', coletar: 'email', texto: 'Seu e-mail?' }] }, H);
  const apE = JSON.parse(r.body);
  await envia(dmC('802', 'material')); await envia(dmC('802', 'depois@teste.com'));
  ok(_interno.db.contatos['802'].cliente && _interno.db.vendas.find((v) => v.id === 'V2').contato === '802', 'compra antiga é ligada ao contato quando ele passa o e-mail');
  await req('DELETE', '/api/automacoes/' + apE.id, null, H);
  await cakto({ secret: 'segredo-cakto', event: 'refund', data: { id: 'V1', customer: { email: 'comprador@teste.com' } } });
  ok(!_interno.db.contatos['800'].cliente && _interno.db.contatos['800'].tags.includes('reembolso') && !_interno.db.contatos['800'].tags.includes('cliente'), 'reembolso: deixa de ser cliente e ganha a etiqueta "reembolso"');
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.cakto.temSegredo && est.cakto.segredo === undefined && est.cakto.url.endsWith('/cakto/u_admin') && est.cakto.vendas.length >= 3, 'painel mostra o endereço e as vendas, sem mostrar a chave secreta');

  console.log('\n— 17g. Resultados por post (Pacote D)');
  r = await req('POST', '/api/automacoes', { nome: 'Funil', gatilho: 'comentario', palavras: ['funil'], postIds: ['POSTF'], blocos: [{ id: 'f1', texto: 'Seu e-mail?', coletar: 'email', seguir: 'f2' }, { id: 'f2', texto: 'Aqui 👇', botoes: [{ titulo: 'Abrir', tipo: 'link', url: 'https://funil.com' }] }] }, H);
  const af = JSON.parse(r.body);
  const comF = (cid, from, text) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'comments', value: { from: { id: from, username: 'u' + from }, comment_id: cid, text, media: { id: 'POSTF' } } }] }] });
  await envia(comF('PF1', '850', 'funil')); await envia(comF('PF2', '851', 'que legal')); await envia(comF('PF3', '852', 'funil'));
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '850' }, recipient: { id: '178414' }, message: { mid: 'fe1', text: 'funil850@teste.com' } }] }] }));
  await espera(1500);
  const linkF = msgsPara('850').map((c) => c.corpo.message.attachment?.payload.buttons?.[0]?.url).find(Boolean);
  await req('GET', new URL(linkF).pathname, null, {});
  await req('POST', '/cakto/u_admin', { secret: 'segredo-cakto', event: 'purchase_approved', data: { id: 'VF', customer: { email: 'funil850@teste.com' }, offer: { name: 'Mentoria' }, amount: 200 } }, {});
  const ep = _interno.db.estatPosts.POSTF;
  ok(ep.comentarios === 3 && ep.gatilhos === 2 && ep.directs === 2 && ep.contatos === 2, 'conta comentários, palavras-chave, directs e contatos novos do post');
  ok(ep.dados === 1 && ep.cliques === 1 && ep.vendas === 1 && ep.valor === 200, 'e-mail, clique e venda contam para o post onde a pessoa comentou');
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.estatPosts.POSTF.vendas === 1, 'o painel recebe os resultados por post');
  await req('DELETE', '/api/automacoes/' + af.id, null, H);

  console.log('\n— 18. Perguntas de quebra-gelo e menu fixo');
  chamadas.length = 0;
  r = await req('POST', '/api/perfil-direct', { quebraGelos: [{ pergunta: 'Quero o material', automacaoId: aClique.id }, { pergunta: 'Sem automação', automacaoId: 'xxx' }], menu: [{ titulo: 'Site', tipo: 'link', url: 'https://headrodri.com.br' }] }, H);
  const perfilPost = chamadas.filter((c) => c.p === '/v27.0/178414/messenger_profile' && c.m === 'POST');
  const qgEnv = perfilPost.find((c) => c.corpo.ice_breakers)?.corpo.ice_breakers[0].call_to_actions;
  ok(r.status === 200 && qgEnv?.length === 1 && qgEnv[0].question === 'Quero o material' && qgEnv[0].payload === 'DL_AUTO:' + aClique.id, 'grava no Instagram só a pergunta com automação válida');
  ok(perfilPost.some((c) => c.corpo.persistent_menu?.[0].call_to_actions[0].url === 'https://headrodri.com.br'), 'grava o menu fixo com o link');
  chamadas.length = 0;
  await envia(dmVip('740', { postback: { mid: 'q1', title: 'Quero o material', payload: 'DL_AUTO:' + aClique.id } }));
  ok(msgsPara('740').some((c) => destinoReal(c.corpo.message.attachment?.payload.buttons[0].url) === 'https://loja.com/oferta'), 'tocar na pergunta dispara a automação');
  chamadas.length = 0;
  await req('POST', '/api/perfil-direct', { quebraGelos: [], menu: [] }, H);
  ok(chamadas.some((c) => c.m === 'DELETE' && c.p.endsWith('/messenger_profile') && c.corpo.fields.includes('ice_breakers')), 'tirar tudo apaga as perguntas e o menu no Instagram');

  console.log('\n— 19. Integração (webhook de saída)');
  r = await req('POST', '/api/integracao', { url: 'http://inseguro.com' }, H);
  ok(r.status === 400, 'recusa endereço sem https');
  r = await req('POST', '/api/integracao', { url: 'https://hook.exemplo/recebe' }, H);
  const segredo = JSON.parse(r.body).segredo;
  ok(r.status === 200 && /^[0-9a-f]{32}$/.test(segredo), 'salva o endereço e cria a chave secreta');
  chamadas.length = 0;
  await envia(dmVip('750', { message: { mid: 'w1', text: 'clique' } }));
  const evs = chamadas.filter((c) => c.host === 'hook.exemplo');
  const evNovo = evs.find((c) => c.corpo.evento === 'contato.novo');
  ok(evNovo && evNovo.corpo.contato.id === '750', 'avisou "contato.novo"');
  ok(evs.some((c) => c.corpo.evento === 'automacao.disparo' && c.corpo.automacao.nome === 'Clique editada'), 'avisou "automacao.disparo"');
  const corpoBruto = JSON.stringify(evNovo.corpo);
  ok(evNovo.headers['X-Direct-Lucrativo-Assinatura'] === 'sha256=' + crypto.createHmac('sha256', segredo).update(corpoBruto).digest('hex'), 'a assinatura confere com a chave secreta');
  r = await req('POST', '/api/integracao/teste', {}, H);
  ok(r.status === 200, 'o botão "Enviar teste" funciona');

  console.log('\n— 20. WhatsApp: conectar o número');
  r = await req('POST', '/api/whatsapp', { phoneNumberId: '1098', token: 'EAAwa' }, H);
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(r.status === 200 && est.whatsapp.conectado && est.whatsapp.numero === '+55 11 90000-0000' && est.whatsapp.temTokenProprio, 'conectou o WhatsApp e mostra o número');
  ok(!JSON.stringify(est).includes('EAAwa'), 'o token do WhatsApp não aparece para o painel');

  console.log('\n— 21. WhatsApp: palavra-chave, botão com link e dados do contato');
  await req('POST', '/api/automacoes', { nome: 'Ebook WhatsApp', gatilho: 'dm', canal: 'whatsapp', palavras: 'ebookwa', mensagem: 'Oi {nome}! Seu ebook 👇', botaoTexto: 'Baixar', botaoLink: 'https://ebook.com' }, H);
  const msgWa = (de, extra) => JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: 'WABA1', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: extra?.phoneId || '1098', display_phone_number: '5511900000000' }, contacts: [{ wa_id: de, profile: { name: 'Maria Silva' } }], messages: [{ from: de, id: 'wamid.' + Math.random(), timestamp: '1700000000', ...extra?.msg }] } }] }] });
  const paraWa = (num) => chamadas.filter((c) => c.p === '/v27.0/1098/messages' && c.corpo.to === num);
  chamadas.length = 0;
  await envia(msgWa('5511988887777', { msg: { type: 'text', text: { body: 'Quero o EBOOKWA' } } }));
  let w1 = paraWa('5511988887777')[0];
  ok(w1 && w1.q.access_token === 'EAAwa' && w1.corpo.messaging_product === 'whatsapp', 'respondeu pelo WhatsApp usando o token do WhatsApp');
  ok(w1.corpo.type === 'interactive' && w1.corpo.interactive.type === 'cta_url' && w1.corpo.interactive.body.text === 'Oi Maria! Seu ebook 👇' && w1.corpo.interactive.action.parameters.display_text === 'Baixar' && destinoReal(w1.corpo.interactive.action.parameters.url) === 'https://ebook.com', 'mandou a mensagem com o botão do link (contado nos cliques) e o primeiro nome');
  cts = JSON.parse((await req('GET', '/api/contatos', null, H)).body);
  const cWa = cts.find((c) => c.id === 'wa:5511988887777');
  ok(cWa && cWa.canal === 'whatsapp' && cWa.whatsapp === '5511988887777' && cWa.username === '+5511988887777' && cWa.nome === 'Maria', 'o contato fica salvo com canal, número e nome');

  console.log('\n— 22. Canal certo para cada automação');
  chamadas.length = 0;
  await envia(msgWa('5511977776666', { msg: { type: 'text', text: { body: 'clique' } } })); // automação "Clique" é só do Instagram
  ok(!paraWa('5511977776666').length, 'automação só do Instagram não responde no WhatsApp');
  await req('POST', '/api/automacoes', { nome: 'Nos dois', gatilho: 'dm', canal: 'todos', palavras: 'ambos', mensagem: 'Chegou nos dois' }, H);
  chamadas.length = 0;
  await envia(msgWa('5511977776666', { msg: { type: 'text', text: { body: 'ambos' } } }));
  await envia(dmVip('760', { message: { mid: 'b1', text: 'ambos' } }));
  ok(paraWa('5511977776666').some((c) => c.corpo.text?.body === 'Chegou nos dois') && msgsPara('760').some((c) => c.corpo.message.text === 'Chegou nos dois'), 'automação "os dois" responde no WhatsApp e no Instagram');

  console.log('\n— 23. WhatsApp: coleta e "só seguidores"');
  await req('POST', '/api/automacoes', { nome: 'Coleta zap', gatilho: 'dm', canal: 'whatsapp', palavras: 'coletazap', coletar: 'whatsapp', soSeguidores: true, mensagem: 'Direto pra você 👇', botaoLink: 'https://direto.com' }, H);
  chamadas.length = 0;
  await envia(msgWa('5511966665555', { msg: { type: 'text', text: { body: 'coletazap' } } }));
  ok(paraWa('5511966665555').some((c) => c.corpo.interactive?.type === 'cta_url' && destinoReal(c.corpo.interactive.action.parameters.url) === 'https://direto.com'), 'no WhatsApp não pergunta o número nem pede para seguir: entrega direto');

  console.log('\n— 24. WhatsApp: botões de resposta');
  chamadas.length = 0;
  await envia(msgWa('5511955554444', { msg: { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'DL_AUTO:' + est.automacoes.find((a) => a.nome === 'Clique editada').id, title: 'Quero' } } } }));
  ok(paraWa('5511955554444').some((c) => c.corpo.interactive?.type === 'cta_url'), 'tocar num botão de resposta dispara a automação no WhatsApp');
  chamadas.length = 0;
  await envia(msgWa('5511944443333', { phoneId: '9999', msg: { type: 'text', text: { body: 'ambos' } } }));
  ok(!chamadas.some((c) => c.p.endsWith('/messages')), 'mensagens de outro número de WhatsApp são ignoradas');

  console.log('\n— 25. Mensagem em massa por canal e teste do WhatsApp');
  chamadas.length = 0;
  r = await req('POST', '/api/disparo', { canal: 'whatsapp', mensagem: 'Novidade, {nome}!' }, H);
  await espera(4000);
  const massa = chamadas.filter((c) => c.p.endsWith('/messages'));
  ok(JSON.parse(r.body).enviando >= 4 && massa.length && massa.every((c) => c.p === '/v27.0/1098/messages'), 'disparo "só WhatsApp" vai só para contatos do WhatsApp');
  chamadas.length = 0;
  r = await req('POST', '/api/whatsapp/teste', { para: '55 11 98888-7777' }, H);
  const tpl = chamadas.find((c) => c.p === '/v27.0/1098/messages');
  ok(r.status === 200 && tpl.corpo.type === 'template' && tpl.corpo.template.name === 'hello_world' && tpl.corpo.to === '5511988887777', 'o teste manda o modelo hello_world para o número digitado');
  const planilha2 = (await req('GET', '/api/contatos.csv', null, H)).body;
  ok(planilha2.replace(/^\uFEFF/, '').split('\n')[0].startsWith('canal,') && planilha2.includes('"whatsapp"'), 'a planilha tem a coluna canal');

  console.log('\n— 26. Contas de clientes: criar conta e entrar');
  r = await req('POST', '/api/cadastro', { nome: 'Bia Cliente', email: 'Bia@Email.com', senha: '123' });
  ok(r.status === 400 && /8 caracteres/.test(r.body), 'senha curta é recusada');
  r = await req('POST', '/api/cadastro', { nome: 'Bia Cliente', email: 'bia@email', senha: 'senhaforte1' });
  ok(r.status === 400, 'e-mail inválido é recusado');
  r = await req('POST', '/api/cadastro', { nome: 'Bia Cliente', email: 'Bia@Email.com', senha: 'senhaforte1' });
  const HB = { cookie: r.headers['set-cookie'][0].split(';')[0] };
  ok(r.status === 200 && /HttpOnly/.test(r.headers['set-cookie'][0]) && JSON.parse(r.body).usuario.plano === 'gratis', 'conta criada no plano grátis, já logada');
  ok(!JSON.stringify(_interno.usuarios).includes('senhaforte1'), 'a senha não fica guardada (só um resumo)');
  r = await req('POST', '/api/cadastro', { nome: 'Outra', email: 'bia@email.com', senha: 'outrasenha1' });
  ok(r.status === 400 && /Já existe/.test(r.body), 'não deixa duas contas com o mesmo e-mail');
  r = await req('POST', '/api/login', { email: 'bia@email.com', senha: 'errada123' });
  ok(r.status === 401, 'senha errada não entra');
  r = await req('POST', '/api/login', { email: 'BIA@email.com ', senha: 'senhaforte1' });
  ok(r.status === 200, 'entra com e-mail (sem diferença de maiúsculas) e senha');
  const eu = JSON.parse((await req('GET', '/api/eu', null, HB)).body);
  ok(eu.nome === 'Bia Cliente' && eu.email === 'bia@email.com' && !eu.admin, '"Minha conta" mostra os dados certos');

  console.log('\n— 27. Cada cliente vê só os próprios dados');
  let estB = JSON.parse((await req('GET', '/api/estado', null, HB)).body);
  let estA = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(estB.automacoes.length === 0 && estB.numeros.contatos === 0 && !estB.conta.conectada, 'a conta nova começa vazia');
  ok(estA.automacoes.length > 5 && estA.numeros.contatos > 5, 'a conta do administrador continua com tudo');
  await req('POST', '/api/automacoes', { nome: 'Da Bia', gatilho: 'dm', palavras: 'bia', mensagem: 'Oi da Bia 👇', botaoLink: 'https://bia.com' }, HB);
  estA = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(!estA.automacoes.some((a) => a.nome === 'Da Bia'), 'a automação da Bia não aparece para o administrador');
  r = await req('GET', '/api/contatos', null, HB);
  ok(JSON.parse(r.body).length === 0, 'a Bia não vê os contatos do administrador');

  console.log('\n— 28. Avisos da Meta vão para o dono da conta');
  const idBia = Object.values(_interno.usuarios.usuarios).find((u) => u.email === 'bia@email.com').id;
  r = await req('POST', '/api/admin/plano', { uid: idBia, plano: 'pro' }, H);
  ok(r.status === 200 && JSON.parse(r.body).plano === 'pro', 'o administrador passa a Bia para o plano Pro');
  r = await req('POST', '/api/token', { token: 'EAAclienteB' }, HB);
  ok(r.status === 200 && JSON.parse(r.body).username === 'cliente.b', 'a Bia conecta o Instagram dela');
  ok(_interno.usuarios.indice.ig['200200'] !== 'u_admin' && _interno.usuarios.indice.ig['178414'] === 'u_admin', 'o sistema sabe de quem é cada Instagram');
  chamadas.length = 0;
  const paraB = JSON.stringify({ object: 'instagram', entry: [{ id: '200200', messaging: [{ sender: { id: '901' }, recipient: { id: '200200' }, message: { mid: 'b1', text: 'bia' } }] }] });
  await envia(paraB);
  const envB = chamadas.find((c) => c.p === '/v27.0/200200/messages');
  ok(envB && envB.q.access_token === 'EAAclienteB' && /Oi da Bia/.test(envB.corpo.message.attachment.payload.text), 'mensagem para o Instagram da Bia é respondida pela automação dela, com o token dela');
  ok(!chamadas.some((c) => c.p === '/v27.0/178414/messages'), 'o Instagram do administrador não responde no lugar dela');
  estB = JSON.parse((await req('GET', '/api/estado', null, HB)).body);
  ok(estB.numeros.contatos === 1 && estB.historico.some((h) => h.automacao === 'Da Bia'), 'o contato e o histórico ficam na conta da Bia');
  chamadas.length = 0;
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '999999', messaging: [{ sender: { id: '902' }, recipient: { id: '999999' }, message: { mid: 'x1', text: 'bia' } }] }] }));
  ok(!chamadas.some((c) => c.p.endsWith('/messages')), 'aviso de uma conta que não está no sistema é ignorado');

  console.log('\n— 29. Links de clique de cada cliente');
  const linkB = new URL(envB.corpo.message.attachment.payload.buttons[0].url).pathname;
  ok(/^\/l\/u_[0-9a-f]{12}\./.test(linkB), 'o link da Bia leva a "etiqueta" da conta dela');
  r = await req('GET', linkB);
  estB = JSON.parse((await req('GET', '/api/estado', null, HB)).body);
  ok(r.status === 302 && r.headers.location === 'https://bia.com' && estB.automacoes.find((a) => a.nome === 'Da Bia').cliquesUnicos === 1, 'o clique leva ao site e conta na automação da Bia');
  r = await req('GET', '/l/naoexiste.abcdefgh');
  ok(r.status === 400, 'link de uma conta inexistente só mostra aviso');

  console.log('\n— 30. Minha conta e sair');
  r = await req('POST', '/api/minha-conta', { senhaAtual: 'errada', novaSenha: 'novasenha99' }, HB);
  ok(r.status === 400, 'trocar a senha exige a senha atual');
  r = await req('POST', '/api/minha-conta', { senhaAtual: 'senhaforte1', novaSenha: 'novasenha99' }, HB);
  ok(r.status === 200 && (await req('POST', '/api/login', { email: 'bia@email.com', senha: 'novasenha99' })).status === 200, 'troca a senha e entra com a nova');
  r = await req('POST', '/api/minha-conta', { email: 'admin@direct.com', novaSenha: 'senhaadmin1' }, H);
  ok(r.status === 200 && (await req('POST', '/api/login', { senha: 'senha' })).status === 401 && (await req('POST', '/api/login', { email: 'admin@direct.com', senha: 'senhaadmin1' })).status === 200, 'o administrador cria e-mail e senha próprios, e a senha antiga do painel deixa de valer');
  await req('POST', '/api/logout', {}, HB);
  ok((await req('GET', '/api/estado', null, HB)).status === 401, 'depois de sair, a sessão não vale mais');

  console.log('\n— 31. Planos: o que cada um libera');
  r = await req('POST', '/api/cadastro', { nome: 'Caio Grátis', email: 'caio@email.com', senha: 'senhacaio1' });
  const HC = { cookie: r.headers['set-cookie'][0].split(';')[0] };
  let estC = JSON.parse((await req('GET', '/api/estado', null, HC)).body);
  ok(estC.plano === 'gratis' && estC.recursos.coleta === false && estC.recursos.whatsapp === false, 'conta nova: plano Grátis, sem coleta e sem WhatsApp');
  r = await req('POST', '/api/automacoes', { nome: 'Simples', gatilho: 'comentario', palavras: 'quero', mensagem: 'Toma', botaoLink: 'https://x.com' }, HC);
  ok(r.status === 200, 'no Grátis: comentário que vira direct salva normalmente');
  const bloqueios = [
    [{ nome: 'C', gatilho: 'comentario', palavras: 'a', mensagem: 'x', coletar: 'email' }, 'Pro', 'coleta de e-mail'],
    [{ nome: 'S', gatilho: 'story', palavras: 'a', mensagem: 'x' }, 'Pro', 'Story'],
    [{ nome: 'M', gatilho: 'mencao', qualquer: true, respostasPublicas: 'oi' }, 'Pro', 'menções'],
    [{ nome: 'T', gatilho: 'dm', palavras: 'a', mensagem: 'x', tag: 'lista' }, 'Pro', 'etiquetas'],
    [{ nome: 'F', gatilho: 'dm', palavras: 'a', mensagem: 'x', soSeguidores: true }, 'Pro', 'só seguidores'],
    [{ nome: 'P', gatilho: 'comentario', palavras: 'a', mensagem: 'x', postId: '__proximo__' }, 'Pro', 'próximo post'],
    [{ nome: 'W', gatilho: 'dm', canal: 'whatsapp', palavras: 'a', mensagem: 'x' }, 'Business', 'WhatsApp'],
  ];
  let todos = true;
  for (const [corpo, plano] of bloqueios) { const x = await req('POST', '/api/automacoes', corpo, HC); if (!(x.status === 403 && x.body.includes('plano ' + plano))) todos = false; }
  ok(todos, 'no Grátis: coleta, Story, menções, etiquetas, só seguidores e próximo post pedem o Pro; WhatsApp pede o Business');
  const bl = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: 'g' + i, texto: 'oi ' + i, ...extra }));
  ok((await req('POST', '/api/automacoes', { nome: 'G2', gatilho: 'dm', palavras: 'g', blocos: bl(2) }, HC)).status === 200, 'no Grátis: fluxo de 2 blocos pode');
  ok((await req('POST', '/api/automacoes', { nome: 'G3', gatilho: 'dm', palavras: 'g', blocos: bl(5) }, HC)).status === 200, 'no Grátis: fluxo com vários blocos também pode (sem regra de plano por enquanto)');
  ok((await req('POST', '/api/automacoes', { nome: 'GL', gatilho: 'dm', palavras: 'g', ativa: false, blocos: bl(1, { botoes: [{ titulo: 'a', tipo: 'bloco', bloco: 'g0' }], lembrete: { horas: 1, texto: 'e aí?' } }) }, HC)).status === 200, 'no Grátis: lembrete também pode');
  ok((await req('POST', '/api/disparo', { mensagem: 'oi' }, HC)).status === 403 && (await req('GET', '/api/contatos.csv', null, HC)).status === 403 && (await req('POST', '/api/integracao', { url: 'https://hook.exemplo/x' }, HC)).status === 403 && (await req('POST', '/api/perfil-direct', { quebraGelos: [] }, HC)).status === 403 && (await req('POST', '/api/whatsapp', { phoneNumberId: '1' }, HC)).status === 403, 'no Grátis: mensagem em massa, planilha, integrações, perguntas do direct e WhatsApp ficam travados');
  ok((await req('GET', '/api/admin/clientes', null, HC)).status === 403 && (await req('POST', '/api/admin/plano', { uid: 'u_admin', plano: 'gratis' }, HC)).status === 403, 'cliente não acessa a área do administrador');
  const clientes = JSON.parse((await req('GET', '/api/admin/clientes', null, H)).body);
  const caio = clientes.find((c) => c.email === 'caio@email.com');
  ok(caio && caio.plano === 'gratis' && clientes.some((c) => c.email === 'bia@email.com' && c.plano === 'pro' && c.instagram === 'cliente.b'), 'o administrador vê os clientes, com plano e Instagram');
  await req('POST', '/api/admin/plano', { uid: caio.id, plano: 'business' }, H);
  estC = JSON.parse((await req('GET', '/api/estado', null, HC)).body);
  r = await req('POST', '/api/automacoes', { nome: 'W', gatilho: 'dm', canal: 'whatsapp', palavras: 'a', mensagem: 'x', coletar: 'email', tag: 'vip' }, HC);
  ok(estC.plano === 'business' && Object.values(estC.recursos).every(Boolean) && r.status === 200, 'depois de passar para o Business, tudo fica liberado');
  ok((await req('POST', '/api/admin/plano', { uid: caio.id, plano: 'diamante' }, H)).status === 400, 'plano inexistente é recusado');

  console.log('\n— 32. Transferir os dados do administrador para a conta de uso');
  r = await req('POST', '/api/cadastro', { nome: 'Rodrigo Uso', email: 'uso@email.com', senha: 'senhauso12' });
  const HR = { cookie: r.headers['set-cookie'][0].split(';')[0] };
  const idUso = JSON.parse(r.body).usuario.id;
  const antesAdmin = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok((await req('POST', '/api/admin/transferir', { uid: idUso }, HR)).status === 403, 'cliente não consegue transferir');
  ok((await req('POST', '/api/admin/transferir', { uid: idBia }, H)).status === 400, 'não transfere para uma conta que já tem dados');
  r = await req('POST', '/api/admin/transferir', { uid: idUso }, H);
  ok(r.status === 200 && JSON.parse(r.body).instagram === 'head_rodri', 'transferiu a conexão da @head_rodri');
  const depoisUso = JSON.parse((await req('GET', '/api/estado', null, HR)).body);
  const depoisAdmin = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(depoisUso.conta.username === 'head_rodri' && depoisUso.automacoes.length === antesAdmin.automacoes.length && depoisUso.numeros.contatos === antesAdmin.numeros.contatos && depoisUso.whatsapp.conectado, 'a conta de uso recebeu Instagram, WhatsApp, automações e contatos');
  ok(!depoisAdmin.conta.conectada && depoisAdmin.automacoes.length === 0 && depoisAdmin.usuario.admin, 'o administrador fica vazio, mas continua administrador');
  ok(_interno.usuarios.indice.ig['178414'] === idUso && _interno.usuarios.indice.wa['1098'] === idUso, 'os avisos da @head_rodri e do WhatsApp passam a ir para a conta de uso');
  chamadas.length = 0;
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '950' }, recipient: { id: '178414' }, message: { mid: 't1', text: 'ambos' } }] }] }));
  ok(chamadas.some((c) => c.p === '/v27.0/178414/messages' && c.corpo?.recipient?.id === '950'), 'mensagem para a @head_rodri é respondida pela conta de uso, sem reconectar');
  ok(fs.readdirSync(path.join(dir, 'backups', 'transferencias')).length === 1, 'guardou uma cópia de segurança antes de transferir');

  console.log('\n— 33. Acesso de emergência do administrador pela Railway');
  ok((await req('POST', '/api/login', { email: 'adm@teste.com', senha: 'senha' })).status === 200, 'ADMIN_EMAIL + PAINEL_SENHA entram como administrador, mesmo com senha própria criada');
  ok((await req('POST', '/api/login', { email: 'outro@teste.com', senha: 'senha' })).status === 401, 'a PAINEL_SENHA com outro e-mail não entra');
  r = await req('POST', '/api/login', { email: 'adm@teste.com', senha: 'senha' });
  ok(JSON.parse(r.body).usuario.admin === true, 'entra mesmo na conta de administrador');

  console.log('\n— 34. Minhas contas (um login, várias contas)');
  let contasL = JSON.parse((await req('GET', '/api/contas', null, H)).body);
  ok(contasL.length === 1 && contasL[0].principal && contasL[0].ativa, 'começa com a conta principal');
  r = await req('POST', '/api/contas', { nome: 'Agência Imind' }, H);
  const nova = JSON.parse(r.body);
  ok(r.status === 200 && /^c_/.test(nova.id) && nova.ativa && nova.automacoes === 0, 'cria uma conta nova e já entra nela');
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.contaAtiva.id === nova.id && est.automacoes.length === 0 && est.totalContas === 2, 'o painel passa a mostrar só a conta nova (vazia)');
  await req('POST', '/api/automacoes', { nome: 'Só da Imind', gatilho: 'dm', palavras: 'imind', mensagem: 'Oi da Imind' }, H);
  chamadas.length = 0;
  r = await req('POST', '/api/token', { token: 'EAAclienteB' }, H);
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '200200', messaging: [{ sender: { id: '990' }, recipient: { id: '200200' }, message: { mid: 'i1', text: 'imind' } }] }] }));
  ok(chamadas.some((c) => c.p.endsWith('/messages') && c.corpo?.message?.text === 'Oi da Imind'), 'o Instagram conectado na conta nova responde com as automações dela');
  r = await req('POST', '/api/contas/' + nova.id, { fixada: true, nome: 'Imind' }, H);
  ok(JSON.parse(r.body).fixada && JSON.parse(r.body).nome === 'Imind', 'fixar e renomear');
  ok((await req('POST', '/api/contas/c_naoexiste/entrar', null, H)).status === 404 && (await req('POST', '/api/contas/' + nova.id + '/entrar', null, HC)).status === 404, 'não dá para entrar em conta de outra pessoa');
  await req('POST', '/api/contas/u_admin/entrar', null, H);
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(est.contaAtiva.id === 'u_admin' && !est.automacoes.some((a) => a.nome === 'Só da Imind'), 'voltar para a conta principal: cada conta com as suas automações');
  const cliente = Object.values(_interno.usuarios.usuarios).find((x) => !x.admin);
  _interno.comConta(cliente.id, () => { _interno.db.links[cliente.id.slice(2) + '.Antigo1'] = { a: '', c: '', u: 'https://antigo.com', em: Date.now(), cliques: 0 }; });
  r = await req('GET', '/l/' + cliente.id.slice(2) + '.Antigo1', null, {});
  ok(r.status === 302 && r.headers.location === 'https://antigo.com', 'links antigos (sem o "u_") continuam funcionando');

  console.log('\n— 35. Foto de perfil');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  r = await req('POST', '/api/perfil/foto', { foto: png }, H);
  ok(r.status === 200 && JSON.parse(r.body).fotoEm > 0, 'salva a foto de perfil');
  r = await req('GET', '/api/perfil/foto', null, H);
  ok(r.status === 200 && r.headers['content-type'] === 'image/png', 'mostra a foto');
  ok((await req('POST', '/api/perfil/foto', { foto: 'data:text/html;base64,PHNjcmlwdD4=' }, H)).status === 400, 'recusa arquivo que não é imagem');
  r = await req('POST', '/api/perfil/foto', { foto: '' }, H);
  ok(JSON.parse(r.body).fotoEm === 0 && (await req('GET', '/api/perfil/foto', null, H)).status === 404, 'remove a foto');

  console.log('\n— 36. Período de uso, limites e planos pela Cakto');
  r = await req('POST', '/api/cadastro', { nome: 'Teste Plano', email: 'plano@teste.com', senha: 'senha12345' });
  const HP = { cookie: r.headers['set-cookie'][0].split(';')[0] };
  const up = Object.values(_interno.usuarios.usuarios).find((x) => x.email === 'plano@teste.com');
  ok(up.plano === 'gratis' && up.testeAte - Date.now() > 44 * 864e5, 'conta nova tem 45 dias de uso');
  est = JSON.parse((await req('GET', '/api/estado', null, HP)).body);
  ok(est.acesso.liberado && est.limite.automacoes === 3, 'no período de uso: acesso liberado e até 3 automações ligadas');
  up.testeAte = Date.now() - 1000;
  est = JSON.parse((await req('GET', '/api/estado', null, HP)).body);
  ok(!est.acesso.liberado, 'depois do período, o acesso fecha');
  // Venda pela Cakto na conta do administrador libera o plano
  await req('POST', '/api/cakto', { segredo: 'segredo-adm' }, H);
  r = await req('POST', '/cakto/u_admin', { secret: 'segredo-adm', event: 'purchase_approved', data: { id: 'DL1', customer: { email: 'Plano@teste.com' }, offer: { id: '53gmfp7', name: 'Essencial' }, amount: 37 } }, {});
  ok(up.plano === 'essencial' && JSON.parse((await req('GET', '/api/estado', null, HP)).body).acesso.liberado, 'pagou o Essencial na Cakto: plano liberado sozinho');
  await req('POST', '/cakto/u_admin', { secret: 'segredo-adm', event: 'purchase_approved', data: { id: 'DL2', customer: { email: 'plano@teste.com' }, offer: { id: 'ycbifhe' }, checkoutUrl: 'https://pay.cakto.com.br/ycbifhe' } }, {});
  ok(up.plano === 'pro', 'pagou o Pro anual: vira Pro');
  await req('POST', '/cakto/u_admin', { secret: 'segredo-adm', event: 'subscription_canceled', data: { id: 'DL3', customer: { email: 'plano@teste.com' }, offer: { id: 'ycbifhe' } } }, {});
  ok(up.plano === 'gratis' && !JSON.parse((await req('GET', '/api/estado', null, HP)).body).acesso.liberado, 'cancelou: volta ao fim do período (acesso fechado)');
  await req('POST', '/cakto/u_admin', { secret: 'segredo-adm', event: 'purchase_approved', data: { id: 'DL2b', customer: { email: 'plano@teste.com' }, product: { name: 'Direct Lucrativo' }, offer: { id: 'Xyz123', name: 'Direct Lucrativo' }, amount: 97.99 } }, {});
  ok(up.plano === 'business', 'código diferente: reconhece o plano pelo valor (R$ 97 + taxa)');
  up.plano = 'gratis';
  await req('POST', '/cakto/u_admin', { secret: 'segredo-adm', event: 'purchase_approved', data: { id: 'DL4', customer: { email: 'novo@teste.com' }, offer: { id: 'veoj6m2' } } }, {});
  r = await req('POST', '/api/cadastro', { nome: 'Novo', email: 'novo@teste.com', senha: 'senha12345' });
  ok(Object.values(_interno.usuarios.usuarios).find((x) => x.email === 'novo@teste.com').plano === 'business', 'comprou antes de criar a conta: o plano vale quando ela é criada');
  // Cliente que configura a Cakto na própria conta não consegue se dar plano
  r = await req('POST', '/api/cakto', { segredo: 'segredo-cliente' }, HP);
  const uidP = up.id; up.plano = 'essencial';
  await req('POST', '/cakto/' + uidP, { secret: 'segredo-cliente', event: 'purchase_approved', data: { id: 'X1', customer: { email: 'plano@teste.com' }, offer: { id: 'veoj6m2' } } }, {});
  ok(up.plano === 'essencial', 'aviso na conta de um cliente não libera plano do Direct Lucrativo');
  // Limite de automações ligadas (contatos ilimitados)
  up.plano = 'essencial';
  for (let k = 0; k < 3; k++) await req('POST', '/api/automacoes', { nome: 'A' + k, gatilho: 'dm', palavras: 'x' + k, mensagem: 'oi' }, HP);
  r = await req('POST', '/api/automacoes', { nome: 'A4', gatilho: 'dm', palavras: 'x4', mensagem: 'oi' }, HP);
  ok(r.status === 403 && r.body.includes('3 automações'), 'Essencial: a 4ª automação ligada pede outro plano');
  ok((await req('POST', '/api/automacoes', { nome: 'A4', gatilho: 'dm', palavras: 'x4', mensagem: 'oi', ativa: false }, HP)).status === 200, 'dá para guardar desligada');
  up.plano = 'pro';
  ok((await req('POST', '/api/automacoes', { nome: 'A5', gatilho: 'dm', palavras: 'x5', mensagem: 'oi' }, HP)).status === 200, 'no Pro, cabe mais');

  console.log('\n— 37. Prova social real e depoimentos');
  ok((await req('POST', '/api/depoimento', { texto: 'Uso todo dia e respondo todo mundo no direct.', autoriza: false }, HP)).status === 400, 'depoimento sem autorização é recusado');
  r = await req('POST', '/api/depoimento', { texto: 'Uso todo dia e respondo todo mundo no direct.', perfil: 'plano.teste', tipo: 'Infoprodutora', autoriza: true }, HP);
  let prova = JSON.parse((await req('GET', '/api/publico/prova', null, {})).body);
  ok(r.status === 200 && prova.depoimentos.length === 0 && prova.numeros.contas >= 1, 'depoimento novo não aparece antes de aprovar; números vêm do sistema');
  const deps = JSON.parse((await req('GET', '/api/admin/depoimentos', null, H)).body);
  await req('POST', '/api/admin/depoimentos', { id: deps[0].id, aprovado: true }, H);
  ok((await req('GET', '/api/admin/depoimentos', null, HP)).status !== 200 || JSON.parse((await req('GET', '/api/admin/depoimentos', null, HP)).body).erro, 'cliente não modera depoimentos');
  ok(JSON.parse((await req('GET', '/api/admin/depoimentos', null, H)).body)[0].aprovado, 'administrador aprova');
  const listaDeps = JSON.parse((await req('GET', '/api/admin/depoimentos', null, H)).body);
  const modelo = listaDeps.find((d) => d.modelo);
  ok(modelo && (await req('POST', '/api/admin/depoimentos', { id: modelo.id, aprovado: true }, H)).status === 400, 'modelo não pode ser aprovado sem trocar o texto');
  prova = JSON.parse((await req('GET', '/api/publico/prova', null, {})).body);
  ok(!prova.depoimentos.some((d) => /MODELO/.test(d.texto)), 'visitante nunca vê modelo');
  prova = JSON.parse((await req('GET', '/api/publico/prova?previa=1', null, H)).body);
  ok(prova.previa && prova.depoimentos.some((d) => /MODELO/.test(d.texto)), 'administrador vê a prévia com os modelos');
  ok(!JSON.parse((await req('GET', '/api/publico/prova?previa=1', null, HP)).body).previa, 'cliente não vê a prévia');

  console.log('\n— 38. Pacote de lançamento (variáveis, Live, origem, agenda, boas-vindas)');
  const donoAntigo178414 = _interno.usuarios.indice.ig['178414'];
  _interno.usuarios.indice.ig['178414'] = 'u_admin'; // o Instagram de teste volta para a conta do administrador neste bloco
  const kit = JSON.parse(fs.readFileSync(path.join(__dirname, 'pacote-exemplo.json'), 'utf8'));
  ok((await req('POST', '/api/admin/instalar', { uid: 'u_admin', ...kit }, HP)).status === 403, 'só o administrador instala pacote');
  r = await req('POST', '/api/admin/instalar', { uid: 'u_admin', ...kit }, H);
  est = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  const kitAutos = est.automacoes.filter((a) => /^\d[a-c]? · /.test(a.nome));
  ok(JSON.parse(r.body).criadas.length === 8 && kitAutos.length === 8 && kitAutos.every((a) => !a.ativa) && est.automacoes[0].nome.startsWith('7a'), 'instala as 8 automações desligadas, com o carrinho (7) na frente');
  ok(est.variaveis.LINK_GRUPO.includes('chat.whatsapp.com') && est.boasVindas.botaoLink === '{LINK_CAPTURA}' && !est.boasVindas.ativa, 'variáveis e boas-vindas (desligada) instaladas');
  ok(JSON.parse((await req('POST', '/api/admin/instalar', { uid: 'u_admin', ...kit }, H)).body).puladas.length === 8, 'instalar de novo não duplica');
  await req('POST', '/api/variaveis', { variaveis: { ...est.variaveis, LINK_CAPTURA: 'https://captura.exemplo/mapa' } }, H);
  const ligar = async (prefixo, extra = {}) => { const a = JSON.parse((await req('GET', '/api/estado', null, H)).body).automacoes.find((x) => x.nome.startsWith(prefixo)); return req('POST', '/api/automacoes', { ...a, ativa: true, ...extra }, H); };
  await ligar('1 ·');
  const comR = (cid, from, media, tipo, field = 'comments') => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field, value: { from: { id: from, username: 'u' + from }, comment_id: cid, text: 'quero o mapa', media: { id: media, media_product_type: tipo } } }] }] });
  chamadas.length = 0;
  await envia(comR('K1', '880', 'REEL1', 'REELS'));
  const dm880 = chamadas.find((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.comment_id === 'K1');
  const btMapa = dm880?.corpo.message.attachment?.payload.buttons[0];
  ok(dm880 && /^Oi[,!]/.test(dm880.corpo.message.attachment.payload.text) && destinoReal(btMapa.url) === 'https://captura.exemplo/mapa', 'comentário: manda o Mapa com o link da variável {LINK_CAPTURA}');
  ok(chamadas.some((c) => c.p.endsWith('/replies')) && _interno.db.contatos['880'].tags.includes('lead_mapa') && _interno.db.contatos['880'].tags.includes('origem_reels'), 'responde em público e etiqueta lead_mapa + origem_reels');
  chamadas.length = 0;
  await envia(comR('K2', '880', 'REEL1', 'REELS'));
  ok(!chamadas.some((c) => c.p.endsWith('/messages')), 'mesma pessoa, mesma publicação: não responde de novo');
  await req('GET', new URL(btMapa.url).pathname, null, {});
  ok(_interno.db.contatos['880'].tags.includes('clicou_captura'), 'clicou no botão: etiqueta clicou_captura');
  await ligar('4 ·');
  chamadas.length = 0;
  await envia(comR('L1', '883', 'LIVE1', '', 'live_comments'));
  const dmLive = chamadas.find((c) => c.p.endsWith('/messages') && c.corpo?.recipient?.comment_id === 'L1');
  const btsLive = dmLive?.corpo.message.attachment?.payload.buttons || [];
  ok(dmLive?.corpo.message.attachment.payload.text.includes('que bom que você está na live') && btsLive.length >= 2 && destinoReal(btsLive[1].url).includes('chat.whatsapp.com') && _interno.db.contatos['883'].tags.includes('origem_live'), 'comentário na Live: mensagem da Live, 2 botões, origem_live');
  // Agenda do carrinho (15/12 20h a 18/12 23h59): fora das datas não responde
  await ligar('7c');
  const dmK = (id, text) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id }, recipient: { id: '178414' }, message: { mid: 'k' + Math.random(), text } }] }] });
  chamadas.length = 0;
  await envia(dmK('884', 'comprar'));
  ok(!msgsPara('884').some((c) => c.corpo.message.text?.includes('está aberto') || c.corpo.message.attachment?.payload.text?.includes('está aberto')), 'carrinho fora das datas: não responde');
  await ligar('7c', { de: Date.now() - 60000 });
  chamadas.length = 0;
  await envia(dmK('884', 'comprar'));
  const of = msgsPara('884').find((c) => (c.corpo.message.text || c.corpo.message.attachment?.payload.text || '').includes('está aberto'));
  ok(of && !(of.corpo.message.attachment?.payload.buttons || []).some((b) => b.title === 'Ver o Produto Lucrativo') && _interno.db.historico.some((h) => /variável\) está vazio/.test(h.texto)), 'dentro das datas responde; {LINK_VENDAS} vazio: botão não vai e fica avisado');
  // Menção no Story: só a automação 3
  await ligar('3 ·'); await ligar('2 ·');
  chamadas.length = 0;
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '885' }, recipient: { id: '178414' }, message: { mid: 'sm1', attachments: [{ type: 'story_mention', payload: { url: 'x' } }] } }] }] }));
  ok(msgsPara('885').some((c) => (c.corpo.message.attachment?.payload.text || '').startsWith('Valeu por me marcar')), 'menção no Story: agradecimento da automação 3');
  chamadas.length = 0;
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '886' }, recipient: { id: '178414' }, message: { mid: 'sr1', text: 'quero o mapa', reply_to: { story: { id: 'st1' } } } }] }] }));
  ok(msgsPara('886').some((c) => (c.corpo.message.attachment?.payload.text || '').startsWith('Oi! Aqui está')) && _interno.db.contatos['886'].tags.includes('origem_story'), 'resposta ao Story: Mapa da automação 2 + origem_story');
  // Boas-vindas com botão, sem repetir em 7 dias
  await req('POST', '/api/boas-vindas', { ...JSON.parse((await req('GET', '/api/estado', null, H)).body).boasVindas, ativa: true }, H);
  chamadas.length = 0;
  await envia(dmK('887', 'oi, tudo bem?'));
  const bv = msgsPara('887')[0];
  ok(bv && (bv.corpo.message.attachment?.payload.buttons || [])[0]?.title === 'Quero o Mapa', 'boas-vindas com o botão "Quero o Mapa"');
  chamadas.length = 0;
  await envia(dmK('887', 'alô?'));
  ok(!msgsPara('887').length, 'não manda boas-vindas de novo');
  await req('POST', '/api/boas-vindas', { mensagem: 'x', ativa: false }, H);
  _interno.usuarios.indice.ig['178414'] = donoAntigo178414;

  console.log('\n39) Desconectar Instagram, WhatsApp e Cakto (cada um e todos de uma vez)');
  const est0 = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  await req('POST', '/api/cakto', { segredo: 'chave-teste' }, H);
  ok(JSON.parse((await req('GET', '/api/estado', null, H)).body).cakto.temSegredo, 'Cakto ligada antes de desconectar');
  await req('POST', '/api/cakto', { desconectar: true }, H);
  const est1 = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(!est1.cakto.temSegredo && est1.cakto.tagCliente === est0.cakto.tagCliente, 'Cakto desconectada: chave apagada, ajustes continuam');
  const nAuto = est1.automacoes.length;
  // marca uma conta de Instagram falsa para cada espaço: só a de quem desconectou pode sumir
  const espacos = [...new Set([...Object.keys(_interno.usuarios.usuarios), ...Object.values(_interno.usuarios.indice.ig)])];
  for (const e of espacos) _interno.usuarios.indice.ig['T_' + e] = e;
  await req('POST', '/api/instagram/desconectar', {}, H);
  const sumiram = espacos.filter((e) => !_interno.usuarios.indice.ig['T_' + e]);
  for (const e of espacos) delete _interno.usuarios.indice.ig['T_' + e];
  const est2 = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(!est2.conta.conectada && !est2.conta.username && sumiram.length === 1 && est2.automacoes.length === nAuto, 'Instagram desconectado: sem token, avisos da Meta não vêm mais para cá, automações continuam');
  await req('POST', '/api/cakto', { segredo: 'chave-teste' }, H);
  const rz = await req('POST', '/api/zerar', { o: 'conexoes' }, H);
  const est3 = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(rz.status === 200 && !est3.cakto.temSegredo && !est3.conta.conectada && !est3.whatsapp?.conectado && est3.automacoes.length === nAuto, 'Zerar → Desconectar tudo: Instagram, WhatsApp e Cakto desconectados, automações continuam');

  console.log('\n40) Suporte: ver, editar e testar automações de um cliente');
  const cli40 = Object.values(_interno.usuarios.usuarios).find((u) => !u.admin);
  await req('POST', '/api/admin/instalar', { uid: cli40.id, automacoes: [{ nome: 'Captação GRUPO', gatilho: 'comentario', palavras: ['GRUPO'], postIds: ['P1'], soSeguidores: true, ativa: true, blocos: [{ id: 'b1', texto: 'Entra no grupo VIP', tag: 'lead', botoes: [{ titulo: 'Entrar', tipo: 'link', url: 'https://exemplo.com' }] }] }] }, H);
  const lista40 = JSON.parse((await req('GET', '/api/admin/automacoes?uid=' + cli40.id, null, H)).body).automacoes;
  const cap = lista40.find((x) => x.nome === 'Captação GRUPO');
  ok(cap && !cap.ativa, 'suporte vê as automações do cliente');
  const r40 = await req('POST', '/api/admin/automacao', { uid: cli40.id, automacao: { ...cap, palavras: ['MAPA'], ativa: true, blocos: [{ ...cap.blocos[0], texto: 'Mapa', tag: 'mapa-do-produto', lembrete: { horas: 23, texto: 'lembra' } }] } }, H);
  const ed = JSON.parse(r40.body);
  ok(r40.status === 200 && ed.id === cap.id && !ed.ativa && ed.soSeguidores && ed.blocos[0].tag === 'mapa-do-produto' && ed.blocos[0].lembrete.horas === 23, 'edita a mesma automação: mantém ligada/desligada e o resto da configuração');
  const sim = (texto) => req('POST', '/api/admin/simular', { uid: cli40.id, gatilho: 'comentario', texto }, H).then((r) => JSON.parse(r.body).dispararia.map((x) => x.nome));
  ok((await sim('Mapa')).includes('Captação GRUPO') && (await sim('mapa')).includes('Captação GRUPO') && !(await sim('GRUPO')).includes('Captação GRUPO'), 'testador: MAPA/mapa/Mapa disparam, GRUPO não');
  ok((await req('POST', '/api/admin/automacao', { uid: cli40.id, automacao: { id: 'naoexiste' } }, H)).status === 404, 'suporte não cria automação nova por aqui');
  const lig40 = JSON.parse((await req('POST', '/api/admin/automacao', { uid: cli40.id, automacao: ed, ligar: true }, H)).body);
  const semPedir40 = JSON.parse((await req('POST', '/api/admin/automacao', { uid: cli40.id, automacao: { ...lig40, ativa: false } }, H)).body);
  ok(lig40.ativa === true && semPedir40.ativa === true, 'suporte liga quando pedido, e sem pedir não muda');

  console.log('\n41) Depois do clique: esperar X minutos; lembrete de 5 minutos');
  await req('POST', '/api/automacoes', { nome: 'Teste espera', gatilho: 'dm', palavras: ['TESTEMAPA'], ativa: true, blocos: [
    { id: 'm1', texto: 'Seu Mapa', botoes: [{ titulo: 'Acessar o Mapa', tipo: 'link', url: 'https://mapa.com', depois: 'm2', espera: 15 }] },
    { id: 'm2', texto: 'Conseguiu fazer o Mapa?', botoes: [{ titulo: 'Sim', tipo: 'bloco', bloco: 'm3' }, { titulo: 'Não', tipo: 'bloco', bloco: 'm4' }], lembrete: { horas: 5 / 60, texto: 'Ainda está aí?' } },
    { id: 'm3', texto: 'Boa!' }, { id: 'm4', texto: 'Tenta de novo' }] }, H);
  const dono41 = [...new Set([...Object.keys(_interno.usuarios.usuarios), ...Object.values(_interno.usuarios.indice.ig)])].find((u) => _interno.comConta(u, () => _interno.db.automacoes.some((x) => x.nome === 'Teste espera')));
  const antes41 = _interno.usuarios.indice.ig['178414']; _interno.usuarios.indice.ig['178414'] = dono41;
  chamadas.length = 0;
  await envia(JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: '890' }, recipient: { id: '178414' }, message: { mid: 'e1', text: 'testemapa' } }] }] }));
  const link41 = msgsPara('890').at(-1)?.corpo.message.attachment?.payload.buttons[0].url;
  chamadas.length = 0;
  const r41 = await req('GET', new URL(link41).pathname, null, {}); await espera(2000);
  const fila41 = _interno.comConta(dono41, () => (_interno.db.aposClique || []).find((g) => g.c === '890'));
  ok(r41.status === 302 && !msgsPara('890').length && fila41 && Math.abs(fila41.quando - Date.now() - 15 * 60e3) < 10e3, 'clicou: não manda na hora, marca para daqui a 15 minutos');
  fila41.quando = Date.now() - 1;
  await _interno.cuidarDosLembretes();
  const per41 = msgsPara('890').at(-1)?.corpo.message.attachment?.payload;
  ok(per41?.text === 'Conseguiu fazer o Mapa?' && per41.buttons.length === 2, 'depois dos 15 minutos pergunta se conseguiu, com Sim e Não');
  const lem41 = _interno.comConta(dono41, () => _interno.db.lembretes.find((l) => l.c === '890'));
  ok(lem41 && Math.abs(lem41.quando - Date.now() - 5 * 60e3) < 10e3, 'lembrete marcado para 5 minutos');
  lem41.quando = Date.now() - 1; chamadas.length = 0;
  await _interno.cuidarDosLembretes();
  const ai41 = msgsPara('890').at(-1)?.corpo.message.attachment?.payload;
  ok(ai41?.text === 'Ainda está aí?' && ai41.buttons.length === 2, '"Ainda está aí?" vai com os botões Sim e Não');
  _interno.usuarios.indice.ig['178414'] = antes41;

  console.log('\n42) Limpar vendas (testes da Cakto) sem desligar a Cakto');
  await req('POST', '/api/cakto', { segredo: 'chave42' }, H);
  const est42 = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  const caktoUrl42 = new URL(est42.cakto.url).pathname;
  await req('POST', caktoUrl42, { secret: 'chave42', event: 'purchase_approved', data: { id: 'v42', amount: 90, customer: { email: 'teste42@exemplo.com' }, product: { name: 'Teste' } } }, {});
  ok(JSON.parse((await req('GET', '/api/estado', null, H)).body).cakto.vendas.length > 0, 'venda de teste registrada');
  const rz42 = await req('POST', '/api/zerar', { o: 'vendas' }, H);
  const depois42 = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(rz42.status === 200 && depois42.cakto.vendas.length === 0 && depois42.cakto.temSegredo, 'Limpar vendas: lista vazia e a Cakto continua ligada');

  console.log('\n44) Pastas: a automação guarda a pasta');
  const r44 = await req('POST', '/api/automacoes', { nome: '9 · Teste pasta', pasta: '  Mapa do Produto  ', gatilho: 'dm', palavras: ['PASTA44'], ativa: false }, H);
  const a44 = JSON.parse(r44.body);
  ok(a44.pasta === 'Mapa do Produto', 'pasta salva (sem espaços sobrando)');
  const r44b = await req('POST', '/api/automacoes', { ...a44, nome: '9 · Teste pasta (cópia)', id: undefined, disparos: 0 }, H);
  ok(JSON.parse(r44b.body).pasta === 'Mapa do Produto' && JSON.parse(r44b.body).id !== a44.id, 'cópia fica na mesma pasta, com outro id');
  console.log('\n43) Conversas: fotos e mensagens de outros robôs aparecem legíveis');
  const { descreverAnexos } = _interno;
  ok(descreverAnexos([{ type: 'image', payload: { url: 'x' } }]) === '📷 Foto' && descreverAnexos([{ type: 'audio' }]) === '🎤 Áudio', 'foto e áudio com nome');
  ok(descreverAnexos([{ type: 'template', payload: { generic: { elements: [{ title: 'Seu guia', subtitle: 'Toque abaixo', buttons: [{ title: 'Abrir' }] }] } } }]) === '🧩 Seu guia\nToque abaixo\n[Abrir]', 'mensagem com botões de outro robô mostra o texto e os botões');
  ok(descreverAnexos([{ type: 'qualquer' }]) === '📎 Anexo', 'anexo desconhecido vira "Anexo"');

  console.log('\n45) Pastas: criar vazia, não repetir, renomear levando as automações, excluir só vazia');
  const P = (corpo) => req('POST', '/api/pastas', corpo, H).then((r) => ({ status: r.status, ...JSON.parse(r.body) }));
  let r45 = await P({ acao: 'criar', nome: 'Aula Grátis' });
  ok(r45.status === 200 && r45.pastas.includes('Aula Grátis'), 'cria pasta vazia');
  ok((await P({ acao: 'criar', nome: 'aula grátis' })).status === 400, 'não deixa criar pasta com nome repetido');
  await req('POST', '/api/automacoes', { nome: '1 · Aula', pasta: 'Aula Grátis', gatilho: 'dm', palavras: ['AULA45'], ativa: false }, H);
  r45 = await P({ acao: 'renomear', nome: 'Aula Grátis', novo: 'Aula Ao Vivo' });
  const est45 = JSON.parse((await req('GET', '/api/estado', null, H)).body);
  ok(r45.status === 200 && est45.pastas.includes('Aula Ao Vivo') && !est45.pastas.includes('Aula Grátis') && est45.automacoes.find((a) => a.nome === '1 · Aula').pasta === 'Aula Ao Vivo', 'renomear leva as automações junto');
  ok((await P({ acao: 'excluir', nome: 'Aula Ao Vivo' })).status === 400, 'não exclui pasta que tem automação');
  await P({ acao: 'criar', nome: 'Vazia 45' });
  ok(!(await P({ acao: 'excluir', nome: 'Vazia 45' })).pastas.includes('Vazia 45'), 'exclui pasta vazia');

  console.log('\n46) Iscas: primeira palavra, não repetir em 7 dias, resposta digitada e mensagem horas depois');
  const bg = (txt) => _interno.bateGatilho({ palavras: ['VALIDAÇÃO', 'valida'], primeiraPalavra: true }, txt);
  ok(bg('VALIDAÇÃO') && bg('validacao 🙏') && bg('Valida!') && bg('  validação, quero'), 'dispara quando a palavra é a primeira (sem acento, com emoji e pontuação)');
  ok(!bg('quero validação') && !bg('esse mapa ficou bom') && !bg('validacoes'), 'não dispara se a palavra não for a primeira');
  await req('POST', '/api/automacoes', { nome: 'Isca teste', gatilho: 'dm', palavras: ['ISCA46'], primeiraPalavra: true, naoRepetirDias: 7, ativa: true, blocos: [
    { id: 'c1', texto: 'Você já me segue?', botoes: [{ titulo: 'Já sigo', tipo: 'bloco', bloco: 'c2' }], textoSegue: 'c2' },
    { id: 'c2', texto: 'Aqui está: https://exemplo.com', seguir: 'c3', tag: 'isca-teste' },
    { id: 'c3', texto: 'Pergunta da isca', seguir: 'c4', seguirHoras: 3 },
    { id: 'c4', texto: 'Conseguiu abrir?' }] }, H);
  const dono46 = [...new Set([...Object.keys(_interno.usuarios.usuarios), ...Object.values(_interno.usuarios.indice.ig)])].find((u) => _interno.comConta(u, () => _interno.db.automacoes.some((x) => x.nome === 'Isca teste')));
  const antes46 = _interno.usuarios.indice.ig['178414']; _interno.usuarios.indice.ig['178414'] = dono46;
  const dm46 = (id, text) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id }, recipient: { id: '178414' }, message: { mid: 'i' + Math.random(), text } }] }] });
  chamadas.length = 0;
  await envia(dm46('895', 'isca46 por favor'));
  ok((msgsPara('895').at(-1)?.corpo.message.attachment?.payload.text || '') === 'Você já me segue?', 'manda a confirmação com botão');
  chamadas.length = 0;
  await envia(dm46('895', 'sim, já sigo'));
  await espera(4000);
  const textos46 = msgsPara('895').map((c) => c.corpo.message.text || c.corpo.message.attachment?.payload.text);
  ok(textos46.includes('Aqui está: https://exemplo.com') && textos46.includes('Pergunta da isca') && !textos46.includes('Conseguiu abrir?'), 'digitar vale como confirmação: entrega e pergunta, sem a mensagem das horas');
  const fila46 = _interno.comConta(dono46, () => (_interno.db.aposClique || []).find((g) => g.c === '895'));
  ok(fila46 && Math.abs(fila46.quando - Date.now() - 3 * 3600e3) < 60e3 && _interno.comConta(dono46, () => _interno.db.contatos['895'].tags.includes('isca-teste')), 'a mensagem 4 fica marcada para 3 horas depois, e a etiqueta entra');
  fila46.quando = Date.now() - 1; chamadas.length = 0;
  await _interno.cuidarDosLembretes();
  ok(msgsPara('895').some((c) => (c.corpo.message.text || c.corpo.message.attachment?.payload.text) === 'Conseguiu abrir?'), 'depois das horas, chega a mensagem 4');
  chamadas.length = 0;
  await envia(dm46('895', 'ISCA46'));
  ok(!msgsPara('895').length, 'a mesma pessoa não recebe de novo dentro de 7 dias');
  _interno.usuarios.indice.ig['178414'] = antes46;

  console.log('\n47) As 8 iscas como estão na conta: comentário → confirmação → entrega → pergunta → 3 horas depois');
  const pacoteIscas = JSON.parse(fs.readFileSync(path.join(__dirname, 'pacote-iscas.json'), 'utf8'));
  const pac47 = { ...pacoteIscas, automacoes: pacoteIscas.automacoes.map((x) => ({ ...x, ativa: true })) };
  await req('POST', '/api/admin/instalar', { ...pac47, uid: undefined }, H).catch(() => {});
  const dono47 = [...new Set([...Object.keys(_interno.usuarios.usuarios), ...Object.values(_interno.usuarios.indice.ig)])].find((u) => _interno.comConta(u, () => _interno.db.automacoes.length >= 0 && u === Object.values(_interno.usuarios.indice.ig)[0]));
  // instala direto no espaço da conta 178414, ligadas, e desliga as outras automações para não interferirem
  const conta47 = _interno.usuarios.indice.ig['178414'];
  _interno.comConta(conta47, () => { for (const x of _interno.db.automacoes) x.ativa = false; for (const x of pac47.automacoes) _interno.db.automacoes.push(_interno.limparAutomacao({ ...x, id: undefined })); });
  const com47 = (cid, from, text) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', changes: [{ field: 'comments', value: { from: { id: from, username: 'u' + from }, comment_id: cid, text, media: { id: 'M47', media_product_type: 'REELS' } } }] }] });
  const toque47 = (from, payload, title) => JSON.stringify({ object: 'instagram', entry: [{ id: '178414', messaging: [{ sender: { id: from }, recipient: { id: '178414' }, postback: { mid: 'p' + Math.random(), title, payload } }] }] });
  const txt47 = (c) => c.corpo?.message?.text || c.corpo?.message?.attachment?.payload?.text || '';
  const iscas47 = [['MAPA', 'mapa 🙏', 'mapa'], ['TEMA', 'Tema!', 'tema'], ['VALIDAÇÃO', 'validacao', 'validacao'], ['ESTRUTURA', 'ESTRUTURA', 'estrutura'], ['HUMANO', 'humano', 'humano'], ['PREÇO', 'preço', 'preco'], ['OFERTA', 'Oferta', 'oferta'], ['ZAP', 'zap', 'zap']];
  let n47 = 0;
  for (const [P, comentado, slug] of iscas47) {
    const pessoa = String(9100 + n47++);
    chamadas.length = 0;
    await envia(com47('C47' + slug, pessoa, comentado));
    const publica = chamadas.find((c) => c.p.includes('/replies'));
    const priv = chamadas.find((c) => c.corpo?.recipient?.comment_id === 'C47' + slug);
    const bts = priv?.corpo.message.attachment?.payload.buttons || [];
    const okConf = priv && txt47(priv).startsWith(`Oi! Vi que você comentou ${P}.`) && bts.map((b) => b.title).join('|') === 'Já sigo, manda aí|Vou seguir agora';
    chamadas.length = 0;
    await envia(toque47(pessoa, bts[0]?.payload, bts[0]?.title)); await espera(2500);
    const msgs = msgsPara(pessoa);
    const entrega = msgs.find((c) => txt47(c).startsWith(`Aqui está seu ${P}`));
    const linkEnt = (entrega?.corpo.message.attachment?.payload.buttons || []).find((b) => b.title === 'Liberar agora');
    const okEntrega = entrega && _interno.comConta(conta47, () => destinoReal(linkEnt?.url)) === `https://headrodri.com.br/iscas?isca=${slug}`;
    const tagConfig = pac47.automacoes.find((a) => a.blocos.some((b) => b.tag === 'isca-' + slug));
    ok(!!publica && okConf && okEntrega && !!tagConfig, `${P}: resposta pública, confirmação com 2 botões, entrega com o link certo e etiqueta isca-${slug}`);
  }
  // a pergunta da isca vem logo depois da entrega, mesmo sem clicar no link
  const pZap = String(9100 + 7);
  ok(msgsPara(pZap).some((c) => txt47(c).startsWith('Você já tem umas 10 pessoas em mente pra abordar? Ah, e o ZAP é só uma das etapas.')), 'logo depois da entrega chega a pergunta da isca (sem precisar clicar)');
  const fila47 = _interno.comConta(conta47, () => (_interno.db.aposClique || []).find((g) => g.c === pZap));
  ok(fila47 && Math.abs(fila47.quando - Date.now() - 3 * 3600e3) < 60e3, 'a mensagem 4 fica marcada para 3 horas depois');
  fila47.quando = Date.now() - 1; chamadas.length = 0;
  await _interno.cuidarDosLembretes();
  ok(msgsPara(pZap).some((c) => txt47(c).startsWith('Conseguiu abrir o ZAP?')), 'chega a mensagem 4 (com o bônus até 13/12)');
  // "Vou seguir agora" → "Segui, pode mandar" → entrega
  chamadas.length = 0;
  await envia(com47('C47b', '9200', 'MAPA'));
  const b47 = chamadas.find((c) => c.corpo?.recipient?.comment_id === 'C47b').corpo.message.attachment.payload.buttons;
  chamadas.length = 0;
  await envia(toque47('9200', b47[1].payload, b47[1].title));
  const segue = msgsPara('9200').find((c) => txt47(c).startsWith('Boa! Segue lá'));
  const bSeg = segue?.corpo.message.attachment.payload.buttons[0];
  chamadas.length = 0;
  await envia(toque47('9200', bSeg.payload, bSeg.title)); await espera(1200);
  ok(bSeg.title === 'Segui, pode mandar' && msgsPara('9200').some((c) => txt47(c).startsWith('Aqui está seu MAPA')), '"Vou seguir agora" → "Segui, pode mandar" → entrega');
  // regras de disparo e repetição
  chamadas.length = 0;
  await envia(com47('C47c', '9300', 'esse mapa ficou bom'));
  await envia(com47('C47d', '9301', 'qual o preço?'));
  ok(!chamadas.some((c) => c.p.endsWith('/messages') || c.p.includes('/replies')), '"esse mapa ficou bom" e "qual o preço?" não disparam');
  chamadas.length = 0;
  await envia(com47('C47e', '9100', 'MAPA de novo'));
  ok(!chamadas.some((c) => c.p.endsWith('/messages')), 'a mesma pessoa comentando MAPA de novo não recebe de novo (7 dias)');
  chamadas.length = 0;
  await envia(com47('C47f', '9100', 'ZAP'));
  ok(chamadas.some((c) => c.corpo?.recipient?.comment_id === 'C47f'), 'a mesma pessoa pedindo outra isca (ZAP) recebe normalmente');
  // a mensagem de confirmação/entrega nunca cita outra isca
  const todas47 = Object.keys(_interno.comConta(conta47, () => _interno.db.contatos)).filter((id) => id.startsWith('9')).flatMap((id) => msgsPara(id)).map(txt47);
  ok(pac47.automacoes.every((a) => { const outras = iscas47.map((x) => x[0]).filter((x) => !a.nome.includes(x)); return a.blocos.every((b) => outras.every((o) => !b.texto.includes(' ' + o + ' ') && !b.texto.includes(' ' + o + '?') && !b.texto.includes(' ' + o + '.'))); }), 'nenhuma mensagem de uma isca cita outra isca');
  _interno.comConta(conta47, () => { _interno.db.automacoes = _interno.db.automacoes.filter((x) => !/Isca /.test(x.nome)); });

  console.log('\n48) Tela de iscas: cadastrar, criar a automação, página pública, modelo único, excluir');
  const est48 = JSON.parse((await req('GET', '/api/iscas', null, H)).body);
  const conta48 = est48.conta;
  let r48 = await req('POST', '/api/iscas', { nome: 'aula', palavras: 'AULA, aulinha', desc: 'A aula da oferta.', link: 'https://exemplo.notion.site/aula', pergunta: 'Você já tem oferta?' }, H);
  let i48 = JSON.parse(r48.body);
  ok(r48.status === 200 && i48.isca.slug === 'aula' && i48.isca.ativa, 'cadastra a isca e já liga');
  const a48 = JSON.parse((await req('GET', '/api/estado', null, H)).body).automacoes.find((x) => x.id === i48.isca.automacaoId);
  ok(a48 && a48.ativa && a48.primeiraPalavra && a48.naoRepetirDias === 7 && a48.palavras.includes('aulinha') && a48.blocos[2].botoes[0].url.endsWith('/iscas?isca=aula') && a48.blocos[2].tag === 'isca-aula' && a48.blocos[3].texto.startsWith('Você já tem oferta?\n\nAh, e o aula') && a48.blocos[3].seguirHoras === 3 && Math.abs(a48.blocos[2].seguirHoras - 2 / 60) < 1e-9 && a48.blocos[3].botoes[0].url === 'https://headrodri.com.br/produto-lucrativo' && a48.blocos[2].botoes[0].titulo === 'PEGAR O MATERIAL', 'cria a automação com o fluxo padrão');
  ok(a48.blocos[0].texto.includes('comentou aula') || a48.blocos[0].texto.includes('comentou AULA'), 'a mensagem 1 usa o nome da isca');
  const pub48 = await req('GET', `/api/publico/iscas/${conta48}?isca=aula`, null, {});
  ok(pub48.status === 200 && JSON.parse(pub48.body).link === 'https://exemplo.notion.site/aula', 'a página pública encontra a isca');
  ok((await req('GET', `/api/publico/iscas/${conta48}?isca=naoexiste`, null, {})).status === 404, 'isca que não existe: 404');
  ok((await req('POST', '/api/iscas', { nome: 'OUTRA', palavras: 'aulinha', link: 'https://x.com' }, H)).status === 400, 'não deixa repetir palavra de outra isca');
  ok((await req('POST', '/api/iscas', { nome: 'SEMLINK', palavras: 'semlink', link: 'notion' }, H)).status === 400, 'exige link https');
  await req('POST', '/api/iscas/modelo', { modelo: { ...est48.modelo, msg4: '' } }, H);
  const a48b = JSON.parse((await req('GET', '/api/estado', null, H)).body).automacoes.find((x) => x.id === i48.isca.automacaoId);
  ok(a48b.blocos.length === 4 && !a48b.blocos[3].seguir, 'modelo sem mensagem 4: todas as iscas atualizam');
  await req('POST', '/api/iscas', { ...i48.isca, slugOriginal: 'aula', ativa: false }, H);
  ok((await req('GET', `/api/publico/iscas/${conta48}?isca=aula`, null, {})).status === 404 && !JSON.parse((await req('GET', '/api/estado', null, H)).body).automacoes.find((x) => x.id === i48.isca.automacaoId).ativa, 'desligar a isca desliga a automação e a página');
  await req('DELETE', '/api/iscas/aula', null, H);
  ok(!JSON.parse((await req('GET', '/api/estado', null, H)).body).automacoes.some((x) => x.id === i48.isca.automacaoId), 'excluir a isca apaga a automação');
  await req('POST', '/api/iscas/modelo', { padrao: true }, H);

  await espera(500); // deixa o sistema terminar de salvar
  servidor.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nAlgum teste falhou.' : '\nTodos os testes passaram.');
});
