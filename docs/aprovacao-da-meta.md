# Aprovação da Meta (App Review): roteiro completo

Este é o Passo 3 do LEIA-ME, com tudo pronto para copiar e colar.

**Por que é preciso:** sem a aprovação, a Meta só manda avisos de quem tem função no app (você e os testadores). Os avisos de **comentários** exigem **Acesso Avançado** mesmo para testar. Depois de aprovado, a automação funciona para qualquer pessoa que comentar ou mandar mensagem.

---

## 1. Antes de enviar (checklist)

- [ ] **Configurações do app → Básico** preenchido:
  - Domínios do aplicativo: `directlucrativo-production.up.railway.app`
  - URL da Política de Privacidade: `https://directlucrativo-production.up.railway.app/politica-de-privacidade`
  - Exclusão de dados do usuário → **URL de instruções**: o mesmo endereço da política
  - Categoria, e-mail de contato e ícone 1024×1024 (baixe em `/marca/icone-1024.png`)
- [ ] **App publicado** (Modo do app: Publicado). Sem aprovação, publicar não abre para o público.
- [ ] **Verificação da empresa** (Business Verification) no portfólio empresarial, se a Meta pedir. Ela costuma pedir um documento da empresa (CNPJ) ou um documento pessoal com comprovante.
- [ ] **Configuração do login unificado só com o necessário.** A configuração padrão pede permissões que o Direct Lucrativo **não usa**: `ads_management`, `ads_read` e `instagram_content_publish`. A Meta pede justificativa e vídeo para **cada** permissão solicitada, e pedir o que não se usa é um motivo comum de recusa. Antes de enviar:
  1. Em **1. Configure seu app**, abra a configuração → **Editar permissões** e deixe só `instagram_basic`, `instagram_manage_comments` e `instagram_manage_messages` (e `pages_show_list` se você incluir a página do Facebook).
  2. Se o ID da configuração mudar, atualize `META_CONFIG_ID` na Railway.
  3. No painel, em **Ajustes → Conectar com Facebook / Instagram**, conecte de novo.
- [ ] Uma **segunda conta do Instagram** para gravar o vídeo (ela comenta e manda mensagem). Ela deve estar cadastrada como **Testador do Instagram** no app.

## 2. Permissões para pedir (Análise do app → Permissões e recursos → Acesso Avançado)

| Permissão | Para que o Direct Lucrativo usa |
|---|---|
| `instagram_basic` | Ler o nome de usuário e o ID da própria conta e listar os posts no painel, para escolher em qual post a automação vale |
| `instagram_manage_comments` | Receber o aviso de novo comentário nos próprios posts e Lives, responder o comentário em público e responder em público quando alguém marca a conta num post ou comentário |
| `instagram_manage_messages` | Mandar no direct o link pedido (resposta privada ao comentário) e responder mensagens com palavra-chave |
| `pages_show_list` | **Só se** a página do Facebook estiver na configuração. A Meta recomenda incluir a página para os avisos de mensagens chegarem |

## 3. Explicações de uso (cole no campo de cada permissão)

A Meta lê em inglês. Mande a versão em inglês; a tradução em português está abaixo, só para você conferir.

### `instagram_basic`
> Direct Lucrativo is an internal tool used only by the business that owns the app, on its own Instagram professional account (@head_rodri). We use instagram_basic to read the connected account's ID and username, to show which account is connected in our private dashboard, and to list the account's own posts so the owner can choose which post an automation applies to. We do not access other people's accounts or content.

*Português: O Direct Lucrativo é uma ferramenta interna, usada só pela empresa dona do app, na própria conta profissional (@head_rodri). Usamos instagram_basic para ler o ID e o nome de usuário da conta conectada, mostrar no painel qual conta está ligada e listar os próprios posts, para o dono escolher em qual post a automação vale. Não acessamos contas nem conteúdos de outras pessoas.*

### `instagram_manage_comments`
> We use instagram_manage_comments to receive webhook notifications when someone comments on the business's own posts and reels. When the comment contains a keyword chosen by the owner (for example "QUERO"), we post a short public reply to that comment so the person knows the requested link was sent to their DMs. The same applies to comments during the account's own Instagram Lives. We also receive mentions webhooks: when another user @mentions the account in a post caption or comment, we post a short public reply thanking them, using the mentions endpoint. We never send DMs in response to mentions.

*Português: Usamos instagram_manage_comments para receber o aviso quando alguém comenta nos posts e reels da própria empresa. Se o comentário tiver a palavra escolhida pelo dono (por exemplo, "QUERO"), publicamos uma resposta curta no comentário, para a pessoa saber que o link foi enviado no direct. O mesmo vale para comentários nas Lives da própria conta. Também recebemos o aviso de menções: quando alguém marca a conta numa legenda ou comentário, publicamos uma resposta curta de agradecimento. Nunca mandamos direct em resposta a menções.*

