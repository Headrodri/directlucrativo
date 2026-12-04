# Direct Lucrativo: de ferramenta própria a produto vendável

Análise de 04/12/2026. Compara o Direct Lucrativo de hoje com o que um produto de automação de direct, no nível do ManyChat, precisa ter para ser vendido.

---

## 1. Como ele está hoje

**Em uma frase:** é uma ferramenta **para uma conta só** (@head_rodri), bem feita e segura, mas com a estrutura de um projeto pessoal.

| Parte | Hoje | Situação |
|---|---|---|
| Automações | Comentário, Live, direct, Story, menções, coleta de e-mail e WhatsApp, só para seguidores, boas-vindas, etiquetas, origem por link ig.me | ✅ Já cobre o que a maioria dos clientes usa no ManyChat |
| Contatos | Lista, busca, etiquetas, origem, planilha CSV, exclusão automática ("APAGAR MEUS DADOS") | ✅ Bom |
| Mensagem em massa | Para quem falou nas últimas 24h, com filtro por etiqueta | ✅ Básico |
| Conexão com a Meta | Login unificado oficial, com o botão "Conectar com Facebook / Instagram" | ✅ **Já é o caminho certo para atender várias contas** |
| Identidade visual | NDL completa: painel, kit de marca, página de vendas com planos | ✅ Pronto |
| Segurança | Assinatura dos avisos, limite de senha errada, backups, testes automáticos (51) | ✅ Bom para uma conta |
| **Contas de clientes** | **Uma senha só, uma conta do Instagram só** | ❌ Falta (é o principal) |
| **Banco de dados** | Um arquivo (`db.json`) | ⚠️ Serve para uma conta. Para muitos clientes, precisa de um banco de verdade |
| **Cobrança e planos** | Não existe (a página de vendas é só modelo) | ❌ Falta |
| **Aprovação da Meta** | App em desenvolvimento, empresa em verificação | ⏳ Em andamento (pré-requisito de tudo) |

**Tamanho do código hoje:** ~850 linhas no servidor, ~500 no painel e ~250 de testes. É pequeno, simples e fácil de evoluir. Isso é uma vantagem.

---

## 2. O que falta para vender: por ordem de importância

### Obrigatório (sem isso não dá para vender)

1. **Contas de clientes (multi-conta).** Cada cliente se cadastra com e-mail e senha, conecta o próprio Instagram e vê só as próprias automações e contatos. Hoje tudo é de uma conta só.
2. **Banco de dados de verdade.** Trocar o arquivo por um banco (PostgreSQL, que a Railway oferece), para guardar os dados de muitos clientes com segurança e sem misturar.
3. **Cobrança automática.** Checkout, assinatura mensal ou anual, teste grátis e bloqueio ou aviso quando o pagamento falha. No Brasil: Asaas, Mercado Pago ou Stripe. Hotmart e Kiwify também funcionam, se você preferir vender como os seus infoprodutos.
4. **Limites por plano.** Número de contatos, de automações e de contas do Instagram, ligados à tabela de planos da página de vendas.
5. **Aprovação da Meta para atender outras empresas.** Hoje o pedido de aprovação (Passo 3) descreve "uso na minha própria conta". Para vender, ele precisa descrever o uso por **clientes**, e a Meta analisa com mais rigor. A verificação da empresa que você está fazendo agora já é necessária para isso.
6. **Documentos legais.** Termos de uso, política de privacidade como empresa que trata dados de clientes (LGPD) e um canal de suporte.

### Para competir com o ManyChat (diferencial)

7. **Métricas de clique.** Saber quantas pessoas clicaram no link de cada automação, com o link passando por um encurtador próprio. O cliente ver "120 pessoas pediram, 87 clicaram" é o que faz ele renovar a assinatura.
8. **Modelos prontos.** "Comentou QUERO → link", "Sorteio", "Captura de e-mail" etc., com um clique para usar.
9. **Fluxos com mais de um passo.** Perguntas com botões ("Você é iniciante ou avançado?") levando a respostas diferentes. É o "construtor de fluxos" do ManyChat.
10. **Respostas com IA.** O cliente descreve o produto e a IA responde dúvidas no direct.
11. **Integrações.** Mandar o contato para planilha do Google, RD Station, Hotmart ou para qualquer sistema (webhook).
12. **Caixa de entrada.** Ver e responder as conversas pelo painel.
13. **Equipe.** Mais de uma pessoa acessando a mesma conta.

### Para crescer com tranquilidade

14. **Fila de envio.** Mensagens em massa e picos (um Reels viraliza) sem estourar os limites da Meta.
15. **Monitoramento e alertas.** Saber de um erro antes do cliente reclamar.
16. **Ambiente de testes separado.** Testar mudanças sem afetar quem está pagando.
17. **Cadastro guiado.** Passo a passo para o cliente conectar o Instagram, criar a primeira automação e testar.

---

## 3. Caminho sugerido (fases)

| Fase | O que entra | Resultado |
|---|---|---|
| **0. Agora** | Verificar o domínio e a empresa, publicar o app, testar na @head_rodri, pedir a aprovação da Meta | Ferramenta funcionando de verdade para você |
| **1. Base do produto** | Itens 1, 2 e 4: contas de clientes, banco de dados, limites. A sua conta vira o "cliente número 1" | Dá para colocar 3 a 10 clientes de teste (beta fechado) |
| **2. Vender** | Itens 3, 5 e 6: cobrança, aprovação da Meta para clientes, termos. Publicar a página de vendas | Primeiras vendas |
| **3. Competir** | Itens 7, 8 e 10: métricas de clique, modelos, IA | Motivo para escolher o Direct Lucrativo |
| **4. Escalar** | Itens 9 e 11 a 17 | Produto maduro |

**Ponto importante:** a fase 1 muda a "fundação" do sistema. É melhor fazê-la **antes** de ter clientes pagando, porque mudar a fundação com clientes dentro é mais arriscado.

---

## 4. Decisões que são suas (antes da fase 1)

1. **Modelo de venda:** assinatura mensal com planos (como o ManyChat), ou incluir como bônus ou benefício dos seus produtos (Produto Lucrativo, NDL)?
2. **Onde cobrar:** plataforma de pagamento recorrente (Asaas, Mercado Pago, Stripe) ou a mesma que você já usa para os infoprodutos (Hotmart, Kiwify)?
3. **Plano grátis:** vai ter (como o ManyChat), ou só teste grátis por X dias?
4. **Beta fechado:** você tem 3 a 10 pessoas de confiança para testar de graça antes de abrir as vendas?
