# LevRota 🧭

Planejador de rotas de entrega próprio, feito para o celular.
**Mensalidade editável pelo administrador** (padrão R$ 29,90/mês por motorista, administrador isento; valor vigente em `config/geral` no Firestore, botão ✏️ Editar mensalidade no gerenciador), vendida para outros
motoristas: cadastro nasce **em análise** — na tela de análise aparece o contato de
WhatsApp do administrador clicável, já com os dados da pessoa na mensagem; o
administrador pode habilitar um **teste de 3 dias** e, depois, o acesso continua só
com o status **pago**: ao receber o pagamento (Pix manual, sem gateway), ele vira
pago, escolhendo o **prazo pago, de 1 mês até 1 ano**, e a contagem
começa no dia da alteração; vencido, bloqueia até
pagar e virar pago de novo, com **histórico de pagamentos** por usuário. No topo, à direita do nome, o selo **Acesso: 1/30 dias** mostra o dia atual dentro do prazo contratado (1 mês = 30 dias, 3 meses = 90, até 12 meses = 360; teste = 3); completou o total, acabou e o acesso bloqueia. Administrador vê **Acesso: isento**.
Aplicativo web instalável (PWA): abre pelo navegador, adiciona à tela inicial e funciona offline
depois da primeira abertura. Os dados ficam só no aparelho (navegador), com backup em JSON.

## O que faz

- **Lista do dia inteira**: importa todas as paradas (colar, CSV/TXT ou digitar uma a uma),
  inclusive 51–100+ paradas, e otimiza todas.
- **Otimização da ordem**: busca forte para economizar tempo e não perder tempo indo e
  voltando — o custo é o deslocamento por ruas (quadras, nos eixos do bairro), não a linha
  reta: seguir em frente na rua entregando o que está no caminho e dar a volta na quadra
  ganha de pular a parada e contornar para voltar atrás. Voltar a um trecho de rua já
  entregue, inverter o sentido dos números e inverter o sentido do deslocamento custam
  como desempate, sem mandar no km. Ordem exata garantida em grupo de até 12 paradas;
  acima disso, várias construções (serpente por faixas de rua, por rua, por setor, vizinho
  mais próximo, inserção mais barata) + 2-opt/relocação/troca + perturbações reotimizadas,
  respeitando prioridade (alta → normal → baixa), contando a volta ao ponto de partida quando
  ligada e nunca pior que a ordem atual. Ao otimizar, mostra a economia de km/minutos e as
  voltas à mesma rua antes → depois. Parada sem ponto localizado fica no fim, sinalizada.
- **Relatório do dia** (Dashboard, CSV e WhatsApp): **dia, quantidade de
  paradas, km do percurso, duração total, média de tempo** e a **duração de
  cada parada** em tabela.
- **Duração real da entrega**: ao clicar em entregue, conta o tempo **da
  entrega do pacote anterior até clicar na entrega do atual** e reflete no
  relatório — card e detalhe no Dashboard, coluna no CSV, resumo no WhatsApp
  e na ficha da parada. A **quantidade de pacotes já vem pré-selecionada**
  da lista importada (mesmo endereço soma os pacotes numa parada só).
- **Km e tempo**: km total estimado, já percorrido, que falta, tempo que falta e chegada estimada,
  recalculando ao marcar entregue/não entregue. Km real pelo GPS com "Iniciar percurso".