### `instagram_manage_messages`
> We use instagram_manage_messages to deliver what the person asked for. When someone comments a keyword, we send one private reply to that comment with the requested link (a message with a link button). When someone sends a keyword by direct message, replies to a story or mentions the account, we reply in that conversation. Messages are only sent to people who started the interaction, within the 24-hour messaging window. People can ask for their data to be deleted by sending "APAGAR MEUS DADOS", and the contact is removed automatically.

*Português: Usamos instagram_manage_messages para entregar o que a pessoa pediu. Quando alguém comenta a palavra-chave, mandamos uma única resposta privada ao comentário com o link pedido (mensagem com botão). Quando alguém manda a palavra no direct, responde a um story ou menciona a conta, respondemos nessa conversa. Só mandamos mensagem para quem começou a interação, dentro da janela de 24 horas. A pessoa pode pedir a exclusão dos dados mandando "APAGAR MEUS DADOS", e o contato é apagado automaticamente.*

### `pages_show_list` (só se a página estiver na configuração)
> The connected Instagram professional account is linked to a Facebook Page. Following Meta's Unified Login guidance for messaging webhooks, our configuration asks for the linked Page and pages_show_list so that messages webhooks are delivered for the account. We do not read, post or manage anything on the Page.

*Português: A conta profissional do Instagram é ligada a uma página do Facebook. Seguindo a orientação da Meta para os avisos de mensagens no login unificado, a configuração pede a página ligada e pages_show_list para os avisos de mensagens chegarem. Não lemos, publicamos nem gerenciamos nada na página.*

## 4. Roteiro do vídeo (até 2 minutos, grave a tela do computador)

Grave tudo em um vídeo só, sem cortes, com a tela em inglês se possível (a Meta aceita em português, mas fica mais fácil para o revisor). Use uma segunda conta do Instagram no celular, que pode aparecer pelo espelhamento de tela ou numa segunda janela do navegador.

1. **(0:00) Login.** Abra `https://directlucrativo-production.up.railway.app`, entre com a senha. Mostre o topo com **@head_rodri** conectado. *(instagram_basic)*
2. **(0:10) Conexão.** Em **Ajustes**, clique em **Conectar com Facebook / Instagram** e mostre a tela da Meta pedindo as permissões. Autorize. *(mostra o login e as permissões)*
3. **(0:30) Criar a automação.** Em **Automações → + Nova automação**:
   - Quando: **comentário**. Clique em **Escolher post** e escolha um post *(instagram_basic: lista de posts)*.
   - Palavra: `QUERO`. Resposta pública: deixe as frases prontas.
   - Mensagem: `Oi {nome}! Aqui está o acesso 👇`, botão `Acessar`, link da sua página.
   - Salve.
4. **(0:55) Comentário.** Com a segunda conta, comente **QUERO** no post escolhido.
5. **(1:05) Resposta pública.** Atualize o post e mostre a resposta automática no comentário. *(instagram_manage_comments)*
6. **(1:15) Direct.** Abra o direct da segunda conta e mostre a mensagem com o botão do link. *(instagram_manage_messages)*
7. **(1:30) Palavra no direct.** Com a segunda conta, mande uma palavra de outra automação (por exemplo `ebook`) e mostre a resposta chegando. *(instagram_manage_messages)*
8. **(1:45) Painel.** Mostre as abas **Contatos** (a segunda conta aparece) e **Histórico** (os envios registrados).

## 5. Instruções para o revisor (campo "Notes for reviewer")

> Direct Lucrativo is a private, internal tool used only by the app owner's business on its own Instagram professional account (@head_rodri). There is no public sign-up: only the owner can log in to the dashboard.
>
> How it works: the owner creates an automation with a keyword (e.g. "QUERO"). When someone comments that keyword on one of the account's posts, the app posts a public reply to the comment (instagram_manage_comments) and sends one private reply in DM with the requested link (instagram_manage_messages). Keywords sent by DM, story replies and mentions are answered in the same conversation. The dashboard lists the account's own posts (instagram_basic) so the owner can choose which post an automation applies to.
>
> The screencast shows the full flow end to end. Dashboard: https://directlucrativo-production.up.railway.app — if you need test access to the dashboard, please contact us at the app's contact e-mail and we will provide a password.
>
> Privacy policy and data deletion instructions: https://directlucrativo-production.up.railway.app/politica-de-privacidade (users can send "APAGAR MEUS DADOS" by DM and their contact data is deleted automatically).

**Senha para o revisor:** não coloque a senha do painel no formulário. Se a Meta pedir acesso, crie uma senha temporária (troque `PAINEL_SENHA` na Railway), passe só para a Meta e troque de volta depois da aprovação.

## 6. Depois de enviar

- A análise costuma levar de alguns dias a algumas semanas. Se a Meta recusar, ela explica o motivo: corrija e reenvie.
- Quando aprovar, confira se o app continua **Publicado**. Peça para alguém de fora (sem função no app) comentar a palavra para confirmar.
- Se, com tudo aprovado, os **comentários** funcionarem e as **mensagens** não chegarem, crie uma segunda configuração incluindo a página do Facebook (`pages_show_list`) e conecte de novo pelo painel. É a solução oficial da Meta para o login unificado.
