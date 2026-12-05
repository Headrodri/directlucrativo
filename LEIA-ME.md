# Direct Lucrativo: guia de instalação

![Direct Lucrativo](public/marca/logo-claro.png)

Um produto **NDL · Negócio Digital Lucrativo**.

Automação do Instagram para a sua conta, sem mensalidade de ferramenta. Você paga só a hospedagem (cerca de US$ 5 por mês).

## O que ele faz

| Função | Como funciona |
|---|---|
| **Comentário vira direct** | A pessoa comenta "QUERO" no Reels e recebe o link no direct. Dá para escolher o post ou deixar valendo para todos. |
| **Resposta pública no comentário** | Responde o comentário sorteando uma frase de uma lista, para não parecer robô. |
| **Palavra-chave no direct** | A pessoa manda "ebook" no direct e recebe a resposta. |
| **Story** | Responde quem reagiu ou respondeu ao seu Story com uma palavra-chave, ou quem te mencionou. |
| **Botão com link** | A mensagem vai com um botão clicável. Se a Meta recusar o botão, o link segue no texto. |
| **Coleta de e-mail ou WhatsApp** | Pede o dado antes de mandar o link, confere se está certo e salva no contato. |
| **Etiquetas** | Marca quem passou por cada automação (ex: `produto-lucrativo`). |
| **Contatos + planilha** | Lista de todo mundo que interagiu, com exportação em CSV (abre no Excel ou no Google Sheets). |
| **Disparo em massa** | Manda uma mensagem para quem falou com você nas últimas 24h, com filtro por etiqueta. |
| **Boas-vindas** | Resposta automática na primeira mensagem de alguém. |
| **Histórico e testador** | Mostra o que foi disparado e os erros, e testa se uma palavra-chave funciona antes de postar. |
| **Contas de clientes** | Cada pessoa cria a conta em `/entrar` (e-mail e senha) e tem os próprios dados, Instagram e WhatsApp, separados dos outros. Os avisos da Meta vão para o dono da conta. |
| **Planos** | Grátis (Essencial): comentário → direct, palavra no direct, resposta pública, botão com link, boas-vindas. Pro: + coleta, Story, menções, Lives, etiquetas, planilha, métricas, só seguidores, próximo post, perguntas/menu do direct, links com código. Business: + WhatsApp, mensagem em massa, integrações. O que o plano não libera aparece com cadeado no painel e é recusado pelo servidor. |
| **Administrador** | A conta que já existia vira a do administrador (tudo liberado). Em Ajustes → Clientes, ele vê os clientes e troca o plano de cada um. Em Ajustes → Minha conta, cria o próprio e-mail e senha (depois disso, a PAINEL_SENHA deixa de valer para entrar). | Acesso de emergência: com `ADMIN_EMAIL` cadastrado na Railway, entrar com esse e-mail + a `PAINEL_SENHA` sempre abre a conta de administrador.
| **WhatsApp** | Segundo canal, pela Cloud API oficial da Meta. As automações de mensagem escolhem o canal (direct, WhatsApp ou os dois); contatos, etiquetas, cliques, mensagem em massa e integrações valem para os dois. Conecte em Ajustes → WhatsApp. |
| **Métricas de clique** | O link do botão passa pelo servidor (`/l/código`) e o painel mostra, em cada automação, quantas pessoas clicaram e a taxa de clique. |
| **Próximo post** | No editor de comentário, o botão "Próximo post" faz a automação valer só para o primeiro post publicado depois de salva. |
| **Perguntas e menu do direct** | Em Ajustes: até 4 perguntas de quebra-gelo e até 5 itens de menu fixo, cada um disparando uma automação (ou abrindo um link). |
| **Integrações** | Em Ajustes: manda os eventos (contato novo, dado coletado, etiqueta, disparo, clique) para Make, Zapier, n8n ou outro sistema, com assinatura de segurança. |
| **Só para seguidores** | Opção em cada automação: quem já te segue recebe o link; quem não segue recebe "me segue e toca no botão" e o sistema confere de novo. No comentário, a primeira mensagem sempre vai com o botão (a Meta só deixa conferir depois do toque). |
| **Lives** | Automações de comentário com "Todos os posts" também valem nos comentários das suas Lives (o direct só sai enquanto a Live está no ar). |
| **Menções** | Quando alguém marca você num post ou comentário de outra pessoa, o sistema responde em público (a Meta não permite direct nesse caso). |
| **Origem do contato** | Quem chega pelo link `ig.me/m/SUA_CONTA?ref=codigo` ganha a etiqueta com o código, e a planilha mostra a coluna "origem". |
| **Exclusão de dados** | Quem manda "APAGAR MEUS DADOS" no direct tem o contato apagado na hora e recebe a confirmação. |
| **Cópia de segurança** | Uma cópia dos dados por dia, guardando as últimas 7, na pasta `backups` do volume. |
| **Conexão oficial da Meta** | Usa o login unificado da Meta (o modelo atual). O painel mostra quando a conexão vence e avisa se faltar permissão. |