- **Mostrar no mapa**: mapa da rota inteira no modelo anterior (pins em gota numerados, filtros acima do mapa) com base clara no estilo do Google Maps (blocos OpenStreetMap, sem chave) e zoom/manuseio fluido (inércia, pinça, câmera suave)
  com pin numerado por parada na ordem — **balão verde quando entrega,
  vermelho quando não entrega e amarelo enquanto pendente**, com o número
  sempre visível —, 🏠 na partida, **linha seguindo os caminhos das ruas** entre as paradas
  (roteador OSRM/OpenStreetMap, na ordem otimizada; sem conexão, ligação direta até
  reconectar), tudo desenhado numa superfície única para pin, linha e rua encaixarem,
  arrastar/pinça para zoom, tela cheia,
  botão ◎ de GPS, filtro Todas/Pendentes/Entregues/Não entregues, selo da
  **Próxima parada** flutuante e, ao tocar no pin, a **ficha da parada** em folha
  inferior — endereço grande, bairro/cidade/CEP, chips (ordem/total, situação,
  janela, ordem do pacote, código), abas Parada/Agenda, duração, tipo
  Entrega/Coleta, pacotes +/−, localizador, **Ser a próxima**, **Alterar endereço**
  (relocaliza com conferência), **Mover** ⬆️⬇️ na rota, **Pesquisar no Google**,
  **Excluir** (com Desfazer), GPS padrão/2ª opção/Lista
  e três botões grandes de ícone — **Mapa, Entregue e Não entregue**.
  Ao marcar entregue/não entregue (na ficha, na próxima parada ou na lista),
  aparece a **notificação interativa** "Parada N: entregue/não entregue"
  colorida, com **Desfazer** restaurando o estado anterior e toque levando
  à parada; na ficha, a folha avança para a próxima pendente no
  **Avanço de parada automático** (⚙️ Configurações) ou fica na parada
  marcada no **manual**. A lista da rota mostra o resumo (paradas · km ·
  pendentes), linha do tempo e **✔️ Finalizar rota**; rotas salvas têm
  carregar/reiniciar, renomear, duplicar, compartilhar e excluir.
  Serve para verificar no mapa se alguma parada
  ficou fora do caminho antes de sair. Precisa de internet para desenhar as ruas;
  os pins e a lista funcionam offline.
- **Navegação**: **🧭 Navegar** joga direto no **GPS padrão** escolhido no
  menu ☰ (**🧭 GPS padrão**): **Google Maps de padrão**, com o **Waze como
  2ª opção** na ficha/lista — ou o contrário, se ele escolher Waze no menu.
  Sem botão de carro separado, porque é o mesmo direcionamento do Maps.
  Botão abre a rota no Maps
  (o Maps aceita 10 paradas por vez — abra de novo para as próximas).
- **Importação do arquivo de rota (Excel/CSV/ODS)**: reconhece as colunas
  `AT ID, Sequence, Stop, SPX TN, Destination Address, Bairro, City,
  Zipcode/Postal code, Latitude, Longitude` — mas não fica preso a esse
  modelo: ao abrir qualquer planilha, o **mapeamento manual** mostra todas as
  colunas (letra, título e exemplos) e o usuário indica onde está cada
  informação (endereço, bairro, cidade, CEP, código, Stop, número da ordem do pacote (Sequence),
  latitude/longitude, nome, telefone, pacotes, janela, observação); colunas
  conhecidas vêm pré-selecionadas para conferir/ajustar, e o mapeamento indicado fica salvo neste aparelho: na próxima planilha do mesmo formato ele já vem preenchido do jeito que o usuário indicou. Cada linha/pacote
  vira **uma parada só com vários pacotes** — a quantidade de paradas diminui
  (no arquivo real dele: 107 pacotes em 80 paradas). O agrupamento é pelo
  endereço exato, nunca pelo `Stop`, que pode juntar casas diferentes.
  Rota já importada se agrupa sozinha ao atualizar. Inicialmente na
  ordem do pacote (`Sequence` é o número da ordem do pacote; otimizar muda a
  posição na rota sem apagar esse número, que fica visível na lista, no mapa,
  na busca/localizador, no WhatsApp e no CSV), com código para
  busca/etiqueta/localizador, endereço com
  bairro/cidade/CEP e **latitude/longitude da planilha**. No mapa, pacotes no
  mesmo ponto aparecem como pin **+N**. Duração padrão por parada: 2 min.
  Reimportar o mesmo arquivo avisa pelos códigos já presentes. Ao importar,
  mostra quantas paradas e quantos pacotes entraram.
