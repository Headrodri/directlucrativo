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
| **Token renovado sozinho** | O acesso ao Instagram vence em 60 dias. O sistema renova a cada 20 dias. |

## ⚠️ A regra da Meta que você precisa saber antes

Para receber avisos de **comentários e mensagens de pessoas comuns**, a Meta exige:

1. O app **publicado (Live)**.
2. **Acesso Avançado** às permissões `instagram_business_manage_comments` e `instagram_business_manage_messages`, que só sai depois da **Análise do App** (App Review).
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
   - `PAINEL_SENHA`: a senha do seu painel
   - `APP_SECRET`: você pega no Passo 2 (pode deixar para depois)
   - `IG_TOKEN`: você pega no Passo 2 (ou cola depois pelo painel)
   - `DATA_DIR`: `/data`
4. Clique com o botão direito no serviço → **Attach Volume** → caminho `/data`. **Não pule isso:** é onde ficam seus contatos e automações. Sem o volume, tudo some a cada atualização.
5. Em **Settings → Networking → Generate Domain**. Você recebe um endereço tipo `directlucrativo-production.up.railway.app`.
6. Abra esse endereço no navegador. Se aparecer a tela de senha do painel, o servidor está no ar ✅

## Passo 2: Criar o app na Meta

1. Confirme que a conta do Instagram é **profissional** e **pública**. No app do Instagram: **Configurações → Mensagens e respostas aos stories → Controles de mensagens → Ferramentas conectadas → ative "Permitir acesso às mensagens"**.
2. Entre em **developers.facebook.com → Meus apps → Criar app**.
3. Caso de uso: **"Gerenciar mensagens e conteúdo no Instagram"**. Tipo: **Empresa**.
4. No menu do app: **Instagram → Configuração da API com login do Instagram**.
5. Em **"Gerar tokens de acesso"**, clique em **Adicionar conta**, entre com o seu Instagram e autorize. Clique em **Gerar token** e copie o código (começa com `IGAA`). Esse é o `IG_TOKEN`.
6. Na mesma página, copie a **Chave secreta do app do Instagram**. Esse é o `APP_SECRET`. Cadastre os dois na Railway (Passo 1.3).
7. Ainda na mesma página, em **Configurar webhooks**:
   - URL de callback: `https://SEU-ENDERECO.up.railway.app/webhook`
   - Token de verificação: o mesmo `VERIFY_TOKEN`
   - Clique em **Verificar e salvar** e assine os campos **comments**, **messages** e **messaging_postbacks**.
8. Abra seu painel → **Ajustes → Reativar conexão**. O topo deve mostrar **@orodrigocruz_** em verde.

## Passo 3: Pedir a aprovação (App Review)

1. Em **Configurações do app → Básico**, preencha:
   - URL da Política de Privacidade: `https://SEU-ENDERECO.up.railway.app/politica-de-privacidade`
   - Exclusão de dados: a mesma URL (a página explica como pedir a exclusão)
   - Ícone, categoria e e-mail de contato
2. Em **Configurações da empresa**, faça a **verificação da empresa** se a Meta pedir.
3. Em **Análise do app → Permissões e recursos**, peça **Acesso Avançado** para:
   - `instagram_business_basic`
   - `instagram_business_manage_comments`
   - `instagram_business_manage_messages`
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
| Aparece "erro" no histórico | Leia a mensagem. "token" = cole um token novo em **Ajustes**. "permission" = falta aprovação. |
| Verificação do webhook falha | O `VERIFY_TOKEN` da Railway precisa ser idêntico ao que você digitou na Meta. |
| Contatos sumiram | Falta o volume `/data` (Passo 1.4). |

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
- **Página de vendas:** um modelo pronto está em `modelos/pagina-de-vendas.html`. Troque o que está entre [colchetes].

## Arquivos

- `server.js`: o robô (recebe avisos da Meta, aplica as automações e serve o painel)
- `public/painel.html`: o painel
- `public/marca/`: logos, símbolo, ícones, foto de perfil e a página do kit de marca
- `public/fontes/`: fontes Archivo e Inter (licença livre SIL OFL)
- `modelos/pagina-de-vendas.html`: modelo de página de vendas com a identidade
- `.env.example`: modelo das variáveis
- `data/db.json`: criado sozinho; guarda automações, contatos e histórico