## ⚠️ A regra da Meta que você precisa saber antes

Para receber avisos de **comentários e mensagens de pessoas comuns**, a Meta exige:

1. O app **publicado (Live)**.
2. **Acesso Avançado** às permissões `instagram_manage_comments` e `instagram_manage_messages`, que só sai depois da **Análise do App** (App Review).
3. Normalmente também a **verificação da empresa** (Business Verification): CNPJ ou documento da empresa.
4. A conta do Instagram **pública e profissional** (Criador ou Empresa).

Ou seja: mesmo sendo só para a sua conta, há uma etapa de aprovação. Ela costuma levar **de 1 a 4 semanas**, e às vezes a Meta pede ajustes e você reenvia. O código já está pronto para isso: ele tem página de política de privacidade e instrução de exclusão de dados, que a Meta pede.

**Sugestão prática:** enquanto o app não é aprovado, use uma ferramenta de automação pronta (ou o plano grátis de uma delas) para não parar as vendas. Quando a aprovação sair, você troca.

---

## Passo 1: Colocar o servidor no ar (Railway)

1. Crie uma conta em **github.com** e um repositório **privado** chamado `directlucrativo`. Envie para ele os arquivos desta pasta (pode arrastar no navegador em "Add file → Upload files").
2. Crie uma conta em **railway.com**, clique em **New Project → Deploy from GitHub repo** e escolha `directlucrativo`.
3. No serviço criado, vá em **Variables** e cadastre:
   - `VERIFY_TOKEN`: uma frase que você inventa (ex: `rodrigo-automacao-2026`)
   - `PAINEL_SENHA`: a senha do administrador até ele criar e-mail e senha próprios em Ajustes → Minha conta
   - `APP_SECRET`, `META_APP_ID` e `META_CONFIG_ID`: você pega no Passo 2 (pode deixar para depois)
   - `DATA_DIR`: `/data`
4. Clique com o botão direito no serviço → **Attach Volume** → caminho `/data`. **Não pule isso:** é onde ficam seus contatos e automações. Sem o volume, tudo some a cada atualização.
5. Em **Settings → Networking → Generate Domain**. Você recebe um endereço tipo `directlucrativo-production.up.railway.app`.
6. Abra esse endereço no navegador. Se aparecer a tela de senha do painel, o servidor está no ar ✅

## Passo 2: Criar o app na Meta (login unificado)

Apps novos da Meta usam o **login unificado** ("API setup with Unified login"). É ele que o sistema usa.