- **Ponto de partida pesquisável e padrão por usuário**: ao digitar o
  endereço de partida (e o endereço manual da parada), os **resultados da
  busca aparecem para tocar** (buscando / nenhum resultado / erro nomeados);
  escolher, salvar ou usar o GPS grava como **partida padrão daquele
  usuário** — fica valendo em rota nova e dia novo até ele trocar
  manualmente, e **pode variar para cada usuário** — cada um tem a sua
  particularidade. A partida padrão tem **ponte segura no Firebase**
  (`usuarios/{uid}.partidaPadrao`): vale em qualquer aparelho, só o
  próprio usuário grava a dele e as regras validam formato e faixa de
  latitude/longitude; a rota em si continua só no aparelho.
- **Controle de pacotes**: quantidade por parada, total do dia e entregues.
- **Etiqueta/código**: lê código de barras/QR pela câmera (quando o navegador suporta) e
  avisa se a etiqueta já está na rota; sem suporte, digita o código.
- **Cliente**: nome, telefone com botão WhatsApp, janela de horário e observação por parada.
- **Diferenciais dos similares pesquisados** (Spoke/Circuit, Optiroute, Routific — funções,
  sem copiar marca/visual): adicionar por voz, entregas × coletas separadas, chegada estimada
  por parada com alerta de atraso da janela, pausa/descanso programada, mover parada para
  "ser a próxima", comprovante de entrega (quem recebeu + motivo de não entrega),
  aviso ao cliente no WhatsApp com chegada estimada, localizador de pacote pela etiqueta
  (indica o saco; marcar carregado é só na Organização dos Sacos), detecção de endereço
  duplicado na importação, modelo de planilha,
  importação Excel/ODS, rotas salvas reutilizáveis e custo estimado de combustível.
- **Ajustes**: velocidade média, tempo por parada, fator de rua, voltar à partida,
  cidade padrão, pausa programada, combustível/consumo, GPS padrão no menu
  (Maps de padrão, Waze como 2ª opção), evitar pedágios/balsas no Maps, vibrar ao entregar e manter a
  tela ligada durante a rota.
- **Página inicial em dois estados**: sem rota para o dia, ela só pede
  **📋 Importar lista** ou **➕ Inserir manualmente** — esses botões só
  aparecem antes de importar; com a rota do dia importada, importar/editar
  e adicionar manualmente ficam no menu ☰ (**Editar rota** / **Adicionar
  manualmente** / **Nova rota**). Assim que importa, a rota **já nasce
  otimizada**. As **informações de Rota de hoje nascem fechadas** (estado,
  progresso e cards de concluídas/tempo restante/já percorridos) e a **setinha** (igual à do card do perfil) expande/recolhe.
  No cabeçalho da rota, ao lado da setinha, ficam só os ícones
  **🧺 Organização dos Sacos** e **✨ Otimizar rota**
  (enquanto houver otimização o botão fica liberado; quando otimizar não
  acha mais melhoria, ele bloqueia — **Rota já otimizada** no título do
  botão — e libera
  sozinho quando algo muda — entregar, adicionar, excluir, reordenar ou
  trocar a partida),
  o card **▶️ Próxima parada**, o **mapa embutido com a rota formada e
  otimizada**, em **janela mais alta** para os pins não ficarem apertados
  (o botão de **tela cheia fica dentro do card do mapa**; zoom/arrasto
  **destravados** — sem movimentação, fica enquadrado na rota geral;
  tocar num item abre a **ficha ampla** na tela, sem espremer), e
  embaixo os **cards na ordem otimizada: um card separado para cada
  pacote** (ordem do pacote e ID/código).
- **🧺 Organização dos Sacos**: janela própria com **← Sair**. A separação
  é **por parada** (de 5, 10, 15, 20, 25 ou 30 em 30 **paradas**, ou outro
  número de paradas por saco) — todos os pacotes de cada parada vão juntos
  no saco dela. Cada saco **nasce fechado** com o cabeçalho **🧺 Saco 1 /
  Ordem 1 a 10 | Paradas 1 a 10** e o **+** abre os pacotes dentro dele.
  Ordens do pacote (Sequence) variadas geram alerta para **não colocar
  pacote em saco errado**. Dentro, pacotes na ordem da rota, com
  **🚚 Carregar saco/✅ Carregado em lote** por saco (e por parada ao abrir o saco no +)
  e filtro todos/só pendentes. Nos cards da lista não há Carregar nem Foto.
