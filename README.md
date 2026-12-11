# Sexta-Feira

Assistente pessoal de desktop no espírito da FRIDAY do Homem de Ferro — voz feminina em português, esfera de redes neurais que reage à conversa, acesso real ao Mac e à internet, e um cérebro no Obsidian que aprende com os erros.

Ela se chama **Sexta-Feira** desde 25/11/2026; antes era a **E.V.E** ("Ivi"). Nome e pronúncia continuam configuráveis: o nome aparece na janela, a pronúncia é o que a voz lê em voz alta. Na primeira abertura depois da troca, quem ainda estava com o nome padrão antigo passa para o novo (`renomearParaSextaFeira` no `main.js`); nome escolhido à mão fica.

**O que NÃO mudou de nome, de propósito:** a pasta de dados (`~/Library/Application Support/E.V.E/`, com as chaves, o histórico e os lembretes), o log (`~/Library/Logs/E.V.E/eve.log`), o bundle id (`com.matheus.eve`) e o certificado de assinatura. Trocar qualquer um deles faria ela abrir sem chave ou o macOS pedir todas as permissões de novo. O cofre do Obsidian, esse sim, passou de `E.V.E/` para `Sexta-Feira/`: a pasta é **renomeada** (não copiada) na primeira abertura, e só se a nova ainda não existir.

É um **aplicativo nativo do macOS**. Não abre navegador, não sobe servidor, não tem URL.

## Instalado em

`~/Applications/Sexta-Feira.app` — abra pelo Launchpad, pelo Spotlight (⌘Espaço → "Sexta-Feira"), com dois cliques ou pelo **olho na barra de menus**. A instalação apaga o `E.V.E.app` antigo, que abriria o mesmo app com os mesmos dados.

Fechar a janela só a esconde: ela continua no olho da barra de menus, ouvindo o ⌥Espaço e avisando lembretes. O menu do olho tem abrir, falar, nova conversa, silenciar a voz e sair. O ícone é uma imagem *template* (`assets/trayTemplate*.png`): o macOS pinta de claro ou escuro sozinho.

O ícone do app vem da arte em `assets/logo-original.png`; `build/make-icon.swift` recorta o quadrado, aplica a máscara de cantos da Apple e gera o ícone do app e o da barra de menus. Dentro da tela a logo e o avatar das respostas são outro desenho: o olho em **vetor** (o `<symbol id="olho">` no `index.html`), que segue a cor do tema e fica nítido em qualquer tamanho — a foto do ícone parecia um adesivo colado na interface. O `pack.sh` refaz o `.icns` quando a arte muda.

## Primeira vez

1. Ela pede uma **chave de API**. Cole e clique em Conectar; fica salva só neste Mac, em `~/Library/Application Support/E.V.E/config.json`.

   | Motor | Onde pegar | Custo |
   | --- | --- | --- |
   | **Google Gemini** (recomendado) | aistudio.google.com › Get API key | **Grátis**, sem cartão |
   | Anthropic Claude | console.anthropic.com › API Keys | Precisa de créditos |

   Não há seletor de motor: ela reconhece pelo formato da chave (`AIza…` e `AQ.…` = Gemini, `sk-ant-…` = Claude). A configuração da versão anterior (E.V) é migrada sozinha.
2. O macOS vai pedir **Microfone** e **Reconhecimento de Fala**. Sem as duas ela não ouve.
3. Na primeira vez que ela for controlar outro app (tocar música, mandar mensagem, mandar arquivo para o Lixo), o macOS pede **Automação**. Autorize.
4. Como o app não é assinado com conta de desenvolvedor Apple, pode aparecer um aviso na primeira abertura: clique com o botão direito › **Abrir** › **Abrir**.

## A tela

Desde 25/11/2026, o layout das conversas do Claude, em três faixas:

- **Esquerda — conversas.** Nova conversa (⌘N, também ⌘K), configurações (⌘,) e a lista das conversas. Clicar numa antiga a reabre; a que estava aberta fica guardada (`chats.js`: o `historico.json` continua sendo a aberta, e o `chats.json` guarda as outras inteiras — trocar nunca apaga nada). Duplo clique no título lá em cima renomeia.
- **Centro — o chat.** A mensagem dele numa bolha à direita, a resposta dela em texto corrido com o olho ao lado, as ferramentas usadas como linhas discretas (`⚙ web search`). Conversa vazia mostra o olho, uma saudação e sugestões. O compositor é a caixa arredondada embaixo: anexar, silenciar a voz, microfone e enviar.
- **Direita — o painel dela.** A esfera de redes neurais (clique para falar), o estado, o **contexto da conversa**, o monitor do sistema (compacto: duas colunas, detalhe no passar do mouse, e medida que o Mac não informa some) e o uso dos agentes. A esfera tem um contorno desenhado (o limbo) e perspectiva menos curta: antes só a malha da frente aparecia e a figura lia como oval. O botão no canto da barra lateral esconde o painel; em janela estreita ele flutua.

O tema padrão é o **Sexta-Feira**: preto neutro com o ciano do olho. Todos os temas escuros são quase pretos; verde, âmbar e vermelho são os mesmos em todos (são sinal, não decoração). As **barras têm cores próprias** (`--barra-ok`, `--barra-meio`, `--barra-alto`), vivas nos dois modos: as do texto, no claro, precisam ser escuras para ler, e numa barra isso virava lama. As configurações são uma janela por cima do app, com as abas à esquerda.

O campo de escrever **cresce com o texto** até um teto e então rola. Campo de uma linha escondia o que você acabou de escrever assim que passava da largura — que é exatamente quando reler importa. **Enter** envia, **⇧enter** quebra linha.

Arquivo entra de três jeitos: arrastando para o compositor (o alvo é o lugar onde você ia escrever, não um retângulo tracejado à parte), pelo clipe, ou **colando uma imagem** — um print do ⌘⇧4 vai direto. Imagem colada não tem caminho no disco, então o conteúdo é gravado num temporário antes de virar anexo.

Tudo que ela fala aparece escrito no registro, com as ferramentas usadas logo abaixo da fala (`⎿ web_search`).

## Arquivos para ela olhar

Arraste um arquivo para a janela, ou clique na área de arquivo. Ele vai junto com a sua próxima mensagem — falada ou escrita.

| Tipo | O que acontece |
| --- | --- |
| imagem (png, jpg, webp, gif, heic) | ela olha a imagem de verdade; HEIC é convertido antes, porque os modelos não leem esse formato |
| pdf | o texto é extraído **aqui no Mac** (com OCR se for escaneado) e o arquivo também vai inteiro para quem lê PDF — ver a seção de PDF |
| texto, código, csv, json, log… | o conteúdo entra na mensagem (até 120 mil caracteres) |
| qualquer outro | ela recebe o caminho no disco e usa as ferramentas |

Limite de 8 MB para imagem. PDF acima disso ainda é lido: o arquivo não viaja, mas o texto extraído aqui vai.

## Usando

| Atalho | O que faz |
| --- | --- |
| **espaço** | fala com ela (segure e solte para enviar, ou dê um toque e ela ouve até você calar) |
| **arrastar arquivo** | anexa à próxima mensagem |
| **⌥espaço** | chama de qualquer aplicativo, mesmo com a janela atrás |
| **enter** | envia o que você digitou |
| **esc** | interrompe a fala e fecha o microfone |
| **⌘M** | muda a voz (ela continua respondendo por escrito) |

A janela abre **grande** — 88% da largura útil da tela, até 1500px — e guarda o tamanho que você deixar, inclusive maximizada. Antes eram 780×860 fixos, que num monitor grande obrigava a redimensionar toda vez.
| **⌘K** | limpa a conversa |
| **⌘,** | configurações |

**Mudo** é o botãozinho `voz on` / `voz off` ao lado de *interromper*, ou ⌘M. Não é a mesma coisa que interromper: aquele cala a frase de agora, este cala todas as próximas até você desligar — e ela segue respondendo por escrito na conversa. Ligar o mudo no meio de uma fala cala na hora, e nada de áudio é gerado, então também não gasta cota da ElevenLabs.

Clicar na esfera faz o mesmo que o espaço. Tudo que ela fala também aparece escrito na conversa — e a conversa continua lá quando você reabre o app.

**Quanto tempo ela espera você terminar** (Configurações › Geral) é regulável de 1 a 6 segundos. O cronômetro do silêncio é renovado pelo **microfone**, não pelo reconhecedor de fala: enquanto houver voz, a frase não acabou. Antes a escuta fechava em pausas de respiração, porque dependia de o reconhecedor mandar um resultado parcial — e ele atrasa.

**Dois modos de microfone** (em Configurações › Geral):

- **Aperte e fale** — o microfone abre com o espaço e fecha sozinho quando você para de falar.
- **Sempre aberto** — o microfone fica ligado e a conversa segue sem você apertar nada, até você desligar (espaço, Esc ou o botão). Enquanto ela fala, o microfone pausa — senão ela transcreveria a própria voz.

Exemplos: *"abre o Spotify"*, *"quanta bateria eu tenho?"*, *"pesquisa quanto está o dólar hoje"*, *"lê esse link pra mim"*, *"cria um arquivo de notas na mesa com a lista de compras"*, *"me lembra de ligar pro dentista amanhã às dez"*, *"manda mensagem pro João dizendo que vou me atrasar"*.

## O monitor dos agentes

Abaixo do monitor do sistema, na coluna da esquerda: quanto cada provedor de IA foi usado **hoje**.

Ele existe por um motivo prático — os planos gratuitos são medidos em **tokens por dia**, não em perguntas. Sem esse painel, a primeira notícia de que a cota acabou é ela parar de responder no meio de uma conversa.

Cada linha traz o provedor, uma etiqueta de situação (ativo, reserva, sem chave, ou quantos erros deu), o número de pedidos, os tokens gastos e o modelo que respondeu. Na ordem da corrente de socorro, para o painel mostrar quem substitui quem.

| | |
| --- | --- |
| **O número medido manda** | Os provedores informam o consumo junto da resposta — `usageMetadata` no Gemini, `usage` no formato OpenAI (`x_groq.usage` no Groq, que só manda se a gente pedir). Quando vem, é esse que vale |
| **"≈" quer dizer estimado** | Sem o provedor informar, estimamos por caracteres ÷ 4 e marcamos. Estimativa apresentada como medida é pior do que não ter número |
| **A barra prefere o saldo REAL** | Groq e companhia mandam o saldo da sua conta nos cabeçalhos de cada resposta (`x-ratelimit-remaining-requests` e amigos). Quando vem, a barra é esse número — a conta dele, da chave dele, agora. Tabela de plano gratuito copiada de blog envelhece e erra calada |
| **A janela sai de regra de três** | O mesmo cabeçalho significa coisas diferentes: no Groq, "requests" é por **dia**; na OpenAI, por **minuto**. A primeira versão lia o reset como "tempo até a janela virar" — e os cabeçalhos reais mostraram que está errado: com 999 de 1000 pedidos livres, o Groq respondeu `reset-requests: 1m26.4s`. Esses contadores são **balde furado**: o reset repõe o que foi *gasto*. A janela inteira é `reset × limite ÷ gasto`, e aí a conta fecha exata — 86,4s × 1000 = 24h; 547ms × 8000 ÷ 73 = 60s. Sem nada gasto não há o que deduzir, e o número não vira barra: barra de janela errada mente |
| **Teto publicado é o plano B** | Sem saldo informado, vale o teto que está documentado (Groq: 1.000 pedidos e 200 mil tokens por dia), e a barra mostra **o que aperta primeiro**. Esses vêm com "≈" e com a fonte no tooltip |
| **Sem teto nenhum, a barra é a fatia do dia** | NVIDIA e Gemini não informam saldo e não têm teto publicado confiável. Aí a barra mostra que fatia do consumo de hoje passou por ali — em cor neutra, e dizendo isso com essas palavras. Antes, esses provedores simplesmente não tinham barra, e o que mais trabalhava era o único sem nada desenhado |
| **O dia é o dia local** | Na verdade o Groq zera à meia-noite UTC e o Google à do Pacífico. Seguir cada fuso daria um painel ilegível, então é "hoje", não "restante exato" |

O consumo sobrevive a fechar o app, e dado de outro dia vira zero em vez de ser somado ao de hoje. Passe o mouse na barra para ver de onde o número veio.

### Histórico por papel (06/12/2026)

Embaixo dos provedores, uma tabelinha responde outra pergunta: **quem gasta o quê, hoje e desde quando começou a contar**. Veio de um reel que mostrava o custo de cada parte de um assistente (voz, roteador, pensamento); aqui as partes são as da Sexta-Feira:

| Papel | O que conta |
| --- | --- |
| **ação** | tokens da nvidia, que decide e age (no cérebro de uma voz só, tudo cai aqui) |
| **conversa** | tokens do groq/qwen, que escreve a resposta sem ferramenta |
| **reserva** | tokens da voz de reserva; a linha só aparece depois que ela trabalhou |
| **voz** | caracteres sintetizados pela ElevenLabs, que é a unidade da cota mensal dela; a voz do macOS é de graça e não entra |
| **rede dela** | respostas da rede de linguagem, que não gastam token nenhum |
| **roteador** | quantos pedidos a rede mandou ao modelo rápido (leve) e ao forte; decide sem token |

O papel vem de `comPapel` no `CerebroDeDuasVozes` (brains.js): cada voz devolve o uso marcado com o seu. Pedido que deu erro não entra no histórico (não gastou cota); no provedor ele continua aparecendo como erro. O "hoje" zera com o dia, o total e o "desde" atravessam os dias, no mesmo `agentes.json` de antes. Ficou de fora, de propósito, o custo em dólar: os provedores dele são gratuitos, e um preço hipotético no painel seria um número que não acontece.

## O monitor do sistema

Coluna da esquerda, atualizada a cada 2 segundos: CPU, memória, GPU, disco, rede, bateria e temperatura, mais tempo ligado, número de processos e versão do sistema.

As barras são **um trilho só, de pontas arredondadas** (até 25/11/2026 eram fileiras de blocos no estilo btop). A cor do preenchimento é a do nível e muda com transição: verde até 50%, âmbar até 80%, vermelho acima. A bateria é a exceção: nela cheio é bom, então a escala inverte. As barras dos agentes seguem a mesma regra; a "fatia do dia" (provedor sem teto conhecido) fica numa cor neutra, porque ali cheio não quer dizer acabando.

De onde vem cada número:

| Medida | Fonte | Observação |
| --- | --- | --- |
| CPU | contadores de ticks do kernel (`os.cpus()`) | somar `ps -o %cpu` daria a média de vida de cada processo e números como "199%" |
| Memória | `vm_stat` | "em uso" = ativa + wired + comprimida, como o Monitor de Atividade |
| GPU | `ioreg` (`Device Utilization %`) | única fonte sem instalar nada; onde o driver não publica, fica só o modelo |
| Disco | `df` em `/System/Volumes/Data` | no APFS a raiz é selada e mostraria 20% |
| Rede | diferença entre duas leituras do `netstat -ib` | escala logarítmica na barra, até ~16 MB/s |

**A leitura tem três velocidades.** Ler tudo a cada 2 segundos custava ~58 ms de CPU — 2,9% de um núcleo, com o aplicativo aberto o dia inteiro. Agora cada número vai na cadência da própria natureza:

| | o quê | com que frequência |
| --- | --- | --- |
| rápido | CPU, memória, GPU, rede | toda leitura (2 s) |
| lento | bateria, disco, nº de processos, temperatura | a cada 5ª leitura (~10 s) |
| fixo | nome da GPU, versão do macOS | uma vez só |

A barra de bateria não anda mais depressa por ser lida cinco vezes mais, e a versão do macOS era um comando por amostragem para devolver sempre a mesma string. Medido depois: mediana de **~33 ms** por leitura, contra ~85 ms no ciclo completo. O painel já não atualizava com a janela escondida.
| Bateria | `pmset -g batt` | |
| Temperatura | — | o sensor do SMC exige root; fica **n/d** em vez de número inventado |

