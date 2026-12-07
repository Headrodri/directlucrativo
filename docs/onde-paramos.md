# Onde paramos (atualizado em 07/12/2026)

## Lançamento do Produto Lucrativo: estado CERTO (07/12/2026)
Conta: cnttrodrigocruz (@head_rodri, Business). Carrinho: 15/12 20h até 18/12 23h59 (Bahia).

**Site (Netlify, já no ar; não precisa subir de novo)**
- Início: https://produtolucrativo.netlify.app
- Lista de espera (cadastro → planilha → abre o Mapa): https://produtolucrativo.netlify.app/lista-de-espera
- Mapa (15 perguntas + prompt + comunidade): https://produtolucrativo.netlify.app/mapa
- Vendas (checkout Cakto https://pay.cakto.com.br/3ck9o39_1053486): https://produtolucrativo.netlify.app/produto-lucrativo
- /obrigado existe, mas o caminho normal não passa mais por ela.
- Comunidade (WhatsApp): https://chat.whatsapp.com/FLBD84uKXpvIlHU1VbiHrk
- Cópia das páginas (igual ao Netlify, rodapé sem @): artifact "Páginas do lançamento".

**Automações (palavra-chave: MAPA; novas palavras vão em todas as do Mapa)**
- Lançamento - grupo: comentário em todos os posts, só seguidores. LIGADA.
- 2 · Resposta ao Story: LIGADA. 5 · Direct: LIGADA. 4 · Live: LIGADA (perfil precisa de 1.000 seguidores para fazer Live; nunca testada ao vivo).
- 3 · Menção no Story: pronta, desligada.
- Conversa de todas: pede e-mail → Mapa (link da lista de espera com utm_campaign=mapa, lembrete 23h) → 15 min depois do clique "Conseguiu fazer o Mapa?" [Sim/Ainda não] (lembrete 5 min "ainda está aí?") → Sim: comunidade / Não: Mapa de novo.
- 7a/7b/7c Carrinho aberto: desligadas; só funcionam de 15/12 20h a 18/12 23h59. Ligar antes do dia 15.
- Variável usada: LINK_VENDAS = página de vendas com utm_campaign=carrinho.
- Cakto do Produto Lucrativo: ligada na conta, etiqueta "comprador" (casa a venda pelo e-mail pedido no direct).

**Esperando a Meta:** verificação da empresa (em análise) e acesso avançado (ainda "Pronto para teste").

**Ferramentas de suporte (administrador):** /api/admin/automacoes (ver), /api/admin/automacao (editar existente, não liga/desliga), /api/admin/simular (testar palavra), /api/admin/instalar (variáveis e automações novas).

## Planos e cobrança (06/12/2026)
- Essencial R$ 47/mês (era 37; link novo da Cakto pendente), Pro R$ 67/mês (anual R$ 53,60/mês), Business R$ 97/mês (anual R$ 77,60/mês).
- Links da Cakto (deduzidos pela ordem da mensagem; CONFERIR clicando em cada botão do site):
  - 53gmfp7 = Essencial mensal
  - 32bbefx = Pro mensal
  - ycbifhe = Pro anual
  - 3f64t2v_1416570 = Business mensal
  - veoj6m2 = Business anual
- Conta nova: 45 dias GRÁTIS no Essencial. No site NÃO aparece o prazo (só "comece sem cartão"); dentro do app aparece como presente no Início. Meu perfil mostra os dias que faltam e, no fim, "Seu plano gratuito acabou". Depois, o painel mostra a tela de planos e o robô para até assinar.
  - Contas que já existiam ganharam 45 dias a partir de 06/12.
- Limites (modelo do concorrente Influencimax): contatos ILIMITADOS; automações ligadas: Essencial 3, Pro 15, Business ilimitado. Administrador sem limite.
- Links da Cakto CONFERIDOS em 06/12 (abrindo cada checkout): todos certos. A Cakto cobra R$ 0,99 de taxa do comprador.
- Prova social só com dados reais: números do sistema aparecem no site a partir de 1.000 directs; depoimentos vêm de Ajustes → Conte sua experiência e o administrador aprova em Ajustes → Clientes e depoimentos.
- Plano libera sozinho quando a venda chega na Cakto da conta do ADMINISTRADOR:
  - Falta o Rodrigo criar na Cakto um webhook para /cakto/u_admin, com os 5 produtos.
  - E colar a chave em adm@ → Ajustes → Vendas (Cakto).
  - O plano é encontrado pelo e-mail da compra. Quem compra antes de criar a conta recebe o plano ao criar.

## Resumo de 05/12/2026 (leia primeiro)

**Contas no painel**
- Administrador: `adm@headrodri.com.br`. Acesso de emergência: esse e-mail + a `PAINEL_SENHA` da Railway (variável `ADMIN_EMAIL`).
- Uso normal: `cnttrodrigocruz@gmail.com` (plano Business, Instagram @head_rodri conectado).

**No ar hoje**
- `/entrar`: tela escura só de login (abre em aba nova pelo site, vira ícone de app no celular), com link "Não possuo conta".
- `/criar-conta`: página separada de cadastro (botão "Começar grátis" do site).
- Painel com cara de aplicativo no celular (menu embaixo, título grande, contatos em cartões, editor em tela cheia).
- Editor em etapas: até 3 posts por automação, palavras-chave em caixinhas, 3 respostas no comentário alternando.
- Ajustes → Link "Me chame no WhatsApp" (gerador de link wa.me).
- **Pacote A, fluxos:**
  - conversa em blocos;
  - botões que levam a outro bloco ou abrem link (com "depois do clique");
  - blocos de pedir e-mail/WhatsApp;
  - lembretes até 23h, respeitando a janela de 24h da Meta;
  - modelo pronto "Presente → pergunta → grupo VIP".
- Fluxos e lembretes liberados em todos os planos. As regras de plano ficam para depois, quando o Rodrigo decidir.

**Pausado**
- **WhatsApp**, esperando a verificação da empresa na Meta. Enquanto ela está em análise, o portfólio **rodri_headmkt** fica travado para edição.
  - Faltam: perfil da empresa completo, forma de pagamento, webhook do WhatsApp (URL /webhook, campo messages) e inscrever a conta no app.
  - O conector "WhatsApp Meta" (MCP) está ligado no Claude e ajuda nisso.
  - Número de teste: +1 555-183-5315. O "Olá, Mundo" não foi entregue para +55 71 98447-3342, provavelmente pelo perfil incompleto.
  - Há um número real já registrado na API: **+55 71 9724-9266 ("Rodri")**. Confirmar com o Rodrigo se pode ser usado.
- **Cakto automática:** pausada. Fica no Pacote C.

**Próximos pacotes (plano combinado)**
- **B:** caixa de conversas, botão "pausar o robô" por contato e ficha do contato.
- **C:** venda integrada com a Cakto:
  - quem compra recebe a etiqueta de cliente;
  - quem abandona o checkout recebe um lembrete.
  - Detalhes da Cakto: o corpo do aviso traz `secret`, `event` e `data`; os eventos são purchase_approved, refund, chargeback, subscription_canceled e checkout_abandonment. Conferir com um aviso real.
- **D:** funil de resultados por post e mais modelos prontos.
- **Pendências pequenas:** "Esqueci a senha" (precisa de serviço de e-mail) e página de Termos de uso (precisa do texto aprovado pelo Rodrigo).

## Links

| O quê | Link |
|---|---|
| Painel do Direct Lucrativo | https://directlucrativo-production.up.railway.app |
| Kit de marca | https://directlucrativo-production.up.railway.app/marca |
| Página de vendas | https://directlucrativo-production.up.railway.app/vendas |
| Política de privacidade | https://directlucrativo-production.up.railway.app/politica-de-privacidade |
| Ícone 1024 px (para a Meta) | https://directlucrativo-production.up.railway.app/marca/icone-1024.png |
| Variáveis na Railway | https://railway.com/project/a3d7db8a-c7b5-4017-ac9d-3992854f4da9/service/c5225e46-5f22-4d98-acad-30568e8aca8c/variables?environmentId=824097f1-0c78-454a-b5a5-26e50dcedde4 |
| App na Meta (painel) | https://developers.facebook.com/apps/29753606554324376/ |
| App na Meta: Configurações → Básico | https://developers.facebook.com/apps/29753606554324376/settings/basic/ |
| App na Meta: Funções (testadores) | https://developers.facebook.com/apps/29753606554324376/roles/roles/ |
| Aceitar convite de testador (no computador) | https://www.instagram.com/accounts/manage_access/ (Configurações → Apps e sites → Convites para testador) |
| Repositório no GitHub | https://github.com/Headrodri/directlucrativo |

## Endereços que a Meta pede

- **URL de callback do webhook:** `https://directlucrativo-production.up.railway.app/webhook`
- **Token de verificação:** a frase do `VERIFY_TOKEN` (copie da Railway, nunca cole no chat)
- **URL de redirecionamento do login:** `https://directlucrativo-production.up.railway.app/conectar/retorno`

## Entradas para colar no Registro.br (depois que a transição terminar)

Registro.br → headrodri.com.br → Configurar zona DNS → Nova entrada (uma de cada vez) → Salvar alterações.

| Tipo | Nome | Dados | Para quê |
|---|---|---|---|
| TXT | (vazio) | `facebook-domain-verification=...` | Verificação do domínio na Meta (já salvo) |
| CNAME | `direct` | `kyyoyp2w.up.railway.app` | Painel em direct.headrodri.com.br |
| TXT | `_railway-verify.direct` | `railway-verify=a2bcdec1cb2ef888906b1bc6d0620084e7b3bc3cd7ad83ebfd110f0ea40ac068` | Prova para a Railway de que o domínio é seu |

O endereço da Railway (directlucrativo-production.up.railway.app) continua funcionando. Webhook e login da Meta só mudam de endereço depois, com calma.

## Já feito

- Servidor no ar na Railway, com volume `/data` e identidade visual NDL.
- App **Direct Lucrativo** criado na Meta, no modelo **login unificado** (ID do app 29753606554324376, configuração 1702400627943112).
- Variáveis na Railway: `VERIFY_TOKEN`, `PAINEL_SENHA`, `DATA_DIR`, `APP_SECRET`, `META_APP_ID`, `META_CONFIG_ID`.
- Webhook verificado na etapa "3. Configurar webhooks" do login unificado.
- Conta **@head_rodri** conectada pelo painel (Ajustes → Conectar com Facebook / Instagram). Token válido, não vence.

## Agora (em andamento)

- **Configurações do app → Básico:** preenchido (categoria Mensagens, política de privacidade, exclusão de dados, ícone).
- **Publicar o app:** a página https://developers.facebook.com/apps/29753606554324376/go_live/ mostra "Verificação da empresa: Não verificado" e dois casos de uso de anúncios que o sistema não usa. Botão Publicar ainda cinza.
- **Verificação da empresa** (portfólio rodri_headmkt, "Qualificada para verificação"):
  1. Rodrigo vai conferir a **situação cadastral** do CNPJ antigo da agência na Receita (precisa estar ATIVA): https://solucoes.receita.fazenda.gov.br/servicos/cnpjreva/cnpjreva_solicitacao.asp
  2. Confirmar o domínio comprado (headrodri.com.br?). Ele pode servir para site e e-mail da verificação e, depois, para o endereço do painel.
  3. Só então iniciar a verificação em https://business.facebook.com/latest/settings/security_center
- **Feito:** opção "Só entregar para quem me segue" no editor de automação.
- **Domínio headrodri.com.br:** ✅ verificado na Meta (04/12).
- **Verificação da empresa** (Imind Agência de Marketing Ltda): ✅ enviada em 04/12. A Meta diz que leva cerca de 2 dias úteis. Depois de aprovada, voltar em https://developers.facebook.com/apps/29753606554324376/go_live/ para publicar o app.
- **Próximos (aprovados):** site principal em headrodri.com.br (falta: nome no site, frase, contato, se pode mostrar razão social/CNPJ) e painel em direct.headrodri.com.br. Tudo continua hospedado na Railway.
- **Novidades já no ar:** Lives, resposta a menções e origem por link ig.me.

## Evolução do produto (plano combinado em 05/12)

1. ✅ **Pacote 1 (Instagram):** métricas de clique, próximo post, quebra-gelos e menu fixo, links ig.me, integrações (webhook).
2. **Fundação multicanal** (preparar para vários canais e, depois, vários clientes).
3. **Facebook Messenger.**
4. **WhatsApp** (precisa de um número dedicado, modelos aprovados e tem custo por conversa).
5. **Pacote 2:** conversas com etapas (fluxos com botões, condições, espera, lembrete em 24h, campos personalizados).
6. **Pacote 3:** respostas com IA e caixa de entrada.
7. **Status de parceiro:** Provedor de Tecnologia (Tech Provider) da Meta para WhatsApp e contas de clientes; depois, Meta Business Partner.

## Contas de clientes e planos (publicado em 05/12)

- Login em https://directlucrativo-production.up.railway.app/entrar (criar conta / entrar com e-mail e senha). Facebook, Google e "Esqueci a senha" aparecem como "em breve".
- O Rodrigo é o administrador: entra com a PAINEL_SENHA até criar e-mail e senha em Ajustes → Minha conta.
- Planos: Grátis (Essencial), Pro, Business. Troca manual em Ajustes → Clientes (administrador).
- Faltam: Cakto liberando o plano sozinha (aviso de venda/cancelamento), entrar com Facebook e Google, recuperação de senha por e-mail, Termos de uso.

## Próximos passos

1. Webhook: campos assinados (comments, live_comments, mentions, messages, messaging_postbacks, messaging_referral). Conferir se **live_comments** ficou "Assinado".
2. Preencher **Configurações do app → Básico**:
   - Domínios do aplicativo: `directlucrativo-production.up.railway.app`
   - URL da Política de Privacidade: `https://directlucrativo-production.up.railway.app/politica-de-privacidade`
   - Exclusão de dados: **URL de instruções**, com o mesmo endereço
   - Categoria: Empresas e páginas (ou a mais parecida)
   - Ícone: o arquivo de 1024 px do link acima
   - Clicar em **Salvar alterações**
3. **Publicar o app** (no topo do painel da Meta: Desenvolvimento → Publicado). Sem aprovação, só funciona para quem tem função no app.
4. Cadastrar uma **segunda conta do Instagram** como **Testador do Instagram** e aceitar o convite.
5. Testar: criar no painel uma automação de **direct** com a palavra `teste` e mandar "teste" da segunda conta para a @head_rodri.
6. **Passo 3 (aprovação da Meta):** seguir [`aprovacao-da-meta.md`](aprovacao-da-meta.md). Antes, tirar da configuração as permissões que não usamos (`ads_management`, `ads_read`, `instagram_content_publish`).

## Pendências fora da Meta

- Revogar o token do GitHub colado no chat no início: https://github.com/settings/personal-access-tokens
- Página de vendas: ✅ no ar em https://directlucrativo-production.up.railway.app/vendas, com "Planos" no menu. Pagamento pela **Cakto**: Essencial (30 dias grátis, depois R$ 37) → https://pay.cakto.com.br/53gmfp7 · Pro (R$ 67) → https://pay.cakto.com.br/32bbefx · Business (R$ 97) → https://pay.cakto.com.br/3f64t2v_1416570. Falta: liberar o acesso de quem paga (manual por enquanto; automático junto com as contas de clientes, via aviso da Cakto).