- **Concluir e virada do dia**: rota concluída vai para os **relatórios**
  (Dashboard, com as paradas) e a página inicial fica livre para uma nova
  importação. Se a rota começou e não terminou, no outro dia, ao entrar no
  app, ele pergunta se **continua a rota anterior** (mantém todo o fluxo)
  ou **devolve os não entregues** (os detalhes do procedimento ficam no
  **ⓘ** no fim do título da janela, fechados até tocar) — devolvendo, eles fecham como
  **🏭 Devolvidos Galpão**, a rota vai aos relatórios e a inicial volta
  para inserir nova rota.
- **Montar a rota**: passos 1 Importar → 2 Conferir colunas → 3 Otimizar;
  área de upload grande para tocar ou arrastar e soltar o arquivo, formatos
  Excel/CSV/ODS, nome do arquivo escolhido, colar lista recolhível,
  ferramentas (etiqueta, voz, modelo, localizar) em grade e preenchimento
  manual depois, com rótulo em cada caixa.
- **Menu lateral (☰, os 3 pauzinhos)**: páginas agrupadas e limpas — **Rota do
  dia**, **Relatórios** e **Conta e ajustes** — cada item com descrição curta do
  que faz e contador ao vivo (faltam, paradas, entregues, partida localizada).
  Os demais detalhes ficam dentro dele —
  **📊 Dashboard e relatórios** (resumo completo do dia, WhatsApp/CSV/imprimir/
  backup), adicionar/importar paradas, ponto de partida e GPS, mapa, ações da
  rota, gerenciador de usuários, **⚙️ Configurações** (ajustes, histórico e
  rotas salvas), tema, instalar aplicativo e bloquear agora. Abrir um item
  mostra só aquela parte, com **← Início** para voltar.
- **Acesso controlado pelo Firebase** (projeto `levrota-bfb21`):
  Authentication com **e-mail/senha** (olho para mostrar, esqueci a senha;
  se algo der errado no login, o motivo aparece fixo no card e na
  notificação por cima da tela de bloqueio; ao atualizar já logado,
  mostra só “Conferindo seu acesso…” e abre direto na página inicial,
  sem piscar a página de login) e
  perfil no Firestore, banco nomeado **`levbase`** (`usuarios/{uid}`; o
  LevRota abre esse banco pelo `databaseId` da configuração — sem o nome, o
  SDK abriria o banco `(default)`, onde as regras não estão). Cadastro novo nasce **em análise**; só administrador liberado tem a **gestão completa** no
  gerenciador: resumo (usuários/em análise/em teste/pagos/aguardando pagamento/administradores), busca,
  filtros, em análise primeiro, habilitar teste, virar pago, bloquear (corta de longe), trocar
  papel, corrigir o nome, enviar redefinição de senha e excluir o perfil
  (sem bloquear/excluir/mudar o próprio papel), **encerrar a sessão** de
  quem está logado e mudar a **quantidade de logins simultâneos** de cada
  usuário (**🔢 Limite de logins**, padrão **1** — o administrador aumenta
  se a pessoa comprar mais acessos). Cada aparelho logado tem um documento
  em `sessoes/{uid}__{sessaoId}`; passar do limite **derruba o login mais
  antigo na hora**, com o motivo na tela, então o mesmo usuário não fica
  logado em vários celulares/pessoas além do limite comprado. Diminuir o
  limite encerra o excesso na hora. Sair/bloquear libera a sessão.
  Regras em `firestore.rules`: ninguém se libera
  nem vira administrador sozinho, e a senha nunca fica no Firestore. A rota
  continua neste aparelho/offline, separada por conta; no primeiro login, se
  só havia um usuário local, a rota dele acompanha a conta. Bloqueia após
  15 minutos sem uso ou pelo botão **🔒 Bloquear agora** (sai da conta).
  O app Web já está registrado no projeto e a configuração pública dele
  (`apiKey`/`appId` e demais identificadores) já está implantada em
  `js/firebase-config.js` — são identificadores públicos, a proteção fica
  nas regras do Firestore e no Authentication. Se um dia a configuração
  for removida, volta a valer o controle local anterior (administrador com
  senha neste aparelho, hash com sal PBKDF2, exportar/importar usuário).