Os mesmos números entram no contexto dela a cada pergunta — por isso ela responde "sua memória está em 57%" sem gastar uma ferramenta.

## O que ela pode fazer

24 ferramentas, agrupadas:

- **Computador** — rodar comandos, controlar apps por AppleScript, abrir qualquer coisa, ler/escrever/editar arquivos, mandar para o Lixo, listar pastas, procurar no disco pelo Spotlight, ler o estado da máquina, área de transferência.
- **Internet** — pesquisar na web (corrente de buscadores, com as fontes) e ler o texto de qualquer página, inclusive as que bloqueiam robô.
- **Navegador** — abrir um sistema web com o seu login (o do trabalho, por exemplo), ler as telas, clicar, preencher e aprender o sistema inteiro para o cofre. Ver "O navegador dela".
- **Documentos** — ler PDF do disco, inclusive escaneado (OCR).
- **Avisos** — notificação do macOS na hora, e lembretes que disparam notificação + fala na hora marcada (sobrevivem a fechar o app; se a hora passou com ele fechado, ela avisa assim que abre, dizendo que atrasou).
- **Memória** — consultar e escrever processos e fatos no cofre de `.md` (seção acima).
- **Skills** — abrir o roteiro de uma skill, criar uma nova, e salvar a conversa num `.md` do cofre.
- **Mensagens** — iMessage e e-mail pelo Mail, e WhatsApp (ela abre a conversa com o texto pronto e dá o enter pelo System Events). Em todos os casos ela lê em voz alta para quem vai e o texto inteiro, e só manda depois do seu sim.

## Modo tarefa: ela vai até o fim

29/11/2026: "faça com que ela possa ler tudo de uma vez/fazer as tarefas dela de uma vez em vez de ficar me perguntando". Um pedido tem 16 passos; o `/conhecer-matheus` pedia "Continua" a cada 16 páginas. Agora, quando o pedido é uma **tarefa** (skill pelo menu "/", "lê tudo", "leia todas", "de uma vez", "sem parar", "não precisa parar/perguntar", "cada tela", "todas as páginas", e o "Continua" de um pedido assim), ela tem **até 120 passos** e segue sem perguntar. Pedido comum continua com 16. Os freios, em código (`prazoDoPedido` no `brains.js`):

| Freio | Por quê |
| --- | --- |
| 6 ferramentas seguidas com erro → para e conta onde parou | 29/11, 18:15: 16 "não existe" seguidos num pedido |
| 15 minutos | tarefa que não termina não pode prender a conversa |
| Esc | como sempre |

Num pedido longo o histórico de DENTRO do pedido também encolhe: os resultados mais velhos ficam com 1.500 caracteres e os 8 últimos inteiros, senão cada página lida voltaria em todo pedido seguinte à nvidia. `test/tarefa.test.js`.

**Junto, do mesmo log:** a guarda de "nota parecida" recusava as notas por assunto da skill ("notion-estudos" parecia "notion-hobbies-e-gostos") porque todo `quando:` diz "ele **perguntar** sobre... de **Matheus**"; palavra que está no `quando` de 40%+ das notas não conta mais. Página do Notion pedida com nome errado (o antigo, ou inventado pelo padrão) é procurada pelo pedaço do id e pelo título. E a ferramenta `notion` aceita o id no campo da busca e lê do cofre a página já copiada, sem ir ao Notion.

**Andando em círculos (29/11/2026, 22:43 a 23:01).** No segundo teste do `/conhecer-matheus` ela leu bem, mas travou em quatro voltas, e cada uma tem agora uma saída em código:

| Volta no log | O que o código faz agora |
| --- | --- |
| `anotar_memoria` de `fatos/notion-rotina` recusado sete vezes ("seria SUBSTITUÍDA": ficavam 40 a 49% do texto). Ela gravou cópias soltas no home e pediu para apagá-las | O texto da MESMA nota é **juntado**: tudo o que a nota dizia fica e as linhas novas entram no fim (`juntarNotas` no `memoria.js`), com `.bak`. Só o outro assunto (menos de 25% em comum) continua recusado |
| `display dialog` para perguntar se podia apagar, 30 s travado cada | `applescript` recusa janela de pergunta: pergunta é no chat, com `[opções]`. `rm` de arquivo continua pedindo o sim, e aponta o `trash_file` (Lixo, sem pedir) |
| "Vou ler base-1db6edae... já consultei." 70 vezes em 12 s | 8 frases repetidas seguidas cortam o pedido, e ela avisa que se enrolou (`REPETIDAS_PARA_CORTAR` no `main.js`) |
| `notion` com o nome da NOTA (`base-1db6edae`) na busca, e cada "Continua" começava pela mesma chamada | Nome de nota do cofre na busca abre a nota. O que falhou no pedido parado pelo freio volta recusado de cara no pedido seguinte; a **segunda parada seguida pelo freio encerra a tarefa**, sem botão de continuar (`depoisDoFreio` no `brains.js`) |

Também: `nome: "fatos/x"` sem `pasta` ia para `processos/fatos-x`; a pasta do nome agora vale.

**A fila de leitura é do código (29/11/2026, 23:25).** No terceiro teste ela não errou nada, mas releu as mesmas ~20 pastas ("📁", "💭") cinco, seis vezes cada, pelo `consultar_memoria`, pelo `read_file` e copiando para `/tmp`, e a nota de progresso DELA dizia "90 páginas lidas": foram 7 páginas de verdade e nenhum fato anotado. Duas causas: a pasta listava as páginas de dentro só pelo id do Notion, sem o nome da nota no cofre, então ela não tinha como chegar às páginas; e quem contava era ela. Agora:

- a pasta liga a cada página de dentro (`→ [[notion/paginas/…]]`), e o mapa põe as pastas no fim, numa seção própria (esquema 3 do `notionCofre.js`, que recopia sozinho na abertura);
- toda leitura de página do cofre (`consultar_memoria`, `read_file`, `notion` pelo id ou pelo nome da nota) passa por `filaDoNotion.js`, que devolve `leitura`: quantas de quantas páginas já foram lidas (as pastas não contam), e a `proxima` que falta, na ordem do mapa;
- reler a mesma página em menos de 20 minutos volta com aviso e só o começo do texto; 5 páginas sem anotar fato trazem um `lembrete`;
- o que foi lido fica em `<cofre>/notion/.lidas.json`, e página editada depois de lida volta para a fila. A skill `/ler-notion` (até 30/11 `/conhecer-matheus`) segue a `proxima` e não grava mais progresso. `test/fila-notion.test.js`.

**30/11/2026, 14:10 (quarto teste).** Ela leu umas 35 páginas e escreveu sete notas, mas só uma chegou ao cofre: duas `anotar_memoria` com o mesmo "já existe nota parecida" fizeram a guarda de "mesmo erro" recusar **toda** `anotar_memoria` seguinte, de outras notas, sem nada no log. Agora, nas ferramentas da memória, o erro conta por **nota** (`chaveDoErro` no `brains.js`), e toda recusa da guarda vai para o log. Também: nota de uma série (`notion-*`, com 2 ou mais irmãs) não é tomada por duplicata da irmã; a fila do Notion compara a **data de edição no Notion**, não a hora do arquivo (a recópia do esquema 3 no meio da leitura fazia tudo parecer novo); e o `relevantes` não abre página do Notion que é só índice ("Junho - 26", que só tem um link) e, no empate, prefere a nota de fatos.

## A rede que acha a nota (achaNota.js)

30/11/2026: "existe alguma forma dela ler o cérebro e aprender com ele?". A rede não entende texto como a nvidia; o que ela aprende bem é **achar**: dada a pergunta, qual nota do cofre abrir antes de a nvidia pensar. Era o ponto fraco: a busca antiga comparava as 4 primeiras letras, e "quem é o Marcelo" abria a linha do tempo ("marc" de março), enquanto uma página crua do diário que cita o nome vinte vezes passava na frente da nota que resume a pessoa.

- **Duas partes somadas:** BM25 com raiz de 5 letras (palavra rara pesa mais) e uma rede de uma camada oculta com softmax sobre as notas, treinada com o **próprio cofre**: o `quando`, o título, as seções, os nomes em negrito e as frases do corpo de cada nota viram exemplos de "pergunta → esta nota". A página crua do Notion começa atrás (peso 0,35) e dá menos exemplos que a nota de fatos.
- **Medido, não chutado:** `node scripts/medir-busca.js` (com `--erros` para ver quais erra) compara as buscas com 42 perguntas dele, que ficam em `~/Library/Application Support/E.V.E/avaliacao-busca.json` (dados reais: fora do repositório). Em 30/11: a antiga acertava a nota 32 vezes na 1ª posição e 35 entre as 2 abertas; a nova, 34 e 36. A rede sozinha subiu de 17 para 28 quando passou a aprender com o `quando`, as seções e os nomes. Mudou um peso? Meça de novo.
- **A trava continua:** só abre nota com palavra da pergunta no `quando`, título ou nome, ou com a rede muito certa e palavra em comum. "Valeu" e "oi, tudo bem?" não abrem nada.
- **Quando treina:** na abertura, em pedaços (sem travar a janela, ~2 s), e de novo um minuto depois de ela anotar uma nota ou de o Notion ser copiado. Até ficar pronta, vale a busca por raiz. `test/achaNota.test.js`.
- **A trava usa as raízes da rede também (30/11/2026):** "me fala da minha fé" não abria nada, porque "fé" não tem 4 letras. Agora vale a raiz de 5 letras (e palavra de 2), menos as palavras de conversa ("bom dia", "que horas são?", "me conta uma piada" não abrem nota: `DE_CONVERSA` em achaNota.js). Com as notas reescritas (família, Marcelo e Paiva com nota própria; empresa e intra sem chute), a medição foi para 36 de 42 na 1ª e 38 entre as 2 (antiga: 35 e 37), e 0 de 11 frases à toa abrindo nota.
- **Próximo passo possível:** aprender também com o uso (a nota que ela abriu e usou em cada pedido). O log de hoje não serve de gabarito: ela abria quase todas as notas em toda pergunta.

**30/11/2026, 14:59 — o índice cortava as notas sobre ele.** Com 37 notas o índice que viaja no prompt somava 4.960 caracteres para um teto de 3.600, e a ordem alfabética deixava de fora justo `fatos/notion-*`, os processos e o mapa do Notion. Agora cada linha vem sem o começo que toda nota repete ("ele perguntar sobre"), com até 100 caracteres, e na ordem do que importa (perfil, fatos, processos, Notion; aprendizados, que têm bloco próprio, por último). As notas foram ligadas por assunto (Relacionado, links no texto e o bloco "Como a vida dele se liga" no perfil), e as páginas do diário apontam, na seção Anotações, para a nota que as resume. A rede de busca lê só o texto visível dos links.

## Contexto de cada conversa

**Resultado de ferramenta antigo encolhe (29/11/2026).** Ele sentiu que "conversamos pouco e ela já perdeu o contexto". O log mostrou por quê: dois pedidos com 29 leituras de tela pelo navegador, de até 12 mil caracteres cada, guardadas inteiras no histórico. Só o último pedido passava dos 100 mil caracteres do teto, e a poda, que corta pelo começo, jogou fora tudo o que vocês tinham dito. Agora, a cada pergunta nova, o resultado de cada ferramenta dos pedidos ANTERIORES fica com os primeiros 1.500 caracteres (url, título, o que voltou) e uma marca de encurtado; o pedido em andamento fica inteiro. Vale para as três APIs (`encolherAntigos` no `brains.js`) e para toda ferramenta, não só o navegador: uma busca antiga também ocupava 4 mil caracteres para sempre. A leitura de tela do navegador também caiu de 12 para 6 mil caracteres.

O cérebro (o modelo) só lembra do que viu desde que começou. Isso acontece em três momentos: o app abriu, ele abriu uma conversa **sem cérebro guardado**, ou **o provedor secou** e outro assumiu no meio da tarefa. Em todos, a sessão da conversa marca `inicio`, e o prompt leva **"O FIO DESTA CONVERSA"**: as últimas falas que o cérebro atual não viu, com o título da conversa e a ordem de continuar a tarefa sem perguntar de novo. O fio tem até 24 falas e 5.000 caracteres (eram 12 e 1.800 até 26/11/2026); no Groq, que conta tokens por minuto, continua com 12 e 1.500 (`fioDe` em `brains.js`), porque cada caractere a mais ali é um a menos de histórico na voz de conversa.

Dois números diferentes, que o painel confundia:
- **O que fica guardado e na tela:** 300 itens por conversa (`TETO_ITENS` em `chats.js`). Eram 120, e uma tarde de conversa já marcava "120 de 120", porque cada resposta longa vira vários itens. É esse número que a barra "Contexto da conversa" mostra.
- **O que o agente lembra:** o fim da conversa até 100 mil caracteres, ~25 mil tokens (`TETO_HISTORICO`, eram 60 mil). O corte é por tamanho e por grupo (chamada de ferramenta junto com a resposta dela), nunca no meio. O Groq tem o teto dele, derivado do limite por minuto.

### Conversas simultâneas

Desde 26/11/2026 ela trabalha em mais de uma conversa ao mesmo tempo, como no Claude. Cada conversa tem a sua **sessão** (`sessoes.js`): o cérebro dela, as notas abertas, os botões e o estado do turno. **Trocar de conversa não cancela nada**: a que saiu continua, e a resposta entra **nela** (`chats.acrescentar`), não na que está aberta. Na barra lateral, um ponto pulsa ao lado da conversa em que ela ainda trabalha; quando termina, a tela avisa "Terminei em “…”" e, com a janela escondida, chega uma notificação que abre a conversa certa. Ela só fala em voz alta e só mexe na esfera pela conversa que está na tela. Voltar numa conversa recente traz o cérebro dela com o histórico inteiro (as 6 paradas mais recentes ficam guardadas; as que trabalham nunca saem); as mais antigas voltam com o fio.

Antes havia um cérebro só, e trocar de conversa o cancelava: em 26/11, 17:04, a pesquisa de notícias morreu assim.

**Como cada pedaço sabe de que conversa é:** o turno roda dentro de um `AsyncLocalStorage` (`sessoes.rodar`), então as ferramentas, o prompt e o `anotar` acham a sessão certa sem passar parâmetro. Fora de um turno (iniciativa, clique), vale a conversa aberta. A fila da fala roda fora (`sessoes.fora`), para não herdar a sessão de quem a acordou.

**A trava do sim continua no código:** o "sim" dito numa conversa **nunca** aprova o que a outra pediu, nem descarta o pedido dela (`Confirmacoes.quemPede` em `escolhas.js`; `test/escolhas.test.js` cobre). Esc e o microfone cancelam só a conversa da tela. `test/sessoes.test.js` simula a troca no meio de um pedido.

## Aprendizados: ela não repete o erro

Pedido dele em 25/11/2026 (`aprendizados.js`). Duas metades:

- **O que deu errado é do código.** Toda ferramenta que volta com erro entra em `aprendizados/erros-de-ferramenta.md` no cofre, agrupada (número e caminho não contam) e com quantas vezes aconteceu. O que se repete volta no prompt como alerta.
- **O jeito certo é dela.** Quando a fala dele parece uma correção ("não é isso", "tá errado", "eu te disse que…"), o prompt daquele turno manda ela fazer certo e gravar um aprendizado (`anotar_memoria`, pasta `aprendizados`): o erro, o jeito certo e o `quando:`.

Toda lição volta em **toda** pergunta, no bloco "O QUE VOCÊ JÁ APRENDEU" (até 1.400 caracteres, as mais novas primeiro). Lição que só mora no disco não muda comportamento.

## A trava da honestidade