1. Confirme que a conta do Instagram é **profissional** e **pública**. Se o seu app do Instagram mostrar **Configurações → Mensagens e respostas a stories → Ferramentas conectadas**, ative **"Permitir acesso às mensagens"**.
2. Entre em **developers.facebook.com → Meus apps → Criar app**. Caso de uso: **"Gerenciar mensagens e conteúdo no Instagram"**. O app precisa pertencer a um **portfólio empresarial**.
3. No app, abra **Casos de uso → Gerenciar mensagens e conteúdo no Instagram → Personalizar → Configuração da API com login unificado**.
4. **Chave secreta:** em **Configurações do app → Básico**, copie o **ID do app** e a **Chave secreta do app**. Cadastre na Railway como `META_APP_ID` e `APP_SECRET`.
5. **Funções:** em **Funções do app → Funções → Adicionar pessoas → Testador do Instagram**, convide a sua conta. Aceite em **instagram.com → Configurações → Apps e sites → Convites para testador**.
6. **1. Configure seu app:** clique em **Criar nova configuração**.
   - Deixe as permissões `instagram_basic`, `instagram_manage_comments` e `instagram_manage_messages`. As de anúncios (`ads_*`) e publicação podem sair.
   - Se o seu Instagram for ligado a uma **página do Facebook**, inclua a página e a permissão `pages_show_list`. A Meta recomenda isso para os avisos de mensagens chegarem.
   - Escolha a validade do token (de preferência, **que não vence**).
   - **URL de redirecionamento:** `https://SEU-ENDERECO.up.railway.app/conectar/retorno`
   - Copie o **ID da configuração** e cadastre na Railway como `META_CONFIG_ID`.
7. **3. Configurar webhooks:**
   - URL de callback: `https://SEU-ENDERECO.up.railway.app/webhook`
   - Token de verificação: o mesmo `VERIFY_TOKEN`
   - Clique em **Verificar e salvar** e assine os campos **comments**, **live_comments**, **mentions**, **messages**, **messaging_postbacks** e **messaging_referral**. Outros campos não atrapalham (o sistema ignora), mas não têm uso.
8. Abra o painel → **Ajustes → Conectar com Facebook / Instagram**. Faça o login, escolha a conta do Instagram (e a página, se aparecer) e autorize. O topo deve mostrar **@head_rodri** em verde.
   - Outra opção: em **2. Gerar tokens de acesso**, clique em **Gerar token**, copie e cole no painel em **Ajustes → Ou cole um token**.

> O sistema também aceita o token do modelo antigo ("login do Instagram", que começa com `IGAA`). Nesse caso, ele é renovado sozinho a cada 20 dias e a chave secreta é a "Chave secreta do app do Instagram" (cadastre como `IG_APP_SECRET`).

## Passo 3: Pedir a aprovação (App Review)

> Roteiro completo, com os textos prontos para colar e o roteiro do vídeo: [`docs/aprovacao-da-meta.md`](docs/aprovacao-da-meta.md).

1. Em **Configurações do app → Básico**, preencha:
   - URL da Política de Privacidade: `https://SEU-ENDERECO.up.railway.app/politica-de-privacidade`
   - Exclusão de dados: a mesma URL (a página explica como pedir a exclusão)
   - Ícone, categoria e e-mail de contato
2. Em **Configurações da empresa**, faça a **verificação da empresa** se a Meta pedir.
3. Em **Análise do app → Permissões e recursos**, peça **Acesso Avançado** para:
   - `instagram_basic`
   - `instagram_manage_comments`
   - `instagram_manage_messages`
   - `pages_show_list` (se você incluiu a página do Facebook na configuração)
4. Para cada permissão, a Meta pede:
   - **Explicação de uso.** Exemplo: *"Uso esta ferramenta apenas na minha própria conta profissional para responder automaticamente às pessoas que comentam uma palavra-chave nos meus posts ou me enviam mensagem, entregando o link do material que elas pediram."*
   - **Vídeo de demonstração (screencast).** Grave a tela mostrando: o painel criando a automação → alguém comentando a palavra → a resposta chegando no direct.