- **Gerenciador de usuários, teste e mensalidade editável (padrão R$ 29,90/mês)**: com
  Firebase, o administrador vê resumo (usuários/em análise/em teste/pagos/
  aguardando pagamento/receita mensal/administradores), busca e filtros
  (⏳ Em análise, 🧪 Teste, ✅ Pagos, 💳 Aguardando pagamento), e por
  usuário: **🧪 Habilitar teste de 3 dias** (uma vez, a partir da análise),
  **✅ Virar pago** (escolhe o prazo que a pessoa pagou, de 1 a 12 meses;
  a contagem começa no dia em que ele altera para pago), **📅 Vencimento** para ajustar a data, bloquear, trocar
  papel, nome, senha, limite de logins e excluir. Status, teste, dia em
  que virou pago e vencimento ficam em `usuarios/{uid}`
  (`statusPagamento`, `testeAte`, `pagoEm`, `assinaturaAte`) e cada
  pagamento entra em `historicoPagamentos` (dia/mês em que virou pago,
  válido até e valor), visível no card do usuário para controle dos
  pagamentos anteriores; só o administrador grava — ninguém se dá teste
  nem vira pago sozinho. Acabou o teste ou venceu a mensalidade, o
  motorista cai na tela de bloqueio com o **WhatsApp do administrador
  clicável** (mensagem pronta com nome, e-mail e status dele) para
  adquirir/renovar; pagando, o administrador vira pago de novo.
  Administrador é isento; perfil antigo liberado sem vencimento continua
  entrando até o administrador virar pago. Pagamento é manual (Pix
  combinado fora do app) — não há gateway/cobrança automática. Sem
  Firebase, cria/edita/redefine senha/exclui/exporta/importa neste aparelho.

## Ligar o Firebase (uma vez, no console)

1. ~~**Authentication** → método **E-mail/senha**~~ — **já feito**: ativado e
   com o usuário do dono criado.
2. **Firestore Database** → banco nomeado **`levbase`** já criado. As
   regras de `firestore.rules` foram publicadas nele em 28/12/2026, mas
   **precisam ser republicadas** com as partes da sessão única, do teste de 3 dias e do pagamento
   (`sessoes/{uid}__{sessaoId}`, `limiteSessoes`, `statusPagamento`, `testeAte`, `pagoEm` e `historicoPagamentos`): Firestore → banco `levbase` → Regras → colar o
   `firestore.rules` atual → Publicar (ou
   `firebase deploy --only firestore:rules`, que o `firebase.json` aponta
   para o `levbase`). Sem republicar, o login não abre e mostra o motivo.
3. ~~Registrar o app Web e colar a configuração~~ — **já feito**: app Web
   registrado no projeto e configuração pública implantada em
   `js/firebase-config.js`. Nunca colar senha, chave privada ou conta de
   serviço no código.
4. **Authentication → Configurações → Domínios autorizados** → adicionar
   `tfasilva.github.io`.
5. Abrir o LevRota atualizado, **entrar/criar conta** com o e-mail do dono e,
   uma única vez no console do Firestore (banco `levbase`), no documento
   dele em `usuarios`, trocar `papel`
   para `administrador` e `liberado` para `true`. Daí em diante ele libera e
   bloqueia pelo próprio LevRota.
- **Dia a dia**: **pesquisar e adicionar** (digitando ou por voz; não achou na
  rota, o texto vira parada nova localizada com conferência), cabeçalho do
  planejamento com nome da rota/dia da semana, paradas, distância, **Editar
  planejamento** e a **Partida** na linha do tempo, subir/descer manual,
  resumo no WhatsApp, exportar CSV, imprimir, backup/restaurar, histórico
  dos dias encerrados.