Lição no prompt é pedido, não garantia: em 25/11/2026 ela respondeu "Tudo certo. Removi…" com três de quatro `trash_file` em erro, mesmo com a regra escrita. Então isso virou trava em código (`honestidade.js`). O `main.js` guarda cada ferramenta de **ação** do turno e o resultado dela; se alguma falhou e não deu certo depois com o mesmo alvo, e a resposta não admite falha nenhuma, o código acrescenta a correção na tela e na voz ("Correção: nem tudo deu certo. Não consegui mandar para o Lixo “Nox….dmg” (o Finder não respondeu)…") com os botões *Tenta de novo* / *Deixa assim*. Consulta que falha (busca, leitura) não entra, porque não é algo que ela fez. Cada vez que a trava age conta como erro dela no diário de aprendizados, e a repetição vira alerta no prompt.

**Falha resolvida não é falha (27/11/2026).** No log das 17:29–17:40, a trava corrigiu três respostas verdadeiras: a memória recusou um nome novo e mandou reescrever `CEREBRO`, e ela reescreveu; o `write_file` no cofre foi barrado e mandou usar `anotar_memoria`, e ela usou; um `find ~/.memoria` não achou nada. Agora a falha conta como resolvida quando a recusa indicou o caminho (o campo `use` do erro, ou o `nome "X"` da memória) e uma chamada seguinte deu certo **nesse** caminho e **nesse** alvo (`cerebro.md`, `CEREBRO` e `processos/cerebro` são a mesma nota). Comando que só olha (`find`, `ls`, `cat`, `grep`... sem `>`, `;`, `&`, `$(`, `-delete` nem `-exec`) é consulta, como `read_file`. Gravar outra nota, ou um `trash_file` que deu certo em outro arquivo, não resolve nada: `test/honestidade.test.js`, caso 8.

**Erro repetido para, e o campo trocado é corrigido (28/11/2026).** No log das 02:45 ("adicione um lembrete para quinta que vem") ela chamou `criar_lembrete_app` onze vezes com `texto`, que é o campo do `create_reminder`, em vez de `titulo`. O erro não dizia o nome do campo, então ela foi trocando o que podia, inclusive a data dele, de quinta para "em 10 minutos". Duas travas agora: o `executar` do `tools.js` corrige o campo obrigatório que veio com um nome conhecido (`APELIDOS_DE_CAMPO`: `texto`↔`titulo`, `path`→`filepath`…) e, se faltar de verdade, o erro diz o nome do campo e o que ela mandou; e a `guardaDeRepeticao` para a ferramenta que devolveu o **mesmo erro** duas vezes no pedido (`MESMO_ERRO_MAXIMO`), com o recado de não mudar o pedido dele para contornar. A correção da honestidade lista cada falha uma vez só (eram nove iguais). `test/argumentos.test.js`.

**Fim dos passos com resumo (28/11/2026).** Com 16 rodadas de ferramenta ela respondia "Executei vários passos e ainda não terminei" — cinco vezes seguidas lendo o Notion, sem dizer nada do que leu. Agora o último pedido vai sem ferramenta (`tool_choice: "none"`) e ela conta o que conseguiu e o que falta; os botões *Continua* / *Pode parar* vêm do sinal `onLimite`, não da frase. `test/limite.test.js`.

## O cérebro no Obsidian

Memória, aprendizados, conversas e skills são uma rede só. A nota `CEREBRO.md` liga os índices (`MEMORIA`, `APRENDIZADOS`, `CONVERSAS`); cada conversa salva termina com **Ligações** para as notas que ela abriu e os aprendizados que gravou naquela conversa. No grafo do Obsidian isso aparece como uma rede de neurônios conversando, e não como pastas soltas.

**Glossário (27/11/2026).** `GLOSSARIO.md` (`glossario.js`), ligado pelo `CEREBRO.md`, explica em português simples cada palavra que o cofre usa: fato, processo, assembleia, limiar, lembrança, fio, trava... É gerado a cada abertura e os números (limiares, tetos, validade das lembranças, iniciativas por dia) vêm das constantes do código, então não envelhece. Fica com `quando: nunca`, fora do índice que viaja nas perguntas. As conversas salvas têm título `# DD/MM/AAAA às HH:MM — Assunto`, e o índice `CONVERSAS.md` mostra o assunto no link (`[[arquivo|Assunto]]`), não o nome do arquivo.

**Travas no cérebro (27/11/2026).** `TRAVAS.md` (mesmo `glossario.js`) lista o que ela nunca faz sozinha, em cinco grupos: o sim dele, verdade, memória, o que a rede faz sozinha e iniciativa. Diferente do glossário, tem `quando:` de verdade ("ele perguntar quais são as suas travas, limites…"), então ela abre a nota quando ele pergunta e explica as próprias regras com os números certos, em vez de inventar. Os números saem das constantes que travam, e `test/glossario.test.js` confere também o que não é número: as condições de verdade das iniciativas (`FATO`), que `run_command` perigoso e `send_message` pedem o sim, e que a nota **não** diz que apagar evento ou gasto pede o sim (não pede: o que existe é id da lista, `.bak` e backup do livro).

**Notion (27/11/2026).** Ajustes › **Conexões** guarda a chave de uma integração interna do Notion (`notionKey`, testada com `/users/me` e uma busca ao salvar; vazio não mexe, `-` remove). A ferramenta `notion` (`notion.js`) é **só leitura**: sem `id` busca pelo título, com `id` ou link lê a página inteira (segue o cursor, entra em listas e toggles até 3 níveis, subpágina vira uma linha com o id) ou lista as linhas de uma base. O Notion só mostra o que ele compartilhar com a integração (na página: ··· → Conexões), e os erros dizem isso em vez de "não existe". Não está em `ACOES` da honestidade nem pede o sim: não age no mundo. Coube no teto de tokens encolhendo quatro descrições (2.798 tokens, 78 por ferramenta). `test/notion.test.js` roda contra um Notion falso local e confere que nenhum pedido escreve.

No primeiro uso (log de 27/11, 23:07–23:12) três coisas deram errado e viraram teste: com a chave salva e nada compartilhado, o aviso a fez pedir a chave **no chat** (agora o aviso diz que a chave já está conectada e que não se pede chave); a busca devolvia o link de cada página e ela lia com `read_webpage` (a tela de login do Notion, 16 s cada, 12 vezes) — agora a busca dá só o id com a dica, e `read_webpage` num link do Notion, com chave em Conexões, devolve `use: "notion"` e o id; e o `idDe` lia errado links como `Meu-Dashboard-253e…`, porque o "d" de Dashboard grudava no id.

## A memória dela (cofre do Obsidian)

A memória dela mora **dentro do cofre que você já usa no Obsidian**, numa subpasta `E.V.E/`. Ela descobre o cofre sozinha pelo registro do Obsidian (`obsidian.json`) e usa o mais recentemente aberto; sem nenhum cofre, cria um próprio em `~/Documents/E.V.E`. Para mandar noutro lugar, `memoriaDir` no `config.json`.

Isso não é detalhe: um cofre separado que o Obsidian nunca abre não é um segundo cérebro, é uma pasta solta no disco — foi assim que ela ficou, sem receber uma única anotação, até isto ser corrigido.

```
<seu cofre>/E.V.E/
  MEMORIA.md               ← mapa gerado, com links do Obsidian
  processos/backup-das-fotos.md
  fatos/meu-provedor.md
```

Se a memória mudar de lugar, as anotações vão junto, e a pasta antiga fica onde estava — apagar dado do usuário por conta própria não é mudança, é descuido. E dentro de um cofre que já existe ela **não** cria outro `.obsidian`: cofre aninhado não abre, só polui a árvore.

Cada arquivo é um **processo** (como fazer algo) ou um **fato** (algo que vale lembrar). No topo vai uma linha dizendo quando consultar:

```markdown
---
quando: ele pedir para fazer backup das fotos
---

# Backup das fotos

1. Conectar o HD externo
2. Rodar `rsync -a ~/Pictures /Volumes/HD/`
```

**No contexto dela entra só o índice** — uma linha por documento, `nome — quando usar`. O conteúdo ela abre sob demanda, com `consultar_memoria`. Isso não é economia de estilo: jogar os `.md` no prompt faria cada arquivo entrar em **toda** pergunta, três vezes por pergunta, e desfaria o enxugamento das ferramentas. O índice tem teto (~900 tokens); passando dele, os excedentes saem e ela **sabe que saíram**, para não garantir que algo não existe quando só não cabia.

O "aprender" é a outra ferramenta. Você ensina um processo, ela grava com `anotar_memoria`, e na próxima conversa a linha está no contexto dela — ela sabe que o processo existe, lê, e segue. Não é aprendizado de verdade: o modelo não muda, são anotações que ela consulta. Mas tem uma vantagem sobre aprendizado real: **são seus arquivos**, em texto puro, que você abre e corrige quando ela anotar algo torto. Sobrescrever guarda `.bak`.

**O índice é derivado dos arquivos, não de um índice que ela mantém.** É o que faz uma nota que você escreveu no Obsidian aparecer para ela sem nenhum passo de sincronização — e sem frontmatter o primeiro título do arquivo faz o papel do `quando:`. Um índice mantido à mão sairia de sincronia com a pasta no primeiro dia.

**A ordem de gravar fica fora da lista.** Parece bobagem e não é: ela saía com o mesmo `- ` dos documentos, logo abaixo deles, e lida de cima para baixo virava só mais uma linha do catálogo — uma ordem disfarçada de item. A memória passou semanas sem receber uma anotação por causa disso. Agora tem título próprio, e um teste falha se alguém juntar as duas coisas de novo.

Ela lê e escreve **só na subpasta dela**. As suas notas pessoais, no resto do cofre, ela não vê — e isso é deliberado: o que entra na memória dela sai desta máquina a cada pergunta, rumo ao provedor de IA.

## Provedores: quem pensa por ela

O cérebro dela não está preso a uma empresa. Dá para configurar mais de um provedor e, quando o principal bate o limite, ela **passa para o próximo em vez de ficar muda**.

**Hoje o principal é a NVIDIA**, e a conta que levou a isso vale registrar. O Groq é de longe o mais rápido — e no plano gratuito ele **não consegue terminar uma pergunta que usa ferramenta**:

| | tokens |
| --- | --- |
| fixo por pedido (prompt + 24 ferramentas) | ~3.000 |
| resultado de uma busca no histórico | ~825 |
| **um pedido depois de pesquisar** | **~3.800** |
| teto do Groq grátis | **8.000 por minuto** |

Cabem dois pedidos por minuto. Uma pergunta com ferramenta precisa de três — pergunta, ferramenta, resposta. Daí a sequência que aparecia no log: `groq → gemini → nvidia` no meio de uma única resposta, e **cada troca descarta o histórico da conversa**, porque cada cérebro guarda o diálogo no formato da própria API. Todos os modelos gratuitos do Groq dividem o mesmo teto de 8.000, então trocar de modelo lá dentro não resolve.

O Groq ficou de reserva, onde continua ótimo para respostas curtas.

**E dentro da NVIDIA o modelo também foi escolhido por medida**, com o prompt e as 24 ferramentas reais:

| Modelo | 1ª palavra (mediana) | Caminho com ferramenta | Escolheu a ferramenta certa |
| --- | --- | --- | --- |
| `nemotron-3.5-bolt-e4b` | 455 ms | 808 ms | **4 de 7** |
| **`nemotron-3.5-lightning-30b-a3b`** | **664 ms** | **449–1.353 ms** | **6 de 7** |
| `nemotron-3-ultra-550b-a55b` | 1.052 ms | 906–5.994 ms | 6 de 7 |

O `lightning` é um MoE de 30 B com 3 B ativos: pouca memória ligada por token, e por isso rápido. Ele acerta a ferramenta tanto quanto o `ultra`, que é dezoito vezes maior.

O `bolt` é mais rápido ainda e foi descartado **por medida, não por desconfiança**: em três dos sete casos ele não chamou a ferramenta — descrevia o que ia fazer ("vou salvar esta conversa, quer dar um título?") e não fazia. Numa assistente que age, isso é pior do que ser lenta.

Um detalhe que só apareceu medindo: sem `enable_thinking: false`, o `lightning` gastava 526 caracteres pensando antes de falar e ficava **mais lento que o ultra** no caminho com ferramenta.

| Provedor | Como entra | Limite grátis | Por que está aqui |
| --- | --- | --- | --- |
| **Gemini** | chave `AIza…` / `AQ.…` | varia por projeto; já apareceu `limit: 0` | é o único com busca do Google por dentro |
| **Groq** | chave `gsk_…` | ~200 mil tokens/dia | a inferência mais rápida que existe — é o que se sente na voz |
| **NVIDIA NIM** | chave `nvapi-…` | ~40 pedidos/min, sem teto diário publicado | conta de desenvolvedor, sem cartão. Roda o `nemotron-3-ultra`, com o raciocínio **desligado**: para voz, pensar é latência antes da primeira palavra, e os tokens de raciocínio saem da mesma cota |
| **Mistral** | chave sem prefixo fixo, nas Configurações | ~1 bi de tokens/mês, **se a conta liberar** | alguns consoles pedem plano antes de dar chave |
| **Cerebras** | chave `csk-…` | incerto (o plano permanente parece ter acabado em 2026) | mesmo adaptador, custa zero manter |
| **OpenRouter** | chave `sk-or-…` | 50/dia (1.000 após compra única) | mesmo adaptador |
| **Claude** | chave `sk-ant-…` | pago | para quem tiver créditos |

Os quatro do meio falam o **mesmo protocolo** (`POST /v1/chat/completions`, mesmo formato de ferramentas), então é um adaptador só para todos — o que muda é endereço, nome do modelo e onde se pega a chave.

Duas coisas que valem saber antes de depender disso:

**Ao trocar de provedor, o histórico da conversa não vai junto.** Cada cérebro guarda a conversa no formato da própria API, e não existe tradução fiel entre eles. O provedor novo responde a pergunta do momento sem o que veio antes, e ela **avisa na tela** quando isso acontece. A troca vale para o resto da sessão: voltar ao principal a cada pergunta significaria pagar o erro dele de novo toda vez.

**Provedor que não faz tool use não serve — e ela descobre em uso.** "Compatível com a OpenAI" não garante ferramentas: cada provedor gratuito suporta um subconjunto, e nenhum deles publica isso de forma confiável. Sem ferramentas a E.V.E seria um chat inútil aqui, então um 400 dizendo que `tools` não é suportado não é tratado como erro — é tratado como provedor que não serve, e ela passa para o próximo.

**Se ela já começou a falar, não troca.** Repetir a pergunta em outro provedor faria a resposta sair com o começo duplicado. Nesse caso o erro aparece, e ela não finge que deu certo.

Quem pensa primeiro você escolhe em ⌘, › cérebro (só aparecem provedores que têm chave). Os outros viram reserva, nesta ordem: `groq → gemini → claude → nvidia → cerebras → openrouter → mistral`.

**Raciocínio do modelo não é fala.** Modelos como o nemotron mandam o pensamento num campo separado (`reasoning_content`); ela ignora esse campo — ler aquilo em voz alta seria narrar o próprio rascunho. Mas conta o tamanho, porque é isso que explica uma resposta vazia: se um modelo gastar a resposta inteira pensando, ela diz exatamente isso em vez de ficar muda, e passa para o próximo provedor. Ficar muda é o pior jeito de falhar — parece que ela te ignorou. O Mistral é o último de propósito: é o de teto mais alto, então é o que faz sentido guardar para o fim.

**Quando a voz de conversa seca (28/11/2026).** Às 22:38 de 27/11 o Groq secou e a resposta da ação foi usada como estava: "Não, eu fui desenvolvido por pesquisadores da NVIDIA.", duas vezes, a uma pergunta sobre o Notion. Agora há uma **voz de reserva** (`escolherVozDeReserva`: o modelo de conversa do mistral ou da nvidia, os dois mediram zero vazamento em 03/11), que pode ser do mesmo provedor da ação porque só entra no minuto em que o Groq secou. Sem reserva, a resposta da ação só vale se não vazar (`vazaIdentidade`, só primeira pessoa: "a NVIDIA lançou uma placa" passa); vazando, ela diz que ficou sem cota e pede para perguntar de novo. Isso não é consertar identidade pelo prompt: é código descartando a resposta.

