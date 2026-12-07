# Sexta-Feira (ex-E.V.E)

Assistente de voz em português para macOS. Chamava-se E.V.E até 25/11/2026: pastas de dados, log, bundle id e certificado continuam com o nome antigo de propósito (README, início). Electron, JavaScript CommonJS, helpers em Swift. Sem TypeScript nem lint.
O `README.md` explica o porquê de cada decisão: **leia a seção do assunto antes de mudar comportamento**.

## Comandos
Use o Node do nvm: `export PATH=~/.nvm/versions/node/v24.14.0/bin:$PATH`.
- `npm test`: todos os testes, sem rede; `npm test memoria pdf`: só os que casam
- `npm run verificar`: sintaxe, Swift e testes. Rode antes de dizer "pronto"
- `npm run install-app`: troca o app instalado. Siga a skill `instalar`: ao terminar uma mudança no app, instale sem perguntar

Não abra o app (`npm start`) sem pedido. O teste de sistema mede esta máquina.

## Onde fica
- `main.js`: Electron, voz e canais; `preload.js`: ponte; `renderer/`: interface
- `brains.js`: prompt, provedores e corrente de reserva; `agentes.js`: consumo
- `chats.js`: conversas da barra lateral; `sessoes.js`: uma sessão (cérebro e turno) por conversa, para ela trabalhar em várias ao mesmo tempo; `aprendizados.js`: erros e lições no cofre; `honestidade.js`: trava contra "feito" com ferramenta em erro
- `tools.js`: ferramentas e travas; `escolhas.js`: botões de resposta e o sim que só ele dá; `memoria.js`, `conversas.js`, `skills.js`: cofre do Obsidian
- `registro.js`: formato do `~/Library/Logs/E.V.E/eve.log` (leia para diagnosticar)
- `build/make-icon.swift`: ícone, logo e ícone da barra de menus a partir de `assets/logo-original.png`
- `rede.js`: rede neural pulsada (do Pestinha); `sentidos.js`: o Mac como canais; `iniciativa.js`: travas e mensagens por conta própria. Mudou peso? `npm test mente`. Sentido ou iniciativa nova: no FIM das listas de rede.js (o sorteio antigo não muda), com fato em `FATO`, frase, intervalo, rótulo em `renderer/interface.js` e número em `TRAVAS.md`
- `perguntas.js`: o que ela quer saber dele (iniciativa PERGUNTAR) e a leitura das respostas de ajuste (cidade, orçamento, expediente); `clima.js`: chuva pelo Open-Meteo (sem chave)
- Modo tarefa: `TAREFA_LONGA` (seletor.js) e skill pelo "/" dão `passos: PASSOS_TAREFA` (120) ao `brain.ask`; os freios são `prazoDoPedido`, `encolherNoTurno` e `depoisDoFreio` no brains (`test/tarefa.test.js`); os botões do fim seguem as `[opções]` dela (`opcoesDela` em escolhas.js)
- `achaNota.js`: rede (BM25 + softmax sobre as notas) que lê o cofre e acha a nota de cada pergunta para `memoria.relevantes`; treinada pelo main na abertura e quando o cofre muda. Mudou peso? `node scripts/medir-busca.js` (perguntas reais fora do repositório)
- `seletor.js`: rede que escolhe as famílias de ferramenta de cada pedido para a nvidia (núcleo sempre; na dúvida todas; `mais_ferramentas` abre todas no mesmo pedido, em `escolhaDoPedido` no brains). Aprende com o que cada pedido usou (`seletor.json`); na primeira abertura, com o eve.log. Família nova ou ferramenta nova: ponha numa família (`test/seletor.test.js` confere)
- `roteador.js`: rede que decide se o pedido é leve (modelo rápido) ou forte (`modeloForte` do provedor de ação, só naquele pedido); nível em ⌘, › Cérebro (`nivelInteligencia`); aprende com quantas ferramentas cada pedido usou (`roteador.json`; `test/roteador.test.js`)
- `pensamento.js`: rede de linguagem que responde sozinha (só leitura, em código) antes dos agentes; `lembrancas.js`: respostas de conhecimento que ela aprendeu com os agentes; `cerebroRede.js`: diário da rede em `<cofre>/rede/`; `glossario.js`: `GLOSSARIO.md` e `TRAVAS.md` no cofre (números das constantes; mudou uma trava, mude a nota); `renderer/abertura.js`: animação do primeiro uso do dia
- `gastos.js`, `calculo.js`, `calendario.js`, `lembretes.js`, `web.js`, `pdf.js`, `sistema.js`, `tts.js`
- `navegador.js`: janela de navegador dela com login persistente (`persist:navegador`, criada em `abaDoNavegador()` no main); abre, lê, clica, digita e aprende sistemas web para `<cofre>/sistemas/`. Clique que muda dado espera o sim; senha é dele
- `notion.js`: lê o Notion dele (só leitura); a chave fica em Ajustes › Conexões (`notionKey`)
- `notionCofre.js`: copia o Notion inteiro para `<cofre>/notion/` pelo código, em segundo plano (abertura com mais de 12 h, chave nova, "tudo"); só relê o que mudou. Só o mapa entra no índice; as páginas entram pelo `relevantes`. `filaDoNotion.js` conta o que ela leu delas e devolve a próxima (`<cofre>/notion/.lidas.json`)
- `native/*.swift`: escuta, PDF e Calendário
- `esfera.js`, `index.html` e `interface.js` na **raiz** são cópias ignoradas: edite as de `renderer/`

