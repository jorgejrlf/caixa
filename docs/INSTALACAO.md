# Caixa PF e PJ – instalação no iPhone (grátis, via SideStore)

O app guarda tudo num banco SQLite dentro do iPhone. Nada vai para servidor, exceto as mensagens do Telegram, que ficam numa fila temporária até o app buscar e depois são apagadas.

**Onde estão as coisas**

| O quê | Onde |
|---|---|
| Código do app | `app/` (Capacitor 8 + SQLite) |
| Robô do Telegram | `bot/` (Cloudflare Workers) |
| Regras de leitura das mensagens | `shared/parse.js` |
| Arquivo de instalação (.ipa) | [Releases](https://github.com/jorgejrlf/caixa/releases/latest) – gerado sozinho a cada alteração em `app/` |
| Fonte do SideStore (atualizações) | `https://github.com/jorgejrlf/caixa/releases/latest/download/source.json` |

---

## 1. Preparar o iPhone (uma vez, uns 20 minutos)

Você vai precisar de: um PC com Windows 10/11 64-bit, o cabo do iPhone, o **Apple ID da pessoa** (ou um Apple ID secundário criado para isso) e o código de bloqueio do iPhone.

1. **No PC:** instale o **iTunes baixado do site da Apple** (não o da Microsoft Store) e deixe-o aberto.
2. **No PC:** baixe e instale o **iloader**: <https://github.com/nab138/iloader/releases>.
3. **No iPhone:** instale o app **LocalDevVPN** pela App Store. Abra, toque em **Connect** e permita a configuração de VPN.
4. Ligue o iPhone no PC pelo cabo. No iPhone, toque em **Confiar** e digite o código.
5. **No iloader:** entre com o Apple ID e escolha **Install SideStore**. Espere terminar.
6. **No iPhone:** Ajustes › Geral › **VPN e Gerenciamento de Dispositivo** › toque no Apple ID em "App de Desenvolvedor" › **Confiar**.
7. **No iPhone:** Ajustes › Privacidade e Segurança › role até o fim › **Modo de Desenvolvedor** › ativar. O iPhone reinicia; depois, toque em **Ativar**.
8. Abra o **LocalDevVPN** (conectado) e depois o **SideStore**. Entre com o mesmo Apple ID. Em **My Apps**, toque no contador **7 DAYS** do SideStore para renovar. Se perguntar sobre certificado, toque em **Sim / Refresh Now**.

## 2. Instalar o Caixa

1. No SideStore, aba **Sources** › **+** › cole:
   `https://github.com/jorgejrlf/caixa/releases/latest/download/source.json`
2. Toque em **Caixa** › **Free / Install**.
3. Alternativa: no Safari do iPhone, abra a página de [Releases](https://github.com/jorgejrlf/caixa/releases/latest), baixe o `Caixa.ipa`, e no SideStore toque em **My Apps › +** e escolha o arquivo.

Atualizações: quando você mudar o código, o GitHub gera uma versão nova. Ela aparece no SideStore (aba Updates). **Atualizar não apaga os dados.**

## 3. Renovação automática (para ninguém precisar lembrar)

Apps instalados com Apple ID gratuito valem 7 dias. O SideStore renova antes disso, desde que o LocalDevVPN esteja ligado. Para automatizar, no app **Atalhos** do iPhone, aba **Automação**, crie três automações (todas com **Executar imediatamente** e sem notificação):

| Horário | Ação |
|---|---|
| Todo dia 03:00 | **Definir VPN** › Conectar › LocalDevVPN |
| Todo dia 03:02 | **Refresh All Apps** (do SideStore) |
| Todo dia 03:10 | **Definir VPN** › Desconectar |

Dicas:
- Às vezes o Atalhos mostra "a operação demorou demais", mas a renovação funciona. Confira no SideStore se o contador voltou para 7 dias.
- Se o Caixa parar de abrir, abra o LocalDevVPN, depois o SideStore › My Apps › toque no contador. **Os dados continuam lá.**
- Depois de atualizar o iOS, restaurar o iPhone ou trocar a senha do Apple ID, pode ser preciso refazer o passo 5 da seção 1 (iloader) no PC.
- Nunca apague o app Caixa: os dados ficam dentro dele. Se apagar, só o backup recupera.

## 4. Robô do Telegram (você faz uma vez)

1. **Criar o robô:** no Telegram, fale com **@BotFather** › `/newbot` › escolha nome e usuário (ex.: `caixa_da_empresa_bot`). Guarde o **token**.
2. **Cloudflare (grátis):** crie a conta em <https://dash.cloudflare.com/sign-up>.
   - Copie o **Account ID** (aparece em *Workers & Pages* › lado direito).
   - *My Profile › API Tokens › Create Token* › modelo **Edit Cloudflare Workers**. Antes de criar, em *Permissions* clique em **+ Add more** e inclua **Account › Workers AI › Edit** (é o reconhecimento de voz). Crie e copie o token.
3. **GitHub:** no repositório, *Settings › Secrets and variables › Actions › New repository secret*, crie:
   - `TELEGRAM_TOKEN` – token do BotFather
   - `CLOUDFLARE_API_TOKEN` – token da Cloudflare
   - `CLOUDFLARE_ACCOUNT_ID` – Account ID
4. Em *Actions › Robô do Telegram (Cloudflare) › Run workflow*. No resumo da execução aparece o **endereço do robô** (`https://caixa-bot.SEU-USUARIO.workers.dev`).
5. (Opcional) Em *Settings › Secrets and variables › Actions › Variables*, crie `BOT_URL` com esse endereço e rode *App iPhone* de novo: o app já vem com o endereço preenchido.
6. **No app:** Ajustes › Lançar pelo Telegram › cole o endereço › **Conectar Telegram**. Aparece um código; mande `/conectar 123456` para o robô e toque em **Verificar conexão**.

Também aceita **áudio**: grave “paguei cento e oitenta de combustível da empresa”. O robô transcreve com o Whisper da Cloudflare (grátis até cerca de 3 horas de áudio por dia), mostra o que entendeu e lança.

Exemplos de mensagens: `paguei 150 de luz da empresa`, `mercado 245,90`, `recebi 2.300 do cliente João dia 10`, `boleto fornecedor 3.450 vence 15/12`. Responda `desfazer` para apagar o último. `/padrao pj` faz a empresa ser a conta padrão.

Custos: plano gratuito da Cloudflare (100 mil requisições/dia) e Telegram grátis.

## 5. Android

1. No GitHub: *Settings › Secrets and variables › Actions*, crie `ANDROID_KEYSTORE_PASSWORD` e `ANDROID_KEYSTORE_B64` com os valores do arquivo `Chave-Android-Caixa.txt` (guarde esse arquivo: sem ele as atualizações não instalam por cima).
2. *Actions › App Android (APK) › Run workflow* (ou qualquer alteração em `app/` dispara sozinho).
3. No celular Android, abra <https://github.com/jorgejrlf/caixa/releases>, baixe o `Caixa.apk` da versão “Caixa Android” mais recente e toque para instalar. Permita “instalar apps desconhecidos” quando o Android pedir.
4. Para atualizar, baixe e instale o APK novo por cima: os dados continuam.

## 6. Primeiro uso no app

1. **Ajustes › Saldos iniciais:** saldo atual da conta pessoal e da empresa.
2. **Ajustes › Impostos da empresa:** Simples Nacional (anexo) ou MEI, para estimar o DAS.
3. **Ajustes › Segurança:** ativar Face ID.
4. **Ajustes › Avisos:** escolher horário e antecedência dos lembretes de vencimento.
5. **Backup:** uma vez por mês, *Ajustes › Fazer backup* e salvar no iCloud Drive. O app lembra no dia 1º.

## Funções

- Contas a pagar e a receber, pessoal e empresa, com repetição mensal e parcelamento
- Ler boleto pela câmera (ou digitando a linha) – preenche valor e vencimento
- Foto do comprovante em cada lançamento
- Avisos de vencimento no próprio iPhone
- Importar extrato (OFX/CSV) com baixa automática do que bate
- Painel, gráficos, DRE, orçamento pessoal, projeção de caixa de 90 dias
- DAS estimado (Simples Nacional / MEI) – confirme sempre com o contador
- Relatório PDF do mês e CSV para Excel
- Face ID, backup em arquivo, lançamentos pelo Telegram