## Pesquisa na web

A pesquisa é uma **corrente de buscadores**, na mesma ideia da corrente de cérebros: tenta um, cai para o próximo. Cada um só entra se tiver chave.

| Ordem | Buscador | Plano gratuito |
| --- | --- | --- |
| 1 | **Busca do Google**, pelo grounding do próprio Gemini | já vem na chave que ela usa para pensar, sem cadastro novo — mas tem cota diária |
| 2 | **Tavily** ✅ configurado | 1.000 buscas/mês, **sem cartão**. Feito para IA: devolve resposta pronta além dos links |
| 3 | **Serper** (resultados do Google) | 2.500 buscas grátis ao criar a conta, sem cartão |
| 4 | **Brave Search** | US$ 5 de crédito por mês (~1.000 buscas); pede cartão |
| 5 | **LangSearch** | plano gratuito medido em tokens por dia |
| 6 | **SearXNG seu** | sem chave — é endereço, não credencial |
| 7 | DuckDuckGo (resposta instantânea) e **Wikipédia** | sem chave, mas não sabem preço, notícia nem resultado de jogo |

Configure em ⌘, › pesquisa na web. **A chave é testada com uma busca de verdade** ao salvar: chave errada não dá erro nenhum sozinha — a corrente desce calada para a Wikipédia, e você só descobre dias depois que um dia inteiro de perguntas atuais virou resposta de enciclopédia.

**Campo em branco não mexe no que já está salvo**, e um traço (`-`) remove. Isso vale também para as chaves de provedor. A primeira versão lia campo vazio como "apague" — e como a tela limpa os campos depois de salvar, gravar uma chave nova apagava todas as outras. Aconteceu de verdade em 27/10: salvar a do Serper levou junto a do Tavily, sem aviso nenhum.

A chave do Gemini é guardada **à parte** da chave do cérebro: se você passar a pensar pelo Groq, a Busca do Google continua disponível.

**Por que não raspar um buscador.** Testado de novo em outubro de 2026, com curl: DuckDuckGo (html e lite) responde "Unfortunately, bots use DuckDuckGo too" com desafio anti-robô; Mojeek pede JavaScript para resolver um captcha; as instâncias públicas de SearXNG devolvem 429 ou página de verificação, e a saída `format=json` vem desligada nas que respondem. Não é questão de cabeçalho: é desafio no servidor.

**Pesquisa não abre aba.** Ver acima, em "o que ela faz sem pedir licença".

**Cache de dez minutos.** O log de uso real mostrou quatro `web_search` idênticos em seis segundos — a resposta fraca da reserva fazia o cérebro tentar de novo, e cada tentativa era uma busca paga. Agora a segunda vem do cache.

**Buscador que secou fica de molho.** Com a cota do Google esgotada, toda pesquisa do dia começava com uma sondagem condenada — medido: **933 ms** jogados fora, em cada busca. Agora, quem devolve limite sai da fila por um tempo, e o prazo depende do tipo (os dois chegam como 429 e são coisas diferentes):

| Tipo | Prazo | Por quê |
| --- | --- | --- |
| cota do plano (dia, mês) | 30 min | não volta nos próximos minutos |
| limite de ritmo (por segundo) | 2 min | se recupera sozinho; dormir meia hora trocaria o buscador bom pela Wikipédia à toa |
| rede fora, chave recusada | não seca | pode ser o wi-fi; desligar por isso seria desligar o que funciona |

Limpar o **cache** não acorda quem secou: são duas coisas, e por um dia foram a mesma função. O log de 27/10 mostrou o preço disso — ele salvou uma chave do Serper às 16:32, o salvamento limpou o cache, e junto foi embora a marca de que o Google estava esgotado; às 16:34 a sondagem condenada voltou, cinco minutos depois de um descanso de trinta. Hoje só trocar a chave *daquele* buscador o acorda.

Se **todos** estiverem de molho, os descansos são ignorados: a trava existe para poupar tempo, nunca para transformar "lento" em "sem resposta". E com o Google fora da fila, as respostas do Tavily deixam de vir rotuladas como reserva — porque deixaram de ser.

**O resumo do buscador vem marcado.** O Tavily devolve um parágrafo pronto junto dos links, e ele costuma sair **em inglês** mesmo com a pergunta e as fontes em português — o resumidor dele não tem opção de idioma. O texto chega a ela com um rótulo pedindo para reescrever em português; sem isso, o jeito mais provável de usar um parágrafo pronto é repetir como está.

**Leitura de página com reserva.** Quando o site bloqueia quem não é navegador, ou só monta o conteúdo com JavaScript, a leitura direta volta vazia. Nesse caso ela tenta pelo `r.jina.ai`, que busca pelo servidor dele e devolve markdown — sem chave.

Resposta de reserva vem **anunciada como reserva**. Se nenhum funcionar, ela diz que não conseguiu pesquisar, com a lista do que falhou, em vez de responder de memória como se fosse informação atual.

## O Notion no cofre

29/11/2026, 17:06: "leia tudo do meu notion e anote no cérebro". Ela leu 13 de 100 páginas, uma por chamada, os 16 passos do pedido acabaram, **nada** foi anotado, e ela ainda respondeu "Já li tudo o que tem no Notion". Ler o Notion inteiro pelo modelo custa no mínimo 20 passos e o que vira nota fica a critério dele, então quem copia agora é o **código** (`notionCofre.js`), sem gastar passo nenhum:

- cada página e base vira `notion/paginas/<base>-<título>-<fim do id>.md`, com o texto inteiro e as **propriedades** (uma linha de base guarda quase tudo nelas; antes ela via "página vazia"). A base vai na frente porque "01/04" sozinho não diz nada e "diario-01-04" diz. O nome usa o **fim** do id: na primeira cópia (29/11, 17:55) usava o começo, que é igual entre páginas criadas juntas, e 165 páginas viraram 161 arquivos (dois "📁" no mesmo). As notas do nome antigo viram `.bak`, com a seção Anotações levada para a nova, e a cópia refaz na abertura seguinte sem esperar as 12 h;
- `notion/mapa-do-notion.md` lista todas e é a **única** que entra no índice da memória;
- as páginas entram no contexto pelo outro caminho: a escolha das notas de cada pergunta (`relevantes`) também procura nelas, então a página do assunto chega aberta;
- só relê o que mudou (a data de edição do Notion fica no frontmatter), mantém a seção **Anotações** de cada nota e guarda `.bak` antes de reescrever; senha escrita no Notion não entra no cofre.

Quando copia: em segundo plano ao abrir, se a última cópia tem mais de 12 h; logo depois de salvar a chave em Conexões; e quando você pede "tudo" (a ferramenta `notion` com "tudo" começa a cópia e volta na hora, com um aviso no fim). Só leitura no Notion.

**As duas correções do mesmo log:** o resumo de quando os passos acabam falava de você em terceira pessoa ("ele mencionou…"), por imitar a nota interna; a nota agora pede segunda pessoa. E "já li tudo" depois de parar no limite é corrigido pelo código (`honestidade.js`): "Correção: não terminei. Parei no limite de passos deste pedido, então foi só uma parte."

## O navegador dela

`read_webpage` é um GET solto: num sistema com login só vê a tela de login, e num sistema montado em JavaScript vê uma página vazia. Por isso ela tem um navegador de verdade (`navegador.js`, 29/11/2026): uma janela própria do Electron, **"Navegador da Sexta-Feira"**, com sessão separada e persistente (`persist:navegador`). Você entra uma vez no sistema, com o seu usuário e a sua senha, e os cookies ficam para as próximas vezes. Fechar a janela não desloga.

**Login: ela espera você.** Quando a tela pede senha, a janela do navegador vem para a frente, aparece o aviso "Faça o login… eu espero" (na tela dela e como notificação), e ela fica relendo a tela até o campo de senha sumir, por até 3 minutos. Assim que você entra, ela segue da tela que tinha pedido, no mesmo pedido, sem você repetir nada. Se o prazo acabar, ela devolve a vez; quando você disser que entrou, ela lê a tela em vez de reabrir (recarregar podia voltar ao login). Pedir de novo a tela em que ela já está também não recarrega. Só conta como login um campo de senha **visível**: sistema logado costuma ter um "trocar senha" escondido na página.

**Por que antes ela parava** (log de 29/11/2026, 15:39): "navegue pelas telas do intraesd" virou `open_target`, que abre o link no seu Chrome, mais `read_webpage`, que lê sem o seu login e voltava "ok" com a tela de login. A janela dela nunca foi aberta. Hoje o prompt manda sistema com login para o `navegador`, e o `read_webpage` que cai numa tela de login devolve erro apontando para o `navegador`. A janela dela não vê o login do seu Chrome: são navegadores diferentes, e você entra uma vez na dela.

Peça em português: *"abre o sistema em https://… e me diz o que tem na tela"*, *"clica em Pedidos"*, *"aprende o sistema do trabalho, chama de ERP"*. A ferramenta é uma só (`navegador`, com `acao`: abrir, ler, clicar, digitar, voltar, aprender). Cada leitura devolve o texto da tela e os itens numerados (links, botões, campos), e ela clica ou digita pelo número.

**Aprender** percorre as telas pelos links, até 25 por vez (dá para chamar de novo: ela continua de onde parou), e grava no cofre:

- `sistemas/<nome>.md`: o mapa, com todas as telas. **É a única nota do sistema que entra no índice**, então perguntar do sistema já abre o mapa.
- `sistemas/<nome>/<tela>.md`: uma nota por tela, com seções, menu, campos, botões, colunas das tabelas, para onde ela leva e um trecho curto do texto. Ficam fora do índice (um sistema de 60 telas expulsaria os seus fatos) e abrem pelo nome que o mapa mostra.
- Cada nota tem uma seção **Anotações**, que é sua e dela: aprender de novo atualiza a tela, guarda `.bak` e mantém essa seção.

O que ela **não** faz, e o código garante (`test/navegador.test.js`):

| Trava | Por quê |
| --- | --- |
| Não digita em campo de senha nem em formulário de login | a senha é sua; tela de login volta com um aviso para você entrar na janela |
| Clique que muda dado pede o sim: excluir, salvar, enviar, aprovar, pagar, processar, cancelar, sair... e todo botão que manda formulário POST | é sistema de trabalho; navegar, filtrar e pesquisar seguem livres |
| A exploração só segue links do mesmo endereço: nunca botão, nunca "Sair", nunca arquivo para baixar, nunca outro site | aprender não pode mudar nada nem deslogar você |
| `/clientes/1` e `/clientes/2` são a mesma tela | ela aprende a forma da ficha uma vez, em vez de percorrer os seus clientes um por um |
| As linhas das tabelas não vão para o cofre | o que ensina é a forma das telas (colunas, campos), não os dados de cada registro |
| Download é cancelado; pop-up abre na mesma janela | ela lê a tela, não baixa arquivo |

A verificação de certificado continua ligada. Um sistema interno com certificado próprio que o macOS não reconhece não abre; ela vai dizer o erro.

## PDF, inclusive escaneado

Arraste um PDF e ela lê de verdade — não importa qual provedor esteja pensando. Também tem a ferramenta `ler_pdf`, para um arquivo que já está no disco.

O trabalho é feito por um helper nativo (`native/ev-pdf`, em Swift), porque o macOS já traz os dois motores certos:

- **PDFKit** para o texto. É o mesmo motor da Pré-Visualização, e acerta onde os leitores em JavaScript erram: coluna dupla, tabela, fonte embutida, acentuação.
- **Vision (OCR, pt-BR)** quando a página **não tem texto nenhum** — um PDF escaneado é uma foto da página. Contrato, boleto e exame de laboratório chegam assim quase sempre; sem OCR, "ler PDF" cobriria metade dos PDFs reais.

Quando o texto vem de OCR, ela **diz isso** antes de afirmar um número em voz alta. E PDF grande não é mais recusado: acima de 8 MB o arquivo não viaja, mas o texto extraído aqui no Mac vai.

## Skills — um comando, uma sequência de ações

**Menu "/" no chat (29/11/2026), como no Claude.** Digite `/` no começo do campo e aparece a lista das skills do cofre, filtrando enquanto você digita: ↑↓ escolhe, **enter** roda, **tab** completa (para escrever algo junto, como `/resumir o dia só o trabalho`), **esc** fecha sem calar a resposta dela. Quem abre o roteiro é o app (`skills.expandir`), não o modelo: a mensagem chega a ela já com os passos, e ela não gasta uma rodada decidindo chamar `usar_skill`. Comando com espaço vale pelo mais longo que casa; `/usr/local` não é comando; skill que não existe volta com a lista das que existem. Skill escrita no Obsidian aparece no menu na próxima vez que você digitar `/`.

Tem coisa que você pede sempre e que é um **roteiro**, não uma pergunta. Explicar o roteiro toda vez é trabalho repetido — e ela faz diferente a cada vez.

Uma skill é um `.md` na pasta `Skills/` do mesmo cofre do Obsidian onde mora a memória:

```markdown
---
comando: arrumar os downloads
quando: ele pedir para organizar, limpar ou arrumar a pasta de downloads
---

# Arrumar os downloads

1. Liste ~/Downloads.
2. Separe por tipo em subpastas (imagens, documentos, instaladores).
3. Mande para o Lixo o que tiver mais de 90 dias.
4. Diga quantos arquivos moveu.
```

- O `comando:` é o que você fala. O `quando:` é a **única linha que fica no contexto dela o tempo todo** — escreva pensando em como ela reconhece a hora de usar. Os passos ela lê só quando a skill é acionada, pela ferramenta `usar_skill`.
- **Você escreve no Obsidian e vale na pergunta seguinte**, sem sincronizar nada e sem reiniciar o app.
- Ou peça: *"crie uma skill que…"*. Ela chama `criar_skill` e grava o arquivo (se já existir um com o mesmo nome, guarda `.bak`).
- Já vêm duas prontas — **salvar conversa** e **resumir o dia** — mais um `_como-criar-uma-skill.md` com o formato. Pasta vazia não ensina nada.

**Salvar conversa** escreve a conversa de verdade (a que está em disco, não a que ela lembra) em `Conversas/` no cofre: `salve esta conversa`, ou `salva como "contrato da Nicolly"`.

Skills e conversas salvas **não entram no índice da memória**, que tem orçamento próprio — uma semana de conversas salvas expulsaria os fatos dela do próprio contexto.

## A rede neural: quando ela fala sem você chamar