- **Nova rota** com nome opcional e tempo nas paradas; **tema Sistema**
  (acompanha o aparelho), claro ou escuro; **unidade de distância** em
  quilômetros ou milhas; **camadas do mapa** ruas/satélite; aba **Agenda**
  da ficha editável (janela, prioridade, quem recebe, observação); conta e
  ajuda nas Configurações (sair/bloquear, WhatsApp, solicitar exclusão).

## Como usar no celular

1. Abra o endereço do GitHub Pages deste repositório no Chrome do celular.
2. Menu ⋮ → **Adicionar à tela inicial / Instalar aplicativo**.
3. Toque no usuário no topo para criar/trocar usuários, se for compartilhar o aparelho.
4. Defina o ponto de partida (🎯 Meu GPS) e importe as paradas — a rota já nasce otimizada. Toque em **🧺 Organização dos Sacos** para separar os sacos por parada antes de carregar.
5. Na tela inicial, sem abrir nada, já aparece quantas paradas faltam, a
   chegada estimada, o km que falta e a barra de progresso, nos cards
   coloridos por assunto (paradas, tempo e distância); a **setinha** da
   **Rota de hoje** abre só o complementar (concluídas, tempo restante e
   já percorridos), sem repetir o resumo rápido. Tocando no endereço da
   **Próxima parada**, abre a ficha dela no mapa (lado da rua).
6. Em cada parada, o card é prático e só com ícones, sempre nesta ordem:
   **Mapa** (navega no GPS padrão — Maps, ou Waze se escolhido no menu),
   **Entregue** e **Não entregue**. O botão do estado atual fica aceso e,
   tocando de novo nele, a parada reabre. O resto (2ª opção de GPS, WhatsApp,
   virar a próxima, subir/descer/excluir) fica no **••• Mais ações** do card.

## O que os similares têm e o LevRota não promete

Navegação interna passo a passo, mapa de ruas offline completo, trânsito em tempo real na
otimização, rastreamento ao vivo para uma central/equipe e notificações automáticas por
SMS/e-mail exigem aplicativo nativo/servidor pago. No LevRota o GPS é o Waze/Maps de cada
parada (que já tem trânsito), e o aviso ao cliente sai pelo WhatsApp com um toque.

## Conceito da rota

Rota **aberta**: começa no ponto de partida e termina na última entrega, em pontos
distintos — sem voltar ao começo. A otimização combina várias construções (serpente por
faixas da grade entregando no caminho, vizinho mais perto, inserção mais barata e mais
longe, trecho de rua em sentido único pelo número da casa e varredura por setor) e refina
com busca local (2-opt, relocar parada e trecho de 2–3 paradas, trocar pares) e
perturbações, julgando o custo completo: km por quadras + voltar à mesma rua + inverter o
sentido dos números e do deslocamento + atrasar janela de horário. Prioridade alta vem
primeiro. No meio
do dia, reotimizar parte de onde o motorista está (GPS ou última entrega) e parada nova
entra na posição de menor desvio. Os sacos seguem a ordem otimizada, por parada.

## Honestidade das estimativas

Km e tempo são **estimativas**: distância por quadras entre os pontos (grade de ruas do
bairro, com fator de rua ajustável, padrão 1,30) e velocidade média ajustável. Não é o km exato do trajeto nem
considera trânsito — para isso o Waze/Maps de cada parada manda. O **km pelo GPS** é o
percorrido real medido pelo aparelho enquanto o percurso está iniciado.
Endereços são localizados pelo serviço gratuito OpenStreetMap/Nominatim (precisa de internet
nessa etapa; o resto funciona offline) **com conferência** de rua/nome, número, cidade e CEP:
resultado ambíguo ou divergente fica **sem ponto** (navega pelo endereço) em vez de chutar um
lugar errado. Coordenada da planilha fora do Brasil não entra como ponto e latitude/longitude
trocadas são corrigidas quando a troca cai no Brasil.

## Publicação

GitHub Pages direto da branch `main`, pasta raiz — sem workflow.
Se o Pages ainda não estiver ligado: Settings → Pages → Source: **Deploy from a branch** → Branch: **main** / **(root)** → Save.