5. Envie. Quando aprovar, mude o app para **Publicado / Live** no topo do painel da Meta.

## Passo 4: Primeira automação

No painel, clique em **+ Nova automação**:
- **Quando:** comentário → escolha o Reels → palavras `quero, eu quero`
- **Resposta pública:** deixe as 3 frases que já vêm prontas
- **Direct:** `Oi {nome}! Aqui está o acesso que você pediu 👇` + botão `Quero acessar` + link da página de vendas
- **Etiqueta:** `produto-lucrativo`

Use **Testar palavra-chave** para conferir. Depois, peça para alguém de outra conta comentar e acompanhe tudo na aba **Histórico**.

---

## Regras do Instagram que o sistema já respeita

- **Comentário → direct:** só **uma** mensagem por comentário, até a pessoa responder. Por isso, quando há coleta de e-mail, a pergunta vai primeiro e o link só depois da resposta.
- **Janela de 24h:** depois que a pessoa te manda mensagem, você pode falar com ela por 24h. O disparo em massa só alcança essas pessoas.
- **Contas privadas** não geram aviso de comentário.
- Não dá para mandar direct para quem nunca interagiu com você (nenhuma ferramenta consegue).

## Se algo der errado

| Problema | O que fazer |
|---|---|
| Ninguém recebe nada | Veja a aba **Histórico**. Se estiver vazia, a Meta não está mandando os avisos: confira o webhook (Passo 2.7) e se o app está **Live** com acesso avançado. |
| Aparece "erro" no histórico | Leia a mensagem. "token" = conecte de novo em **Ajustes**. "permission" = falta permissão na configuração ou aprovação. "assinatura não confere" = o `APP_SECRET` está errado. |
| Verificação do webhook falha | O `VERIFY_TOKEN` da Railway precisa ser idêntico ao que você digitou na Meta. |
| Contatos sumiram | Falta o volume `/data` (Passo 1.4). Se o volume existe, há cópias dos últimos 7 dias em `/data/backups`. |
| Painel diz "muitas tentativas" | Alguém errou a senha 10 vezes. Espere 15 minutos. |

## Marca (identidade NDL)

O kit completo está no próprio servidor, em `https://SEU-ENDERECO.up.railway.app/marca`: cores, fontes, regras e todos os arquivos para baixar.

| Cor | Código | Uso |
|---|---|---|
| Grafite | `#0E100D` | fundo principal |
| Verde Lucro | `#9DFF3A` | destaque no escuro |
| Verde escuro | `#2F6B00` | texto no claro |
| Papel | `#F2F5EE` | fundo claro |

- **Fontes:** Archivo (títulos) e Inter (textos). O nome é sempre "Direct" em Archivo 500 + "Lucrativo" em Archivo 800.
- **Sem brilho, sem degradê, sem sombra.** A força vem do contraste entre o grafite e o verde.
- **Foto de perfil do Instagram:** `public/marca/perfil-instagram-1080.png`.
- **Página de vendas:** no ar em `https://SEU-ENDERECO.up.railway.app/vendas` (arquivos em `public/vendas/`). Leve: sem fotos nem bibliotecas, nota 100 no Lighthouse do celular.

## Arquivos

- `server.js`: o robô (recebe avisos da Meta, aplica as automações e serve o painel)
- `public/painel.html`: o painel
- `public/marca/`: logos, símbolo, ícones, foto de perfil e a página do kit de marca
- `public/fontes/`: fontes Archivo e Inter (licença livre SIL OFL)
- `public/vendas/`: página de apresentação e vendas (em `/vendas`)
- `docs/aprovacao-da-meta.md`: roteiro da aprovação da Meta
- `testes/teste.js`: testes automáticos com uma "Meta de mentira" (rode com `npm test`)
- `.env.example`: modelo das variáveis
- `data/db.json`: criado sozinho; guarda automações, contatos e histórico