Desde 26/11/2026 a Sexta-Feira tem uma **rede neural pulsada** própria (`rede.js`), adaptada do [Pestinha](https://github.com/mille-okws/pestinha) (`core/nervous_system.py`). A máquina é a mesma de lá: neurônios de integração e disparo com vazamento (LIF), ruído de membrana, adaptação de limiar, inibição lateral entre motores, habituação dos receptores e aprendizado por recompensa de três fatores. O desenho é outro: lá a rede decide o que um bichinho de tela sente; aqui ela decide **quando a assistente fala com você por conta própria**. Eram 334 neurônios e ~8.700 sinapses; desde 30/11/2026 são 378 e ~11.200 (ver "A rede ganhou agenda e disco"), rodando em JavaScript no processo principal, sem internet e sem gastar token (custa poucos milissegundos por segundo).

**Ela não pensa nem escreve.** Isso continua com os modelos (`brains.js`). A rede só sente e quer; quem escreve a mensagem é um modelo de frase com os números verdadeiros, e quem deixa sair são travas em código.

| Camada | Arquivo | O que faz |
|---|---|---|
| Sentidos | `sentidos.js` | Só olha: nome do app da frente (`lsappinfo`), tempo parado (`powerMonitor`), bateria (`pmset`) e hora. Nada pede permissão do macOS, e nunca lê conteúdo de janela ou tecla. Vira 16 canais de 0 a 1: trabalho, lazer, web, atividade, ausência, volta, madrugada, primeiro uso do dia, bateria, conversa, cansaço (uso contínuo), saudade (dias sem conversar)… |
| Rede | `rede.js` | Sentidos → interneurônios (alerta, foco, cuidado, curiosidade, saudade, calma, receio, respeito) → motores. Os de **humor** (atenta, concentrada, serena, preocupada…) aparecem no painel e no olho; os de **decisão** são as iniciativas: `PAUSA`, `DORMIR`, `SAUDAR`, `AVISAR` (bateria) e `PAPO`. |
| Travas | `iniciativa.js` | A vontade tem que **durar** (34 Hz·s acima de 8 Hz, um pico de um segundo não basta). O **fato tem que ser verdade** (pausa só com 75 min de uso contínuo medido; dormir só entre 23h e 5h; bateria só com leitura do `pmset` fora da tomada; papo só depois de 8 h sem conversa). **Respeito**: nunca numa chamada (Zoom, FaceTime, Teams…), nunca com você longe, nunca enquanto ela fala ou pensa, nunca até 2 min depois de vocês conversarem. **Ritmo**: 10 min entre quaisquer duas, um intervalo por tipo (pausa 1h, dormir 1h30, cumprimentar 3h, bateria 30 min, papo 8 h) e no máximo 14 por dia. |

Em 26/11/2026 ele pediu "menos travas": afrouxou o **ritmo** (antes: 40 Hz·s acima de 10 Hz, 20 min, 8 por dia, 5 min depois de conversar, pausa com 90 min, papo com 24 h). Respeito e verdade ficaram como estavam: não são timidez, são o que impede a iniciativa de virar incômodo ou mentira.

A mensagem chega como **notificação** e fica escrita na conversa aberta; ela só fala em voz alta se a janela estiver na sua frente.

**Ela aprende com a sua resposta**, como o Pestinha aprende com o carinho. O contexto do momento em que ela falou (os sentidos acesos) fica guardado; se você responde em até 10 min, a ligação desses sentidos com aquela iniciativa se fortalece (agradeceu: +1; respondeu qualquer coisa: +0,3; clicou na notificação: +0,2) ou enfraquece ("agora não", "para de", "não precisa": −1, e acende o receio por 10 min). Ignorar uma sugestão ou pergunta (pausa, dormir, puxar papo, perguntar) pesa pouco (−0,1): a notificação pode nem ter sido vista. Cumprimento e aviso (chuva, agenda, bateria, disco, internet, Mac pesado, gastos) não pedem resposta: ignorados, não ensinam nada. E só conta como resposta a fala que é sobre a iniciativa: curta ("já vou"), do assunto dela ou com uma palavra da mensagem; uma pergunta sobre outra coisa deixa a janela aberta (01/12/2026). "Para de me mandar isso" vale em qualquer frase. Os pesos aprendidos têm teto (+0,08 a −0,15 do limiar) e, junto com a habituação, ficam em `rede.json` na pasta de dados. Arquivo inválido é descartado inteiro e a rede começa do zero.

**Os pesos foram medidos, não chutados.** `test/mente.test.js` roda cada cenário (trabalho longo, madrugada, volta, bateria, dois dias sem conversa) e confere que a iniciativa certa vence e passa do limiar — e os cenários em que ela tem que ficar quieta (só trabalhando, cansado mas longe, cansado mas conversando, com saudade mas trabalhando, jogando). Mudou um peso em `CONEXOES`? Rode esse teste.

Desligar: Configurações › Geral › "Mandar mensagens por conta própria", ou o mesmo item no menu do olho. A rede continua rodando (é ela que dá o humor), só não fala.

### A esfera é a rede de verdade

Desde 26/11 a poeira e os sinais sorteados da esfera deram lugar à rede: **cada ponto aceso é um neurônio** (sentidos em cima, interneurônios no equador, motores embaixo) e pisca com a taxa de disparo medida no último segundo. Os sinais que correm são as **ligações reais**, saindo mais de quem está disparando, na proporção do peso: brancos excitam, quentes inibem. O main manda topologia e disparos a cada segundo (`ev:rede`), só com a janela visível. Arcos, trilhas e o núcleo continuam como casca. A camada nova cabe no mesmo orçamento de pintura (`test/esfera.test.js`: menos de 40 por quadro) porque usa poucas faixas de transparência e um fio só para as duas cores.

**Modelo Camadas (28/11/2026).** Pedido dele: outro holograma para ver a rede funcionando. É a mesma rede como diagrama de rede neural em 3D: cada grupo numa placa (um anel), na ordem em que o sinal anda (sentidos → interneurônios → assembleias → motores), as populações espalhadas na placa, as ligações reais como fios retos entre populações (fracos parados, acesos com o disparo; inibitórias na cor quente) e os sinais atravessando de placa em placa com um rastro curto que mostra a direção. Sem casca, sem limbo e sem núcleo: o fundo esmaece em vez de sumir, porque aqui nada está "atrás da esfera". Cabe no mesmo teto de pintura, e o teste confere a ordem das placas.

**Modelos de esfera** (Configurações › Aparência › Modelo da esfera; fica no `localStorage`, como o tamanho): **Holográfica**, a casca de arcos e trilhas de circuito com o átomo no centro e a rede real por dentro (as ligações aparecem pelos sinais que correm nelas); e **Neural**, só a rede: casca mínima de três paralelos e três meridianos, neurônios maiores, as ligações ativas desenhadas como curvas sobre a superfície e um núcleo que brilha com a atividade total. A mesma rede e os mesmos disparos nos dois; muda a moldura. **Nada de linha reta entre pontos** (26/11/2026): cada trecho das trilhas era uma corda única entre dois cantos, que cortava a esfera e parecia ligar dois neurônios em linha reta; agora é desenhado em passos de ~0,1 rad sobre a casca (paralelo ou meridiano). As ligações do modelo Neural, que eram 4 retas emendadas, têm de 6 a 16 trechos conforme o tamanho do arco. O orçamento de segmentos (menos de 1.400 por quadro) continua valendo. O teste da esfera usa sorteio com semente: o teto de pintura (40 por quadro) era medido em quadros sorteados e falhou 1 em 3 rodadas por acaso, em 26/11.

**Modelo Nuvem (06/12/2026), o padrão.** Pedido dele, a partir do print de um "Jarvis" num reel: uma nuvem densa de 720 pontos (espiral de Fibonacci, então sem polos amontoados) numa esfera que respira e se deforma de leve com soma de senos, o miolo aceso no centro, um fio em órbita inclinado cortando a figura com um ponto correndo nele, e dois anéis de HUD quebrados, com risquinhos, girando em volta (pensando, giram mais rápido). O fundo da nuvem continua visível, só mais apagado: é nuvem, não casca. A rede entra pelo brilho, com os pontos mais claros acendendo com a atividade total, e o modelo existe com ou sem rede. Mesmo orçamento dos outros (os pontos saem agrupados por transparência); no econômico, metade dos pontos e dos risquinhos.

No painel da direita, o cartão da rede vem logo abaixo do contexto da conversa, antes do monitor do sistema.

### A rede cresce com o que aprende

Quando uma associação aprendida fica forte (metade do teto), nasce uma **assembleia**: 6 neurônios novos entre aquele sentido e aquela iniciativa — excitatória se você gostou, inibitória se dispensou. A `Mente` reconstrói a rede com eles e devolve o que ela já sabia (aprendido e habituação). Na esfera, neurônio novo nasce com um anel verde. Teto de 24 assembleias. Ficam salvas em `rede.json`; assembleia inválida no arquivo é descartada.

### A rede ganhou agenda e disco (30/11/2026)

Pergunta dele: "existe alguma forma da rede neural aumentar?". Ela já crescia com o uso (assembleias), mas ainda não tinha crescido nenhuma vez: a ligação mais forte, atividade → cumprimentar, estava em 0,027 para um limiar de 0,04. Ele escolheu os dois caminhos: deixar crescer com o uso (responder e agradecer as iniciativas) e **dar a ela sentidos e decisões novos**, com fato de verdade por trás de cada um. Não foi aumentar neurônio à toa: neurônio sem nada para sentir fica parado.

| Peça | O que é | De onde vem o fato |
| --- | --- | --- |
| Sentido `COMPROMISSO` | acende a 20 min de um evento com hora e fica cheio a 5 min (não habitua) | Calendário, a cada 5 min, `ev-cal listar --sem-pedir`: sem acesso já dado, o helper desiste em vez de abrir a janela do macOS, e ela para de olhar até reabrir |
| Sentido `DISCO` | acende com menos de 15 GB livres, cheio com 5 GB | `df` do volume de dados (`sistema.disco()`), a cada 10 min |
| Interneurônio `PRESSA` | hora marcada chegando: acende "atenta", segura o papo | `COMPROMISSO` |
| Iniciativa `AGENDA` | "Daqui a 8 minutos você tem “…” (às 15h10)." | evento com hora entre 2 e 20 min; **cada evento uma vez só** (os ids ficam salvos) |
| Iniciativa `ESPACO` | "O disco está com só 7 GB livres. Quer que eu procure o que dá para apagar?" | 10 GB livres ou menos; uma vez por dia; só oferece: apagar continua com o sim dele |

A agenda é a única iniciativa que **não espera o intervalo geral** (10 min): "falou há pouco" não adia reunião. As travas de respeito valem igual: nada em chamada, com ele longe ou logo depois de conversarem. Tudo entrou no **fim** das listas de `rede.js`, para o sorteio das ligações antigas não mudar, e o `rede.json` salvo carrega sem perder o aprendido (canal novo começa sem habituação). `test/mente.test.js` tem os cenários novos (agenda vence até com saudade; longe ou conversando, quieta) e `TRAVAS.md` ganhou os números.

### Nove sentidos e cinco iniciativas a mais, e perguntas sem medo (30/11/2026, 2ª leva)

Pedido dele, na sequência: "pode fazer todos. quero que ela não tenha medo de me fazer perguntas". A rede foi de 378 para **482 neurônios** (488 com o sentido ABERTA, logo depois) e de ~11.200 para **~20.100 sinapses**: 27 sentidos e 12 iniciativas.

| Sentido | Acende quando | De onde vem |
| --- | --- | --- |
| `TELA` | tela bloqueada ou Mac dormindo; é ausência na hora, e desbloquear depois de 5 min é "voltar" | `powerMonitor` (lock-screen, suspend) |
| `OFFLINE` | a internet caiu há 1 min ou mais (piscada não conta) | `net.isOnline()` a cada 30 s |
| `CPU_ALTA` | CPU acima de 85% há 3 min | contadores próprios a cada 30 s (o painel tem os seus) e `ps` para saber quem pesa |
| `LEMBRETE` | um lembrete dela toca em até 10 min: ela fica atenta e não puxa assunto | `lembretes.js` |
| `ORCAMENTO` | os gastos do mês passaram de 70% do limite que **ele** deu | `gastos.js` (`gastoDoMes`) a cada 30 min |
| `CHUVA_VEM` | chance de 50% ou mais de chuva nas próximas horas | Open-Meteo (sem chave) para a cidade que **ele** disse, a cada 30 min |
| `FIM_DE_SEMANA` | sábado e domingo: mais calma e mais curiosa | relógio |
| `EXPEDIENTE` | dentro do horário de trabalho que **ele** disse: mais foco, menos papo e perguntas | relógio |
| `DUVIDA` | ela tem algo que quer saber dele | `perguntas.js` |

Iniciativas novas, cada uma com fato em código (`FATO`) e intervalo próprio: **internet** (fora há 2 min; 1 h), **Mac pesado** (CPU acima de 85% há 5 min, com o nome de quem pesa; 2 h), **gastos** (80% do limite; 3 dias), **chuva** (nas próximas 3 h, na cidade dele; 6 h) e **perguntar** (3 h).

**Perguntas sem medo.** Primeiro o que liga um sentido dela (cidade → chuva, quanto quer gastar por mês → orçamento, horário de trabalho → expediente); depois o que é para conhecê-lo (o que gosta de fazer, música, rotina, objetivo do mês). A resposta de ajuste é lida em **código** (`lerResposta`): a cidade é confirmada no Open-Meteo antes de ir para a configuração, e ela responde "Anotado: …" sem chamar agente. O que o código não entende, e as perguntas de conhecer, vão para os agentes com a pergunta junto e a nota de anotar na memória. Cada pergunta é feita uma vez (sem resposta, volta em 3 dias); "agora não" ou "prefiro não dizer" não insistem. O **receio** não segura a vontade de perguntar; foco, pressa, expediente, conversa e respeito seguram. No prompt, a regra que já existia ("PERGUNTE") ganhou "sem medo", e outro trecho dela ficou mais curto, porque a voz de conversa no Groq precisa de 4.000 caracteres de histórico (`test/provedores.test.js`).

### Perguntas de verdade, esferas que crescem e responder pela notificação (30/11/2026, 20:32)

"Abri ela de novo. Ela não me perguntou nada ainda." Simulado: com o **Claude** na frente (que conta como trabalho) o foco segurava a vontade de perguntar em 6 Hz, abaixo dos 8 que ela precisa; no Safari ela chegava a 17 Hz e caía antes de sustentar, porque a DUVIDA habituava. Agora a dúvida não habitua, o foco segura menos (−0,45 → −0,20) e há um sentido novo, **ABERTA** (a janela dela na frente: ele está olhando para ela). Medido: na janela dela pergunta em segundos, no Safari em 6 s, com o Claude na frente em ~9 min; no horário de trabalho que ele disser, fica quieta. Rede: **488 neurônios**, 28 sentidos.

**Esferas.** "Sempre que as redes neurais aumentarem, mude elas também nos hologramas": a **rede de linguagem** (pensamento.js) entra nos três modelos, no alto da esfera e em duas placas a mais no modelo Camadas (ocultos e intenções), e acende quando ela pensa. A versão que remonta a esfera junta as duas redes: crescer qualquer uma redesenha. "Deixe evidente as conexões entre um neurônio e outro": cada ligação entre populações vira **duas sinapses de neurônio a neurônio**, sempre à vista (fracas parada, acesas pelo disparo), brancas as que excitam e quentes as que inibem; curvas na esfera, retas no Camadas. Cabe no teto (24 pinturas por quadro; `test/esfera.test.js` confere que as ligações aparecem com a rede parada).

**Avisos.** Iniciativas e lembretes sempre foram para o chat **e** para a notificação. Agora a notificação aceita **resposta**: o que ele escreve ali entra na conversa como se fosse no chat (a rede aprende, e a resposta a uma pergunta dela é lida igual).

### O lembrete é dela (30/11/2026)

20:00, "me avisa daqui 5 minutos para eu tomar meu remédio": a rede de linguagem disse "outro" (96%), e o agente só chamou `create_reminder`. Ele pediu que isso fosse dela. Agora a intenção `lembrar` responde sem agente, **e a trava é o código**, não a rede:

- `pedidoDeLembrete` (lembretes.js) só aceita o pedido com gatilho no começo ("me lembra", "me avisa", "cria um lembrete"; "Sexta," antes é o nome dela, não o dia) e uma hora que ele entende: relativa ("daqui 5 minutos", com ou sem o "a", "meia hora") ou com marca ("15h30", "às 9", "19:45", "8 da noite", "amanhã", "segunda", "dia 5 de dezembro"). Número solto ("2 pães") nunca é hora; "dia 25" sem mês não é adivinhado.
- Vai para os agentes: lembrete que repete ("todo dia"), Calendário, app Lembretes, mexer num lembrete que existe ("cancela o lembrete"), "quando acabar o download" (sem hora) e pedido com outro pedido junto ("… e manda oi pro João"). "Me lembra de cancelar o Netflix" é lembrete novo, e é dela.
- A resposta vem do que `lembretes.criar` gravou ("Combinado. Hoje às 20:05 eu te aviso: tomar seu remédio."). Erro ou sem lembretes: os agentes. "Não era isso" em até 2 min **apaga o lembrete** e manda o pedido para os agentes.
- Ela aprende com os agentes: frase que acabou em `create_reminder` vira exemplo de `lembrar`.

### Tudo anotado no cérebro

A rede escreve no cofre, em `<memória>/rede/`, ligada pela nota `CEREBRO.md` (`[[REDE]]`): `REDE.md` (gerado: o que ela sente, aprendeu, quantos neurônios), `dias/AAAA-MM-DD.md` (diário: cada iniciativa e o que ela sentia, cada resposta sua e quanto ela aprendeu, cada pergunta que ela respondeu sozinha, cada correção, cada neurônio que nasceu), `assembleias/<sentido>-<iniciativa>.md` (uma nota por grupo que nasceu, escrita uma vez e nunca sobrescrita) e `linguagem.md` (o que ela já resolve sozinha). Só acrescenta, nunca apaga. A pasta fica **fora do índice da memória** (`FORA_DA_MEMORIA`): o diário cresce todo dia e não pode viajar em toda pergunta.

## Pensamento local: menos agentes, mais ela

Desde 26/11 toda fala passa primeiro pela **rede de linguagem dela** (`pensamento.js`): palavras e pares de palavras → uma camada oculta → uma **intenção**. Se é uma intenção que ela resolve em código e a confiança passa do limiar, ela responde sozinha, sem internet nem token. Senão, os agentes de sempre. Na conversa aparece `⚙ rede neural · pensou sozinha (hora)` abaixo da resposta.

**O que ela resolve sozinha:** cumprimentar, agradecer, despedir, como ela está (pela rede pulsada), o que a rede sente e aprendeu, hora, data, bateria, CPU/memória/disco, lembretes pendentes, agenda (se o Calendário tiver permissão), **o que ela sabe fazer**, **as conversas recentes** e **em quais ela ainda está trabalhando** (as três desde 26/11, lidas da barra lateral de verdade) e os **ajustes dela**: ligar/desligar a voz e "Abrir junto com o Mac". Esse último existe porque em 26/11, 00:29, o pedido "ligue a função para você abrir assim que o Mac é iniciado" foi para o agente, que tentou `sudo launchctl load` num LaunchAgent inventado (a trava pediu o sim; nada foi criado). Ajuste é mais exigente que leitura: confiança mínima de 85% que nunca desce, e **todas** as palavras que importam precisam ser conhecidas — "abre o Finder junto com o Mac" vai para os agentes. **Tudo que age no mundo é dos agentes**: mandar mensagem, abrir, apagar, pesquisar, calcular, gastos. A exceção, desde 30/11/2026, é o **lembrete dela** (ver "O lembrete é dela").

**Por que isso não é o roteamento reprovado em 02/11.** Lá, a voz de conversa decidia se havia ação e às vezes dizia que tinha feito o que não fez. Aqui a resposta local **não é texto de modelo**: cada intenção é uma função que lê o dado de verdade (relógio, `pmset`, `lembretes.listar()`, o helper do Calendário) e o põe em frase. Sem dado (sem permissão, erro), a função devolve `null` e a pergunta vai para os agentes. Não existe intenção local que crie, mande ou apague. `test/pensamento.test.js` tem uma lista de pedidos de ação ("me lembra de…", "manda oi pro…", "abre o…", "apaga…") que **nunca** podem ser respondidos localmente.

**Travas antes de responder sozinha:** confiança acima do limiar daquela intenção (começa em 70%; era 75% até 26/11, e quem tinha o padrão antigo sem correção desce sozinho); folga de 30 pontos sobre a segunda intenção; até 12 palavras com conteúdo (eram 10) ("a", "de", "por favor" não contam); **cobertura** — das palavras que importam, 75% ela já viu naquela intenção ("que horas são em Tóquio" acerta "hora" com 93%, mas "tóquio" nunca apareceu ali, então vai para os agentes); e nada local enquanto ela espera um sim/não ou há arquivo anexado.

**Como ela se aperfeiçoa:**
- **Observando os agentes.** Quando um agente resolve a pergunta com uma ferramenta só de leitura que ela também tem (`system_status`, `list_reminders`, `listar_eventos`), a frase vira exemplo daquela intenção; o vocabulário cresce, e a próxima parecida ela responde sozinha.
- **Aprendendo o que não é dela.** Se ela achava que era dela e o agente precisou de outra ferramenta, a frase vira exemplo de "outro".
- **Com você.** "Não era isso" até 2 min depois de uma resposta local manda a pergunta original para os agentes, sobe o limiar daquela intenção em 8 pontos e guarda a frase como "outro". Cada resposta local que você não corrige desce o limiar 1 ponto (mínimo 55%, era 60%).
- **Crescendo.** Na partida ela treina com as frases de partida mais tudo que aprendeu (`linguagem.json`, até 1.500); se não consegue separar os exemplos (acerto abaixo de 97%), ganha 8 neurônios ocultos, até 96. Intenção nova é um neurônio de saída novo.

### O roteador: leve ou forte (07/12/2026)

Do mesmo reel do "Jarvis": "um modelo decide se é uma tarefa mais simples ou mais complexa e roteia para um modelo de raciocínio", com um **nível de inteligência** leve, equilibrado ou máximo. Aqui quem decide é uma rede dela (`roteador.js`, os mesmos traços da rede de linguagem, uma sigmoide na saída), sem internet e sem token.

| Nível (⌘, › Cérebro) | O que faz |
| --- | --- |
| **Leve** | sempre o modelo rápido (na NVIDIA, `nemotron-3.5-lightning-30b-a3b`) |
| **Equilibrado** (padrão) | a rede decide a cada pedido |
| **Máximo** | sempre o forte (`nemotron-3-ultra-550b-a55b`), mais lento: 0,9 a 6 s com ferramenta, medido em 27/10 |

No equilibrado, antes da rede, o que não deixa dúvida: "pensa melhor", "capricha", "com calma" → forte; modo tarefa, anexo e pedido com mais de 40 palavras → forte; "continua" e "sim" herdam o nível do pedido anterior. Depois, a rede (forte a partir de 60%: na dúvida, o rápido) e palavras de trabalho pesado ("analisa", "compara", "planeja", "passo a passo", "relatório"…), que só acrescentam força.

**O que muda é só o modelo de quem age, e só naquele pedido.** A regra das duas vozes continua: a nvidia decide e age, o groq/qwen só conversa, e a conversa não troca de modelo. Provedor sem `modeloForte` em `PROVEDORES` (brains.js) ignora a decisão. Se o forte não existir na conta (404), o mesmo pedido segue no rápido e **nada é gravado**: o `nvidiaModel` salvo continua o de sempre. O raciocínio continua desligado (`enable_thinking: false`) nos dois, porque para voz pensar é latência.

**Como ela aprende.** Começa com 70 frases escritas à mão em 07/12/2026 (40 leves, 30 fortes) e aprende com cada pedido: usou 4 ou mais ferramentas ou bateu no limite de passos → forte; usou no máximo uma, com até 20 palavras → leve; o meio-termo não ensina nada, nem "continua" nem "pensa melhor". Os exemplos dele ficam em `roteador.json` (até 800; contam o dobro das sementes). O log mostra `roteador: forte (rede 83%)`, e o painel de agentes conta as decisões. `test/roteador.test.js` confere os níveis, as sementes, frases novas dos dois lados, o aprendizado e, contra uma NVIDIA falsa, que o modelo forte vai só no pedido forte e volta.

No mesmo dia, as redes que já existiam ganharam sementes escritas à mão: na de linguagem, mais jeitos de perguntar cada intenção e 24 frases que **parecem** dela e não são ("que horas são em Nova York", "a bateria do iPhone tá boa", "valeu, agora abre o Spotify"); no seletor, 15 pedidos nos jeitos que ainda faltavam.

### A rede escolhe as ferramentas de cada pedido

29/11/2026: "precisamos fazer a Sexta-Feira usar mais a rede neural para agir/pensar". Medido no log de 25 a 29/11: a rede de linguagem respondeu 0 de 47 perguntas, e só 1 era dela; as outras 46 eram raciocínio com várias ferramentas (analisar downloads, ler o Notion, navegar no intraesd), que só um modelo grande faz. Agir sozinha a rede não pode (02/11: ela afirmava o que não fez). Então ela passou a **pensar antes** da nvidia: `seletor.js` lê o pedido e decide quais **famílias** de ferramenta vão (arquivos, Mac, internet, agenda, gastos, cálculo, mensagens, skills). Memória e terminal vão sempre.

É uma rede do mesmo tipo da de linguagem (os mesmos traços), mas com uma saída por família, porque um pedido pode precisar de duas. Palavras que não deixam dúvida ("lembrete", "R$", "notícias", "whatsapp", um link) votam junto: só acrescentam família, nunca tiram. Ela aprende com o que cada pedido usou de fato e, na primeira abertura, com o histórico do `eve.log`.

| Trava | Por quê |
| --- | --- |
| Nenhuma família clara → **todas** | o atalho "só o núcleo" errou 8 de 40 no histórico ("quais as notícias de hoje" sem `web_search`) e foi tirado |
| "continua", "sim, pode", resposta a um botão dela → herda a escolha anterior e o que foi usado | "continua" não diz o assunto |
| Skill pelo menu "/" e pedido longo → todas | roteiro e trabalho de várias etapas |
| `mais_ferramentas` vai junto quando há corte | se a que ela precisa ficou de fora, chama e recebe todas **no mesmo pedido**; a rede aprende com o erro |
| Ferramenta que já está no histórico vai sempre | a API pode recusar histórico que chama ferramenta não declarada |

Medido no histórico dele, treinando com uma parte e testando no resto (5 rodadas): de ~2.800 para ~1.450 tokens de ferramentas por pedido em média (−48%), cortando em 26 de 40 pedidos; nos 2 cortes "errados" a ferramenta que faltou era `ler_pdf` num endereço de site, que já era um engano dela. O log mostra a escolha de cada pedido: `ferramentas: 18 de 37 (rede (agenda pela palavra, …))` ou `ferramentas: todas (motivo)`, e `abriu todas no meio do pedido` quando a escolha errou para menos. Treino completo só na abertura (~0,8 s com 1.200 exemplos); depois de cada pedido, um treino rápido com o exemplo novo.

### Aprendendo com os agentes: lembranças

Desde 26/11/2026 ("quero que ela pense mais com a rede neural e aprenda com os outros modelos"), quando um agente responde uma pergunta de **conhecimento sem usar ferramenta** ("me explique redes neurais", "o que é fotossíntese"), a resposta fica guardada (`lembrancas.js`, dentro do `linguagem.json`). Da próxima vez que ele perguntar a mesma coisa (mesmo tipo de pergunta, "o que é", "por que", "como"..., e quase as mesmas palavras que importam, Jaccard ≥ 0,8), ela responde de memória, sem chamar ninguém, e a tela mostra `⚙ rede neural · lembrou do que aprendeu com o agente`. "Não era isso" (ou "pensa de novo") esquece a lembrança e manda a pergunta para o agente, que responde de novo — e a resposta nova é a que fica.

**O que nunca vira lembrança**, e por quê: turno com ferramenta (o dado era da hora, ou ela agiu); pergunta que envelhece (hoje, notícias, preço, previsão, jogo); que depende da conversa ("e isso?", "continua"); sobre ele e os dados dele (meu, saldo, agenda, bateria, arquivos, notas); pedido (abre, cria, escreve, faz…); resposta que conta uma ação ("anotei", "criei"), admite não saber, pergunta de volta ou fala de "hoje"; turno com botões esperando, com anexo, corrigido pela trava da honestidade, ou em que ele estava corrigindo. As lembranças vencem em 60 dias e cabem 300.

Isto não reabre o roteamento reprovado em 02/11: a resposta local é, palavra por palavra, a que o agente já deu para a mesma pergunta, e só entra conhecimento, nunca ação. `test/lembrancas.test.js` cobre os filtros e a volta pela correção.

A rede de linguagem também pode crescer mais: até 160 neurônios ocultos (eram 96).

O painel da rede mostra quantas vezes ela pensou sozinha e quantas chamou os agentes no dia, e quantas respostas ela já aprendeu com eles. A regra das duas vozes continua valendo para tudo que chega aos agentes.

## Aviso de demora

Se o provedor passa 10 s sem mandar uma palavra nem pedir ferramenta, a tela avisa: "nvidia está demorando para responder. Continuo esperando; se não vier, a reserva assume." O prazo da nvidia é 45 s (partida a frio do plano grátis, ver Provedores), e antes disso a tela só dizia "pensando". Em 26/11, 17:03, foram 14,8 s assim: parecia que ela tinha ignorado a pergunta, e trocar de conversa cancelou o pedido. Desde a mesma noite, trocar de conversa não cancela mais (ver Conversas simultâneas).

## A abertura do dia

Na primeira vez que a janela aparece no dia (o dia vira às 5h), uma animação de ~2,6 s (era 4,6 s: ficou longa demais), com esfera e texto centrados juntos na janela: os neurônios surgem camada por camada, se ligam por curvas suaves (soltas, uma Bézier; conforme a esfera fecha, cada ligação vira o arco da esfera entre os dois neurônios), os sinais correm por elas e tudo se fecha na esfera; aí vem o bom dia com a data e os números reais (neurônios, grupos que nasceram, respostas sem agente). Clique ou qualquer tecla pula. Com "reduzir movimento" ligado no macOS, só o texto. Aberta escondida pelo login, a animação espera a janela aparecer. Quem decide é o main (`ev:abertura`, grava `ultimaAbertura` no config); o desenho é `renderer/abertura.js`. **Fluidez** (27/11/2026): a versão das curvas criava dezenas de milhares de objetos por quadro e o coletor de lixo dava trancos; agora as contas moram em `Float32Array` criados uma vez, sem objeto novo por quadro. Medido no teste com o mesmo desenho: a conta de um quadro caiu de ~1,0 para ~0,55 ms (mediana) e o pior quadro de ~3,6 para ~1,4 ms; o teste falha se a mediana passar de 4 ms. Enquanto a animação cobre a janela, a esfera do painel fica pausada (`window.esfera.pausa`).

## Segundo plano e o olho na barra de menus

**Clique no olho** abre a conversa (ou esconde, se ela já está na frente); o **clique direito** abre o menu: humor da rede, falar, nova conversa, voz silenciada, mensagens por conta própria, abrir junto com o Mac e sair. Fechar a janela não fecha o app: com "Ficar em segundo plano" ligado (padrão), o ícone **sai do Dock** e ela fica só no olho, ouvindo o ⌥Espaço, disparando lembretes e com a rede rodando. Sair de verdade é ⌘Q ou "Sair" no menu.

"Abrir junto com o Mac" (desligado por padrão) liga o **vigia** (`vigia.js`, 11/12/2026): um LaunchAgent em `~/Library/LaunchAgents/com.matheus.eve.vigia.plist` que abre a Sexta no login e a **reabre se ela cair** (15 s depois, para uma queda em laço não tomar o Mac). Aberta assim (`--vigia`), ela começa só no olho, sem janela. Antes era um item de início de sessão, que abria no login e mais nada: se ela travasse de madrugada, ficava fechada até ele voltar. Ligar o vigia tira o item de login antigo, senão seriam duas cópias.

- **⌘Q fecha de verdade.** O vigia só reabre saída com erro (`KeepAlive.SuccessfulExit = false`); "Sair" sai com 0. Sem isso não haveria como fechar, e o `npm run install-app`, que exige o app fechado, nunca rodaria.
- **Uma cópia só.** `app.requestSingleInstanceLock()`: a segunda cópia (o vigia, dois cliques no ícone) sai na hora, sem passar pelo `before-quit`, que gravaria a rede ainda vazia por cima da primeira. Aberta pelo ícone, ela traz a janela da primeira para a frente; aberta pelo vigia, não.
- **Desligar numa cópia que o vigia abriu** apaga o plist na hora e tira o job do launchd só ao sair: tirar antes mataria ela mesma.
- Só o app instalado tem vigia; no `npm start` o executável é o Electron de desenvolvimento. O que o launchd não consegue escrever no log dela vai para `~/Library/Logs/E.V.E/vigia.log`.
- Travar sem cair (processo vivo e parado) o vigia não vê; o aviso de "Mac offline" no iPhone (plano do Supabase) cobre esse caso e o do Mac parado na senha do FileVault depois de uma falta de energia.

**Apagar a tela (bloquear)**, no menu do olho: `pmset displaysleepnow`. A tela fica preta e ela segue rodando: bloquear não para nada, o que para é o repouso e o logout. Se o macOS só pede a senha alguns segundos depois de apagar (`sysadminctl -screenLock status`), ela avisa para pôr "Imediatamente" em Ajustes › Tela Bloqueada. O Dock some **em tempo de execução** (`app.dock.hide()`), e não por `LSUIElement` no `Info.plist`: mexer no plist muda a assinatura e o macOS pediria as permissões de novo.

## O que ela faz sem pedir licença

A régua é: **o que dá para desfazer, ela faz**. Criar e editar arquivos, mandar para o Lixo, abrir e fechar aplicativos, mudar ajustes, organizar pastas, rodar comandos — tudo na hora, sem perguntar.

**Abrir coisa na sua tela é a exceção, e é a pedido.** Pesquisar é LER: depois de uma busca ela responde com o que leu e cita a fonte em palavras. Ela só abre o navegador, um app ou um arquivo se você pedir para abrir, mostrar ou ver. Isso tem data: até 27/10 "navegar e abrir páginas" estava na lista acima, e o log mostrava `web_search` seguido de `open_target` — ela pesquisava e jogava uma aba na sua frente, no meio do que você estava fazendo. O prompt dela diz isso com todas as letras, e a lista de comandos barrados foi enxugada: fechar um app (`killall`) e botar o Mac para dormir saíram de lá, porque os dois se desfazem.

Restam duas travas, e elas não dependem de o modelo se comportar:

1. **Comando que destrói sem volta** — qualquer `rm`, `find -delete`, `sudo`, formatar, desligar, esvaziar o Lixo, `git reset --hard`, force push, `>` por cima de arquivo que já existe, baixar e executar script (`curl … | sh`). Ela explica o risco e espera o seu sim.
2. **Mensagem para outra pessoa** — o destinatário é gente e não existe desfazer. Ela lê para quem vai e o quê, e só manda depois do seu sim.

## Botões de resposta

Quando a resposta depende de você, aparecem botões embaixo da fala dela. Clicar é o mesmo que escrever o rótulo, e falar também vale.

- **Confirmação** (`Sim, pode` / `Não`): quando uma trava pede o seu sim. **O sim é registrado pelo código, não pelo modelo**: `confirmed=true` só vale se a sua fala seguinte for um sim para aquela mesma chamada, e vale uma vez. Antes, o modelo podia preencher `confirmed=true` sozinho, e o log de 25/11 mostra isso (`trash_file … confirmed="true"` na primeira chamada). Mudar de assunto descarta o pedido, e outro comando ou destinatário precisa de outro sim.
- **Escolha** (o que ela oferecer): ela termina a pergunta com `[opções: Sim, cria; Não precisa]`. Essa linha sai da tela e da voz e vira botões, com o recomendado primeiro. Das 75 respostas salvas até 25/11, 15 terminavam em pergunta, e em 12 você respondeu outra coisa: a oferta se perdia.
- **As opções são dela (29/11/2026):** "deixe ela alterar as opções conforme for necessário para a tarefa do momento". Os botões padrão do código (`Continua` / `Pode parar`, `Tenta outro caminho`) cedem às `[opções]` que ela escrever. No fim dos passos, a nota pede 2 ou 3 próximos passos daquela tarefa, com o nome do que falta ("Lê as 20 bases que faltam; Anota o que já li; Para aqui"). O pedido de sim só troca de rótulos se o primeiro dela for um sim e algum for um não, porque quem aprova é o código lendo a sua fala (`opcoesDela` em `escolhas.js`). Tarefa terminada não tem botão.

A lógica está em `escolhas.js`, e `test/escolhas.test.js` confere inclusive a marca chegando em pedaços, como a voz de conversa manda.

## WhatsApp

Sai de verdade, depois de você confirmar em voz alta: ela lê para quem vai e o texto inteiro, você diz que sim, e ela manda.

Por dentro é automação de interface, não de API — o WhatsApp não tem dicionário de AppleScript, então não existe "peça ao app para enviar". O caminho é o esquema `whatsapp://send`, que abre a conversa certa com o texto já escrito na caixa, e o Enter final sai pelo System Events. Três consequências disso:

- precisa da permissão em **Ajustes do Sistema › Privacidade e Segurança › Acessibilidade** (ela pede na primeira vez; se faltar, a mensagem de erro diz exatamente onde autorizar);
- ela espera 3 segundos a conversa abrir antes de teclar;
- ela pede para você conferir na tela, em vez de jurar que saiu — se a conversa demorar mais que o normal, o Enter pode não pegar.

Número brasileiro sem o +55 é completado sozinho. Número curto demais é recusado, não "completado no chute".

iMessage e e-mail (pelo Mail) saem pelo AppleScript do próprio app, também depois da confirmação.

## O custo de cada pergunta

As definições de ferramenta viajam em **todo** pedido ao modelo, e uma pergunta real faz uns três pedidos (pergunta → ferramenta → resposta). Então esse texto é a maior despesa fixa dela:

| | antes do enxugamento | depois | hoje |
| --- | --- | --- | --- |
| prompt do sistema | 719 tk | 661 tk | 641 tk (+136 com duas skills) |
| ferramentas | 1.773 tk (18) | 1.506 tk (20) | **1.866 tk (24)** |
| por pedido | 2.521 tk | 1.972 tk | **~2.643 tk** |
| por pergunta (3 pedidos) | 7.563 tk | 5.916 tk | **~7.929 tk** |

O enxugamento tirou repetição: o nome do campo redito em prosa ("filepath: Caminho do arquivo"), e o ritual do `needs_confirmation`, que estava em quatro ferramentas **e** em dois blocos do prompt.

A subida depois disso é o preço de quatro ferramentas novas de verdade — `ler_pdf`, `usar_skill`, `criar_skill`, `salvar_conversa`. No plano gratuito do Groq (200 mil tokens/dia) isso é a diferença entre ~34 e ~25 perguntas por dia. Vale a pena, mas não é de graça, e por isso está escrito aqui.

O que ficou de propósito nas descrições: quando preferir uma ferramenta a outra (`applescript` para o que é dentro de um app, `ler_pdf` em vez de `read_file` num PDF), formatos que já quebraram (horário em ISO 8601) e as travas de segurança.

`test/tools.test.js` guarda dois tetos. O total (1.900) é o que a conta gratuita paga; subir ele é um ato deliberado e tem preço. O **teto por ferramenta** (80 tk) é o que de fato pega inchaço, porque não afrouxa quando a lista cresce.

As skills e a memória custam só o **índice** — uma linha por item, com teto próprio. Os passos e o conteúdo são lidos sob demanda. Sem esse corte, dez skills na pasta inviabilizariam o plano gratuito.

### O histórico também viaja — e era ele que estourava

O custo fixo acima é só o começo: a conversa anterior vai junto em todo pedido. O corte era por **contagem** (as últimas 40 mensagens), e contagem não é custo — uma resposta de `web_search` ocupa ~4.500 caracteres sozinha. Quarenta mensagens com três buscas dentro passavam de 10 mil tokens por pedido, e o teto gratuito do Groq é 8.000 **por minuto**. Era isso que fazia ela trocar de provedor no meio de uma resposta.

Agora o corte é por tamanho — 14 mil caracteres (~3.500 tokens), número tirado da conta: 3.000 fixos + 3.500 de histórico = ~6.500 por pedido, abaixo do teto com folga para a resposta. Numa conversa de oito perguntas com quatro buscas, são **~1.100 tokens a menos por pedido**.

E o corte agora é por **grupo**. `slice(-40)` cortava onde calhasse, e cortar entre uma chamada de ferramenta e a resposta dela deixa a resposta órfã — as três APIs recusam a conversa inteira nesse caso, e o Gemini ainda exige que ela comece por uma fala sua. Era um erro latente que ninguém tinha visto acontecer ainda.

## Velocidade da fala

Em ⌘, › voz, com a ElevenLabs escolhida, há um controle de **velocidade da fala** de 0,7× a 1,2× — os limites são os que a API aceita, e mandar fora deles faz ela recusar o pedido inteiro, o que significa cair para a voz do macOS no meio de uma frase.

Está em **1,12×**. Medido na mesma frase: o áudio passou de 4,92 s para 4,08 s, e de quebra a síntese ficou mais rápida (630 ms → 412 ms), porque há menos áudio para gerar.

O slider só dispara ao **soltar**, não a cada passo do arraste: cada mudança é um pedido à ElevenLabs, e cota não se gasta por milímetro de mouse.

Na voz do macOS quem manda continua sendo o controle de velocidade daquele painel, em palavras por minuto — é a unidade nativa dele.

**O que NÃO foi mexido, e por quê.** O `optimize_streaming_latency` está em 3 e podia ir a 4, economizando ~170 ms por frase. O nível 4 desliga o normalizador de texto. Medido numa frase com preço, data e hora: o áudio encurtou 7% (7,00 s → 6,48 s) sem que a frase mudasse — ou seja, ele estava deixando de ler "R$ 5,12", "3/11/2026" e "14h30" por extenso. Numa assistente que fala preço e data em voz alta, 170 ms não pagam isso.

## Por que ela responde rápido

Três coisas: o modelo pensa menos, a fala começa antes e o áudio é preparado adiantado.

**Pensar menos** — os modelos novos do Gemini raciocinam antes de responder, e para "abre o Spotify" isso é latência pura. A E.V.E pede o nível mínimo de raciocínio (`thinkingLevel: low`); se o modelo não conhecer esse ajuste, ela desce para o formato anterior (`thinkingBudget: 0`) e depois para nenhum, sozinha.

**Começar antes** — a resposta do modelo é lida **conforme sai** (streaming SSE). Assim que a primeira fala fecha — umas quatro dezenas de caracteres terminando em pontuação — ela já começa a falar, enquanto o resto ainda está sendo gerado. Os pedaços entram numa fila, e o áudio do pedaço seguinte já vai sendo preparado enquanto o atual toca; sem isso haveria um silêncio entre cada frase.

Se o endereço de streaming não responder, ela repete pelo caminho normal — nunca fica muda por causa disso.

Uma sutileza do streaming que custou um erro em uso: os modelos novos anexam um `thoughtSignature` à chamada de ferramenta e **exigem esse campo de volta** no pedido seguinte. Remontar a parte à mão (só o `functionCall`) jogava a assinatura fora, e a API recusava a conversa inteira com *"Function call is missing a thought_signature"*. Agora as partes são guardadas como vieram, e há um teste que falha se alguém voltar a remontá-las.

## O fundo

Atrás da esfera há uma grade de blueprint, em duas camadas: a fina de 34px dá textura, a grossa de 170px dá estrutura. Bem apagada de propósito — ela existe para o fundo não ficar vazio, não para competir com a esfera. Uma máscara radial apaga as bordas, senão a grade terminaria num corte reto no meio da tela. E ela some um pouco quando a voz sobe, para a esfera ficar sozinha no momento em que importa.

## A esfera

Três camadas, e é a soma delas que dá a leitura:

**Arcos de círculo máximo.** Um círculo máximo é a maior circunferência que cabe numa esfera; em perspectiva ele vira uma elipse cruzando o disco inteiro — são as curvas largas. Cada um nasce num plano sorteado, então eles se cruzam em ângulos irregulares, em vez da grade de meridianos que a versão anterior tinha. São arcos **parciais**, com as pontas soltas: círculo fechado pareceria um aro de brinquedo.

**Trilhas de circuito.** Caminhos que andam sobre a superfície em ângulo reto — um trecho variando só a longitude, o seguinte só a latitude, com um ponto em cada curva de 90°. É a alternância que produz os degraus; variar os dois ao mesmo tempo daria uma linha torta qualquer. São elas que fazem parecer placa de circuito, e não teia.

**Núcleo em átomo.** Três elipses cruzadas girando em ritmos diferentes, o estouro branco no centro e espículas curtas saindo dele — sem as espículas o núcleo é só um ponto aceso.

O que se move: os sinais percorrendo as trilhas (a imagem de referência é parada; isto não pode ser), a poeira derivando pela casca, as órbitas do átomo girando, e a esfera inteira respirando com a voz.

**A geometria é calculada uma vez**, na partida. Arcos, trilhas e poeira nunca mudam — por quadro só rodam a projeção e o que se move. São ~757 segmentos em **27 operações de pintura**, graças ao agrupamento por transparência.

## Consumo de GPU

Quatro escolhas seguram o custo do gráfico, e as três primeiras dá para regular em Configurações › Visual:

1. **Limite de quadros por segundo.** 60 fps não deixa a esfera mais bonita, deixa a GPU mais quente. O padrão é 30 em uso e **10 parada** — que é como ela passa a maior parte do tempo.
2. **Teto na densidade de pixels.** Em tela retina, desenhar em 2× quadruplica a área pintada. O padrão é 1,5×, indistinguível a olho nu.
3. **Agrupamento por transparência.** Centenas de segmentos saem em ~27 operações de pintura por quadro, não uma por segmento.
4. **Geometria calculada uma vez**, como descrito acima.

O modo **econômico** desce para 18 fps (6 parada), 1× de densidade, sem partículas e com metade das linhas. O painel de configuração mostra os números do modo escolhido.

## Configurações (⌘,)

- **Geral** — nome, pronúncia, como ela te chama, jeito de falar (doce, direta, divertida), modo do microfone, pausa até ela responder, sugestões espontâneas, notificações.
- **Voz** — vozes do macOS (grátis, offline) ou ElevenLabs (mais naturais, cota mensal gratuita), com **velocidade** e **tom**. O tom usa o comando `[[pbas]]` do `say`: mais baixo soa grave e calmo, mais alto soa leve.
- **Visual** — cinco temas (holográfico, âmbar, esmeralda, violeta, monocromático), tamanho da esfera e modo de desempenho do gráfico. O tema vale para tudo, inclusive para as cores da esfera e do monitor.

**Claro e escuro** é um eixo à parte, no botão da barra de cima — lua no escuro, sol no claro: o tema escolhe a cor de destaque, o modo escolhe o fundo. Assim quem gosta do âmbar continua no âmbar nos dois.

As paletas claras são escritas à mão, uma por tema, porque inverter por fórmula não funciona: num fundo quase preto um ciano pastel brilha, no branco ele some. E a esfera muda três decisões no claro — o realce deixa de ser branco (branco sobre branco não existe), o halo deixa de somar luz e vira sombra de contorno, e os traços finos levam reforço de opacidade para não sumirem. Um teste falha se algum tema ficar sem versão clara, e outro falha se a esfera voltar a pintar branco puro no modo claro.

As barras do btop guardam a cor de bloco apagado numa variável (`--barra-off`), e um teste proíbe regra de tema mirar `.barra i`. Isso não é zelo: o modo claro teve uma regra com especificidade maior que a dos blocos acesos, e **todas as barras sumiam** — acesas pintadas com a cor de apagado, sem erro nenhum em lugar algum.

E um terceiro mede o **contraste** das dez paletas pela régua da WCAG: texto ≥ 7×, secundário ≥ 4,5×, destaque ≥ 3×. A olho nu "parece legível" engana — um cinza-azulado sobre quase preto parece bom e dá 3×, que é reprovado. Era por isso que estava fraco.
- **Lembretes** — os pendentes, com cancelar.
- **Cérebro** — a chave de API e qual modelo está em uso.

Se a ElevenLabs falhar por qualquer motivo — cota, chave sem permissão, internet fora —, ela avisa uma vez e continua falando com a voz do macOS. Nunca fica muda.

As vozes do macOS que vêm de fábrica são de qualidade "compacta". Para uma bem melhor: Ajustes do Sistema › Acessibilidade › Conteúdo Falado › Voz do Sistema › **Gerenciar Vozes** › Português (Brasil) — escolha uma *Premium* ou *Aprimorada*. Depois de baixada, ela aparece sozinha no seletor (o botão "Baixar vozes melhores" abre esse painel).

## Permissões do macOS que não somem

Se a cada reinstalação o macOS voltava a pedir microfone, reconhecimento de fala e automação, não era mania dele — eram duas falhas de assinatura.

**1. Os helpers nativos não estavam assinados.** `codesign --deep` não alcança `Contents/Resources/`, que é onde moram `ev-listen` e `ev-pdf`. O `ev-listen` é justamente quem pede microfone e fala, e um binário sem assinatura não tem identidade estável para o sistema guardar. Agora o `pack.sh` assina **de dentro para fora**: helpers primeiro, bundle depois (o contrário quebraria o selo do bundle).

**2. Assinatura ad-hoc identifica o app pelo hash do binário.** Compare:

```
E.V.E (ad-hoc)  → designated => cdhash H"daf5e541174a7156ea98301e75e051446947b437"
Obsidian        → designated => identifier "md.obsidian" and anchor apple generic and certificate …
```

O TCC — o banco de permissões do macOS — guarda a autorização amarrada a esse requisito. O do Obsidian é o **nome + certificado**, que não muda quando ele é atualizado. O da E.V.E era o **hash do binário**, que muda em toda compilação: para o sistema, era sempre um aplicativo novo.

### Resolvendo de vez

```bash
bash build/criar-certificado.sh && npm run install-app
```

O script cria um certificado de assinatura **seu**, local, que não sai desta máquina e não vale como assinatura da Apple — serve só para o seu Mac reconhecer o seu app sempre como o mesmo. Depois disso o requisito passa a ser `identifier "com.matheus.eve" and certificate leaf …`, e reinstalar não mexe mais nas permissões.

Duas janelas podem aparecer, uma vez cada: a senha do seu usuário (é o chaveiro, não uma conta online) e um pedido do `codesign` para usar a chave — clique em **Sempre Permitir**.

Depois de trocar a assinatura, o macOS vai pedir as permissões **uma última vez**: as de antes estavam amarradas ao hash velho. Daí em diante, ficam.

Para desfazer: Acesso às Chaves › login › Meus certificados › apague "E.V.E Local Signing". O `pack.sh` volta sozinho para ad-hoc, avisando no terminal.

Sem o certificado o app continua funcionando normalmente — só com as permissões voláteis, e o build diz isso em voz alta a cada compilação.

## Segurança

Três travas que não dependem de o modelo se comportar:

1. **Comandos destrutivos** (qualquer `rm`, `find -delete`, `sudo`, `shutdown`, `diskutil erase`, `chmod -R`, `git reset --hard`/`clean -f`, `truncate`, `rsync --delete`, `curl … | sh`, AppleScript com privilégio de administrador, esvaziar o Lixo…) não executam de primeira: ela explica o risco e espera você confirmar em voz alta. `>` por cima de um arquivo que já existe também espera, porque apaga o conteúdo sem `.bak`. A lista está em `DANGEROUS`, no `tools.js`, e `test/travas.test.js` confere o que barra e o que segue livre.
2. **Apagar é mandar para o Lixo**, pelo Finder — dá para recuperar. Ela nunca usa `rm` para apagar arquivo seu. Fora da sua pasta, ou a pasta inteira, só com o seu sim. Sobrescrever um arquivo existente guarda um `.bak` ao lado, e nem `write_file` nem `edit_file` escrevem no cofre da memória.
3. **Mensagem para outra pessoa sempre pede confirmação**, mesmo sem nada de perigoso no texto: ela lê em voz alta para quem vai e o que vai, e só manda depois do seu sim. (No WhatsApp ela deixa pronto e o enter é seu — ver acima.)

4. **Senha não vai para o provedor** (29/11/2026). Às 16:01 a senha do sistema do trabalho colada no chat foi para a nvidia, o log e o cofre. Agora a régua do `segredos.js` pega `senha: X`, `senha do wifi: X`, `a senha é X` (quando X parece senha: letra e número ou símbolo), `DB_PASSWORD=X`, `"password": "X"`, e token/secret/api_key com valor longo; conversa sobre senha ("a senha é obrigatória") passa intacta. E ela é aplicada em **todo caminho até o modelo**, não só no chat:

   | Caminho | Onde está a trava |
   | --- | --- |
   | O que você fala ou escreve | `main.js`, antes de tudo (rede, log, histórico) |
   | Arquivo anexado | `brains.js`, nos três formatos de mensagem |
   | Resultado de ferramenta (arquivo lido, terminal, área de transferência, tela do navegador, Notion) | `tools.js`, `executar`, antes de voltar ao modelo |
   | Prompt (notas do cofre, fio da conversa anterior) | `brains.js`, `semSegredosNoPrompt` em todo cérebro |

   O caminho de volta também é travado: como ela só vê `[senha escondida]`, `write_file` e `edit_file` recusam gravar a marca, senão regravar um `.env` trocaria a senha real por ela. `test/senhas.test.js` cobre cada caminho. O que **não** é coberto: senha dentro de uma imagem ou PDF escaneado que você anexar (vai como imagem) e senha sem rótulo nenhum solta numa frase.
5. **Chave colada no chat não sai do Mac** (`segredos.js`, 28/11/2026). Em 27/11 a chave do Notion colada no chat foi numa busca na web, em catorze `curl`, no `eve.log` e na nota da conversa no cofre. Agora chave com prefixo conhecido (`ntn_`, `secret_`, `gsk_`, `nvapi-`, `AIza`, `sk-`, `tvly-`…) é trocada por `[chave escondida]` logo na entrada, antes da rede, dos agentes, do histórico e do log; o modelo recebe só uma nota dizendo que havia uma e que o lugar dela é Ajustes › Conexões. O log e as conversas salvas passam pela mesma régua, e `web_search`/`read_webpage` recusam chave na consulta. Id de página do Notion e hash de commit não são chave.

Fora disso, ela executa o que você pedir com as suas permissões de usuário — trate-a como um terminal que entende português.

O raciocínio sempre passa pela internet (é a API do motor escolhido). A **transcrição** só fica 100% no seu Mac se o modelo de voz offline estiver instalado: Ajustes do Sistema › Teclado › Ditado, com Português (Brasil). Sem ele, a Apple transcreve nos servidores dela. O app registra qual modo está em uso no log (`{"type":"engine","onDevice":true|false}`).

## Quando o provedor falha

**Erro passageiro tenta de novo antes de trocar (29/11/2026).** Às 17:57:56, no meio de um pedido com nove leituras do Notion já feitas, a nvidia respondeu "502 Upstream request failed" e o pedido morreu: o 502 não estava em nenhuma regra (só 503 e 504 trocavam de provedor). Agora 500 e 502 valem **uma** nova tentativa no mesmo provedor, 2 s depois, que guarda o histórico e o que ela já fez; se falhar de novo, passa para a reserva. Se ela já tinha começado a falar, não repete (a fala sairia duas vezes). Um 400 nunca é passageiro. `test/passageiro.test.js`.

Ela se vira sozinha antes de reclamar, porque cada falha pede uma reação diferente:

| Erro | O que ela faz |
| --- | --- |
| **429 por minuto** | espera os segundos que o Google pede e repete no mesmo modelo |
| **429 por dia** | troca de modelo — a cota diária é por modelo — e grava o que funcionou. A gravação é só no fim: o modelo vai para o disco depois de responder, nunca no instante da troca |
| **503 lotado** | troca de modelo na hora, **sem esperar** — a fila é por modelo e a conta tem dezoito. Só quando todos estão lotados é que ela espera (1,5 s, depois 4 s) e recomeça pelo preferido. A troca não é gravada: a fila é temporária |
| **sotaque trocando no meio da resposta** | o idioma vai **fixo** no pedido à ElevenLabs. Os modelos flash/turbo detectam o idioma por pedido, e desde que a fala passa frase a frase, cada fragmento era detectado sozinho: bastava uma frase curta com palavra inglesa ("abri o Safari") para aquele trecho sair com sotaque inglês e o seguinte voltar ao português |
| **a mesma ferramenta em laço** | chamada idêntica, com argumentos idênticos, passa duas vezes (uma falha de rede merece segunda tentativa) e da terceira em diante devolve um recado em vez do resultado. Sem isso ela chamou `ler_pdf` catorze vezes seguidas num dia só, gastou os dezesseis turnos e terminou sem responder: o resultado nunca mudava, e o histórico que provaria que ela já tinha tentado era justamente o que estava sendo cortado |
| **PDF grande** | o texto volta cortado em 24 mil caracteres, no fim de uma linha, com um aviso dizendo como pedir o resto (`pagina`) e que repetir a chamada não muda nada. Um PDF de 60 páginas passa de 150 mil caracteres — entregue inteiro, o que sai do histórico para abrir espaço é a pergunta dele |
| **"pôs no calendário" e não pôs** | calendário e lembrete eram a mesma coisa para ela, porque **calendário não existia no app**: ela chamava `create_reminder`, o lembrete interno que mora num JSON, e respondia "pronto" com toda a honestidade. Agora há `criar_evento` e `listar_eventos`, por EventKit — o mesmo banco do Calendário.app, então o evento aparece no app, no iPhone e no iCloud. O prompt separa os dois em palavras, e em caso de empate manda fazer o **evento**, que é o que ele consegue ver |
| **pedido repetido virando lembrete repetido** | lembrete idêntico (mesmo texto, mesma hora, ainda pendente) devolve o que já existe em vez de criar outro. Ele pediu o mesmo compromisso duas vezes porque o primeiro não aparecia no calendário, e ficaram dois lembretes do casamento e **três** da UFPR, que tocariam três vezes no mesmo minuto. Repetir o pedido é o que qualquer pessoa faz quando acha que não deu certo |
| **conexão travada** | todo pedido tem prazo — 45 s no pedido comum, 25 s até o modelo começar a responder e 20 s de silêncio no meio da resposta. Sem isso, uma conexão pendurada deixava ela "pensando" indefinidamente |
| **404 / modelo aposentado** | pergunta a lista atual ao Google e desce para o próximo |
| **histórico comendo a cota** | o teto do histórico é **de quem responde**. No Groq são 14 mil caracteres, porque o limite dele é de 8.000 tokens **por minuto** e o custo fixo de um pedido já é ~3.000. Nos outros são 60 mil: a NVIDIA não devolve nenhum `x-ratelimit-*` e limita pedidos, não tokens. Enquanto o teto do Groq valia para todos, uma pesquisa (4.104 caracteres) ocupava 29% da memória dela, e numa conversa de dez trocas ela chegava ao fim lembrando só das seis últimas |
| **limite batido (429 nos outros provedores)** | nenhum deles diz quantos segundos faltam, como o Google diz — então não há o que esperar: ela passa para o próximo provedor configurado |
| **cota da ElevenLabs esgotada** | ela avisa que a **cota** acabou e que a chave está boa, diz a data em que a cota renova, e passa a falar com a voz do macOS. A ordem das verificações importa: a ElevenLabs manda **401** quando a cota acaba, não 429, e enquanto o 401 era conferido primeiro o aviso dizia "chave inválida, gere outra" com a chave perfeitamente boa |
| **400 "not enabled for this model"** | é um modelo que não conversa (um transcritor, por exemplo): ela troca e **descarta** esse modelo pelo resto da sessão. Esses nomes também já são filtrados antes de entrar na lista de candidatos |
| **modelo salvo imprestável** | o modelo gravado no `config.json` só vale se ele conversa; se não, ela consulta a lista da conta e grava o primeiro que **responder de verdade** |

Só quando tudo isso falha ela avisa — e a mensagem diz qual dos casos é.

**Esc cancela de verdade**: derruba o pedido em andamento, não só a fala. Voltar a falar com ela enquanto ela pensa também cancela — a resposta anterior já não interessa.

## Diagnóstico

Tudo fica em `~/Library/Logs/E.V.E/eve.log`: teclas, comandos da escuta, troca de modelo, erros da API, lembretes disparados. Cada pergunta abre e fecha um bloco:

```
[2026-11-25 20:45:42] ── #3 falou: "Apaga o arquivo teste"
[2026-11-25 20:45:43] ferramenta: trash_file · filepath="teste"
[2026-11-25 20:45:43]   ↳ trash_file ✗ 38 ms · erro: Esse caminho não existe.
[2026-11-25 20:45:44] ── #3 fim · 2,1 s · 1ª fala em 1,4 s · 1 ferramenta (1 falhou) · nvidia · resposta de 96 caracteres
```

- **Data em toda linha.** Antes, só a hora: um mês de log sem saber de que dia era cada linha.
- **O que você escreve também entra** (`escreveu:`), não só o que fala.
- **Cada ferramenta tem resultado e tempo** (`↳ ✓` ou `✗` com o erro). Antes, o log só dizia que ela tinha sido chamada.
- **"1ª fala em"** é o tempo até a primeira palavra dela, que é o que se sente como demora.
- Passou de 2 MB, o log vira `eve.log.1` e começa outro.

O formato está em `registro.js`, conferido por `test/registro.test.js`.

```bash
tail -f ~/Library/Logs/E.V.E/eve.log
```

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `main.js` | janela, estado, voz, escuta, painel, lembretes e a ponte com a interface |
| `brains.js` | os cérebros (Gemini, Claude e o adaptador OpenAI para Groq/Mistral/Cerebras/OpenRouter), a corrente de reserva e o prompt montado a cada pedido |
| `tools.js` | as 24 ferramentas e as travas de confirmação |
| `web.js` | a corrente de buscadores, o cache e a leitura de páginas |
| `pdf.js` | leitura de PDF pelo helper nativo |
| `skills.js` | as skills: índice para o prompt, roteiro sob demanda, criação |
| `sistema.js` | CPU, memória, GPU, bateria, disco |
| `lembretes.js` | interpretação de horário, agendamento e persistência |
| `agentes.js` | quanto cada provedor foi usado hoje, e quanto resta — lendo o saldo dos cabeçalhos |
| `memoria.js` | o cofre de `.md`: índice para o prompt, leitura sob demanda, escrita com backup |
| `calendario.js` | o Calendário do macOS, pelo helper `native/ev-cal` (EventKit) |
| `tts.js` | ElevenLabs (a voz do macOS fica no `main.js`) |
| `native/ev-listen.swift` | motor de escuta (SFSpeechRecognizer, pt-BR) |
| `native/ev-pdf.swift` | leitor de PDF (PDFKit) com OCR de página escaneada (Vision) |
| `renderer/index.html` | a interface |
| `renderer/interface.js` | temas, registro, monitor btop, teclado, anexos e configurações |
| `renderer/esfera.js` | a esfera de dados (arcos, trilhas de circuito, poeira e o núcleo em átomo) |
| `build/make-icon.swift` | o ícone: disco, órbita e fundo — três formas, pensadas para 16 px |
| `build/criar-certificado.sh` | a identidade local que faz as permissões do macOS persistirem |
| `build/pack.sh` | compila o Swift, gera o ícone, empacota e assina |

## Modificar e reinstalar

```bash
cd ~/EV && npm run install-app
```

Testes (não precisam de chave nem de internet, exceto o do painel, que mede esta máquina):

```bash
cd ~/EV && npm test
```

Roda todos os `test/*.test.js`; `npm test memoria` roda só os que casam com o nome. `npm run verificar` soma a checagem de sintaxe e do Swift. O `install-app` só instala com tudo passando, commit no GitHub e a E.V.E fechada.

Para fixar um modelo específico, adicione `"model": "gemini-flash-latest"` no `config.json` — sem isso, ela pergunta ao Google qual o melhor disponível e troca sozinha quando um modelo é recusado.