## Regras
- **Duas vozes:** a nvidia decide e age primeiro; o groq/qwen só escreve conversa. Não inverta, não junte num modelo só, não tente consertar identidade pelo prompt: tudo já foi medido.
- **Ferramentas custam tokens:** o teto está em `test/tools.test.js`. Não aumente; encurte outra descrição.
- **Travas em código, não no prompt.** `confirmed=true` só vale depois do sim dele (`escolhas.js`). O que não tem volta e mensagem para outra pessoa esperam o sim. Nunca afrouxe sem pedido; `test/travas.test.js` cobre.
- **Conta é do código** (`calculo.js`, `gastos.js`), nunca do modelo. Dinheiro não perde dado nem muda data em silêncio.
- **Memória não apaga:** gravar no cofre passa por `memoria.js`.
- Ela nunca diz que fez o que não fez: ferramenta que falha devolve erro claro.
- **Pensamento local só lê**, com duas exceções: os ajustes dela (voz e abrir com o Mac, limiar de 85%) e, desde 30/11/2026 a pedido dele, o lembrete DELA (`lembrar`): só quando `pedidoDeLembrete` (lembretes.js) entende o pedido e a hora, a resposta vem do que lembretes.js gravou e "não era isso" apaga. Mandar, apagar, Calendário, app Lembretes e lembrete que repete continuam dos agentes. `test/pensamento.test.js` tem a lista que nunca pode ser local.
- **Conversas simultâneas:** estado de turno mora na sessão (`sessaoDoTurno()`), nunca em global do main. O sim de uma conversa não aprova o pedido de outra (`test/escolhas.test.js`).
- Canal novo: `main.js`, `preload.js` e `renderer` juntos (`test/ponte.test.js` confere).
- Permissão do macOS depende de `Info.plist` e assinatura: leia essa seção do README antes de mexer.
- Corrigiu bug? Primeiro o teste que falha; comente a causa e a data do log.
- Chaves e dados ficam em `~/Library/Application Support/E.V.E/`. Nunca versione, imprima nem use dados reais em teste.
- Repositório privado. Commits em português no formato `Área: o que mudou`, sem coautoria, com push.

## Pronto quando
`npm run verificar` passa, o commit está no GitHub e, se mudou o app, está instalado. Voz, microfone, permissões e provedores reais não são testados aqui: diga isso.
