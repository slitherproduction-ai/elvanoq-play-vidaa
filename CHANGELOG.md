# 1.2.19 — 12/12/2026

Detalhes pelo destaque na hora, igual à Samsung MSX 1.2.20 (testada) e ao Android 2.17.99.

- **Pedido compartilhado** (`metadataService.js`): o destaque da Início e os Detalhes usam a mesma resposta do servidor (`get_vod_info` / `get_series_info`), inclusive se ainda estiver chegando. Abrindo pelo destaque, sinopse, fundo, direção, elenco e episódios aparecem na hora, e reabrir um título visto há pouco não pede de novo. Só em memória; até 20 filmes e só as 2 últimas séries; falha não fica guardada; outra lista limpa o que estava guardado.
- **Menos memória no destaque** (`homeView.js`): o item da lista guarda só ano, nota e gêneros (antes, a resposta inteira com todos os episódios da série).
- Teste novo: `tests/metadata-shared.test.cjs`.

# 1.2.18 — 11/12/2026

Notas de críticos e público e sinopse inteira nos Detalhes, iguais à Samsung MSX 1.2.19 (onde foram testadas).

- **Notas**: abaixo da sinopse, **Críticos** (porcentagem) e **Público** (nota de 0 a 10), com ícones próprios, verde quando boa e vermelho quando fraca, e o selo **Aclamado pela crítica** quando críticos ≥ 90% e público ≥ 7,5 ou Metascore ≥ 75. Filmes e séries (séries quase sempre só com a nota do Público). Sem nota ou sem resposta, a linha não aparece.
- Na série, a linha fica entre a sinopse e os botões; título, informações e sinopse sobem 64 px só quando há nota.
- `src/services/ratingsService.js`: a TV pede ao Portal (função `title-ratings`) só o que identifica o título (ID do TMDB/IMDb da lista, ou título e ano; `media_type: 'tv'` nas séries). Nunca vai usuário, senha, servidor nem endereço do vídeo.
- **Sinopse inteira**: quando a sinopse não cabe nas 2 linhas, aparece **Mais**. ↑ nos botões foca o **Mais**; OK abre um painel com título, ano, gênero, a sinopse inteira, Direção e Elenco. ↑/↓ rolam; Voltar ou OK fecham e devolvem o foco.
- Testes novos: `tests/ratings.test.cjs` e `tests/synopsis.test.cjs`.
- Novidade no Sobre (VIDAA).

# Changelog — ELVANOQ Play VIDAA

## 1.2.17 — 08/12/2026

Auditoria de desempenho da TV ao Vivo (VIDAA), na mesma linha das melhorias do Android 2.17.93 e do Vega 1.2.10:

- **Contagem de Favoritos guardada**: a coluna de categorias mostra quantos favoritos há, e essa conta era refeita a cada página da lista (cada canal da lista comparado com cada favorito, e o nome de cada favorito limpo de novo). Agora só é refeita quando a lista de canais, os favoritos ou o "Juntar qualidades" mudam. O mesmo para os grupos de favoritos da categoria Favoritos.
- **Favoritos com índice**: `isFavorite` consulta um índice por id, refeito só quando a lista salva muda (antes percorria até 300 favoritos a cada linha).
- **Juntar qualidades**: `EP.ChannelGroups.key` e `label` guardam o resultado por nome (antes: NFD + 4 expressões por canal a cada troca de categoria).
- **Listas M3U**: com ▲/▼ na coluna de categorias, a lista da categoria é montada 0,3 s depois do último toque (antes, a cada toque). Qualquer outra tecla aplica na hora. Listas Xtream sob demanda seguem como antes.
- Teste novo: `tests/live-performance.test.cjs`. `?v=vidaa-1.2.17` em `ns.js`, `liveTVView.js` e `channelGroups.js`.

## 1.2.16 — 06/12/2026

- **Dica de favoritar igual à do Roku**: embaixo da prévia da TV ao Vivo, as teclas aparecem como botões — `[OK] Tela cheia` e `[AZUL] ♡ Favoritar este canal` (ou "Tirar dos favoritos", com o coração vermelho); sem prévia, também `[→] Prévia`; com prévia, "ou → de novo" (controles do MSX nem sempre mandam AZUL). Depois de favoritar, o texto confirma por 2 s ("Adicionado aos favoritos" / "Removido dos favoritos"). Avisos (PIN, prévia que não abriu) aparecem no lugar dos botões.
- **Player ao vivo**: ao lado de "Trocar de canal", o botão `[AZUL] ♡ Favoritar` / "Tirar dos favoritos". Favoritar no player vale para todas as qualidades do canal agrupado (como na lista), e a lista volta com os corações atualizados.
- `?v=vidaa-1.2.16` em `ns.js`, `i18n-en.js`, `liveTVView.js`, `playerView.js` e `app.css`.

## 1.2.15 — 04/12/2026

- **Lista vencida**: quando o servidor não devolve o JSON do Xtream (corpo vazio, "null", um texto ou avisos do PHP antes do JSON), o app não diz mais "A resposta não é uma lista". Ele lê o JSON mesmo com lixo em volta (status Expired → "A lista venceu em dd/mm/aaaa"), reconhece textos como "expired"/"vencida", e testa o servidor com um usuário falso: se ele responder como Xtream, mostra **"A lista venceu ou foi bloqueada"** (fale com a sua revenda). Endereço errado continua "A resposta não é uma lista". Vale também para links M3U get.php vazios.
- Teste: `tests/list-expired.test.cjs`.

## 1.2.14 — 03/12/2026

Melhorias do player trazidas da LG/Samsung MSX 1.2.14 e 1.2.15 (telemetria de reprodução de 27/11 a 03/12):

- **Recuperação de travamentos mais rápida**: buffer vazio com a rede parada conta como sem sinal mesmo quando a TV informa `readyState` 4; reconecta em 8 s no ao vivo e 15 s no filme (antes 12/20 s). Micro-salto que não destrava em 6 s reconecta na hora (≈ 16 s, antes 30–32 s).
- **Sem MPEG-TS onde ele não toca** (VIDAA pelo MSX num aparelho Android): ao vivo sempre em HLS, sem troca automática para TS. TVs VIDAA seguem como antes.
- **Fontes H.265 por último** quando a TV responde que não decodifica H.265; na dúvida, a ordem da lista não muda.
- **Telemetria**: `session_playing` leva o tempo até tocar e `inicio`/`retomado; metadados N ms`.
- Testes: `tests/msx-formatos.test.cjs` e `tests/player-watchdog.test.cjs`. `?v=vidaa-1.2.14` nos arquivos alterados.

## 1.2.13 — 28/11/2026

- **Lista de qualidades no player ao vivo** (igual a Samsung MSX / LG MSX 1.2.13): OK no botão Fonte deixa de alternar em ciclo e abre um painel acima dele com as qualidades do canal, a atual marcada. ↑/↓ escolhe, OK troca, Voltar fecha. Depois da troca o foco continua em Fonte.
- Visual autoral no painel (foco sutil), igual às outras TVs web.

## 1.2.12 — 28/11/2026 (VIDAA pelo Media Station X + todas as novidades)

- **Abre pelo Media Station X**, igual à LG MSX e à Samsung MSX: no app MSX da TV VIDAA, digite `vidaa.elvanoqplay.app` (com o cadeado). O Worker entrega `/msx/start.json` → `/msx/launch.json` → bloco "Abrir ELVANOQ Play", que abre o app em `http://vidaa.elvanoqplay.com/` (HTTP, sem bloqueio de vídeo `http://` por conteúdo misto). `AUTO_OPEN=true` no Worker abre direto, sem o bloco.
- Continua abrindo direto pelo endereço (loja VIDAA / navegador da TV), no mesmo Worker.
- **Código atualizado para o da LG MSX / Samsung MSX 1.2.12** (antes: base Samsung MSX 1.1.5). Chegam ao VIDAA, entre outras: DNS seguro, acesso por código do servidor lembrado na TV, tela Bem-vindo de volta, favoritar com coração, destravar sem reconectar, telemetria anônima de reprodução, "A lista não abriu" com motivo, juntar qualidades do mesmo canal, hora do servidor no guia, inglês, Ajustes premium, busca na TV ao Vivo, abertura rápida pela prévia. Detalhes de cada uma no histórico abaixo.
- Identidade: SHA-256 do ID do aparelho (`Hisense_GetDeviceID`) quando a página consegue lê-lo; dentro do MSX (ou sem a API), identidade local aleatória. Código `VD-…`, `platform: "vidaa"` no Portal e na telemetria.
- Voltar na tela raiz: `Hisense_closeApp()`; dentro do MSX volta ao MSX (histórico); por último `window.close()`.
- Ajustes › Sobre: entrada nova nas Novidades (PT/EN).
- Deploy automático a cada push na `main` (workflow "Deploy VIDAA Worker"), como na LG MSX.

## 1.0.0 — 11/11/2026

- Primeira versão VIDAA (base Samsung MSX 1.1.5), app hospedado em `vidaa.elvanoqplay.app` / `.com`, código `VD-`.

---

# Histórico do código compartilhado (LG MSX / Samsung MSX)

# 1.2.12 — 2026-11-27

- **DNS seguro** (anti-bloqueio de DNS da operadora; especificação `claude/dns-alternativo.md` do Projeto). Novo `src/core/dns.js` (`EP.Dns`, ES5): quando um pedido `http://` à lista falha por erro de rede, a TV pergunta o IP ao Google (`https://8.8.8.8/resolve`), à Cloudflare (`https://1.1.1.1/dns-query`) e ao Portal (função `dns-resolve`), descarta respostas de bloqueio (`0.0.0.0`, `127.x`) e repete o mesmo endereço pelo IP; se funcionar, o servidor fica marcado por 6 h (cache em `localStorage`). `EP.Http.get` (`src/core/http.js`) tenta pelo IP antes de desistir (e antes do relay `/api/fetch`, que sai de IPs da Cloudflare). Pedido do dono do servidor: nada passa por servidor de terceiros, a conexão sai da TV.
- **Player** (`src/views/playerView.js`): servidor marcado abre direto pelo IP; numa falha de abertura, antes da tela de erro, uma tentativa "Tentando pelo DNS seguro…" pelo IP (uma vez por conteúdo).
- Limites: só `http://` (em HTTPS o certificado não bate com o IP); o navegador não deixa enviar o cabeçalho `Host`, então só funciona com painéis que aceitam acesso pelo IP. Modo em `localStorage` `ep.dnsMode` (auto/google/cloudflare/off); a linha em Ajustes fica para quando houver espaço no design aprovado (a central já tem 10 linhas).
- Telemetria: o desvio aparece como `source_switch` com detalhe `dns:<provedor>`.
- Teste novo: `tests/dns-seguro.test.cjs`. `?v=` novo em `http.js`, `dns.js`, `playerView.js`, `settingsView.js` e `i18n-en.js`.
- LG MSX 1.2.12.

# 1.2.11 — 2026-11-27

- Ajustes › Sobre (Novidades): entrada da tela Bem-vindo de volta (faltava desde a versão que a trouxe) e textos em inglês das novidades do acesso por código e do Bem-vindo.
- Ajustes › Sobre: o cartão de Novidades mostra só as 6 mais recentes (as demais passavam por cima de Privacidade) e o texto do Bem-vindo de volta ficou mais curto, sem cortar.

# 1.2.10 — 2026-11-27

- **Acesso por código do servidor lembrado na TV** (antes ficava só em memória): ao reabrir, o "Bem-vindo de volta" aparecia (havia `playlist_metadata`), mas sem usuário e senha o app não tinha com que entrar e voltava para o login. Agora código, servidor, usuário e senha ficam salvos (`code_login` no Registry) **só depois que a lista abre**; na abertura, `resumeCodeLogin()` confere o código no Portal (`server-code-resolve`, que também autoriza a sessão; a revenda continua podendo cancelar), usa o servidor atual e entra sozinho com o Bem-vindo na tela. Licença pendente do Portal não encerra o Bem-vindo nesse caso. Sem internet, usa o último servidor salvo. Código cancelado/recusado: apaga o acesso salvo e volta para o login com o motivo. "Excluir login" em Ajustes apaga. Mesmo código na Samsung MSX 1.2.10.
- Teste: `tests/code-login-remember.test.cjs`.

# 1.2.9 — 2026-11-27

- **Favoritar com coração, igual ao Android** (design aprovado "ELVANOQ Play — Proposta visual TV", tela Detalhes): nos Detalhes, o botão "+ Minha Lista" vira um botão quadrado só com o coração, ao lado de Assistir/Continuar; coração cheio em vermelho (`#ff5c72`) quando favoritado, com `aria-label` Favoritar/Favorito. No player ao vivo, "☆ Favoritar"/"★ Favorito" vira coração + Favoritar/Favorito (cheio quando favorito) e a dica passa a "OK › ♥ Favoritar". Mesmo código na Samsung MSX 1.2.9.

# 1.2.8 — 2026-11-27

Baseado na telemetria de reprodução de 25 a 27/11 (Portal › Diagnóstico de reprodução). Mesmo código na Samsung MSX 1.2.8.

- **Destravar sem reconectar** (`playerView.js`): a TV às vezes parava com 15–35 s de vídeo já baixado (`buffer_ms` alto, `readyState` 2–3) e só voltava quando o watchdog reconectava aos 32 s — 40 s de tela parada. Agora, parado há 8 s com 3 s ou mais no buffer e sem pausa do usuário, o player dá um micro-salto de 0,1 s e `play()`, uma vez por travamento, sem abrir nova conexão. Se voltar a andar, vai `recovered` com `detail: 'nudge'`; se não, a reconexão acontece no mesmo tempo de antes (20 s ao vivo, 30 s filme, contados do último avanço). O `seeking`/`seeked` do micro-salto não liga a carência de busca do usuário.
- **Espera antes de reconectar:** depois de travar, o vídeo é solto na hora e reaberto após 2, 4 e 8 s (ao vivo) ou 3, 6 e 10 s (filme/episódio). Na telemetria, as reconexões imediatas ficavam sem resposta (`readyState` 0, buffer 0) — servidores que aceitam uma conexão por vez ainda não tinham liberado a anterior. Durante a espera o watchdog não conta novo travamento.
- **Tela de erro de filme/episódio com "Continuar":** o botão volta do último ponto que tocou (já era assim, agora o rótulo diz).
- **Sistema da TV na telemetria:** dentro do MSX o `webapis` não existe e `device_model` chegava vazio; agora vai a versão do sistema pelo navegador (ex.: `Tizen 6.0`, `webOS Chrome 87`), sem modelo nem identificador do aparelho.
- Testes: `tests/player-watchdog.test.cjs` (micro-salto, uma vez por travamento, busca presa, sem buffer conhecido, pausa, espera crescente) e `tests/telemetry.test.cjs` (`recovered: nudge`, sistema da TV).

# 1.2.6 — 2026-11-25

- **Bem-vindo de volta** (mesmo do LG webOS 1.2.3; design aprovado no canvas, `public/src/views/welcomeView.js`): TV já licenciada e com lista salva abre direto nesta tela, centralizada no fundo do login, enquanto confere a licença, conecta no servidor da lista e carrega o catálogo. Carregamento em volta do símbolo do ELVANOQ Play (`images/elvanoq-mark.png`): anel de progresso que avança com as etapas reais, cometa, órbita e satélite; saudação pela hora, nome da lista, etapa atual, totais no fim e dicas. Esmaece para a Início; qualquer falha some com a tela e a ativação/janela "A lista não abriu" aparecem como antes (trava de 60 s). Substitui o aviso antigo de 1,2 s. Novo teste `tests/welcome-back.test.cjs`; `?v=welcome-1` no CSS e nos scripts alterados.

# 1.2.5 — 2026-11-25

- **Diagnóstico anônimo de reprodução** (`public/src/core/telemetry.js`, plataforma `lg-msx`; mesmo do LG webOS 1.2.2): o player registra travamentos (`stall`), falhas de abertura (`open_fail`, por erro ou tempo esgotado), troca de formato HLS↔TS (`format_switch`), troca de fonte (`source_switch`), carregamentos de 2 s ou mais no meio do vídeo (`buffering`), recuperação (`recovered`) e tela de erro (`fatal`). Vai em lote (no máximo 1 envio por minuto, até 25 eventos, 30 por conteúdo) para a função `tv-telemetry` do Supabase e aparece no Portal. Só o host do servidor (sem usuário, senha nem caminho), o canal, o formato e o código da TV em hash; o servidor apaga tudo depois de 7 dias. Falha em silêncio. Novo teste `tests/telemetry.test.cjs`.

# 1.2.4 — 2026-11-25

- **Favoritar canais sem a tecla AZUL:** os controles do MSX e do Whale nem sempre enviam a tecla colorida, e favoritar só funcionava por ela. Agora também dá para favoritar:
  - **na TV ao Vivo:** → abre a prévia do canal e → de novo abre as opções do canal (Adicionar/Remover dos favoritos e, nos canais com arquivo, Rever programas);
  - **no player ao vivo:** o 3º botão dos controles (o +10s, que não funciona no ao vivo) vira "☆ Favoritar" / "★ Favorito".
  - A tecla AZUL continua funcionando. As dicas da tela passam a mostrar o caminho novo, e "Rever programas" só aparece nas opções de canais com arquivo.
- **Validação de volta:** o `?v=home-auth-2` dos scripts no `index.html` fazia `scripts/validate.mjs` acusar arquivos ausentes, e a validação e o deploy automático do `main` falhavam. A validação agora ignora o `?v=…`.

# 1.2.3 — 2026-11-20

- **Ativação com "Verificar ativação" e "Como ativar"** (igual à LG webOS): abaixo de "Entrar com código do servidor", dois atalhos menores. ↓ desce do botão principal para os atalhos, ←/→ trocam entre eles, ↑ volta ao botão e, de lá, ao idioma. "Verificar ativação" consulta o Portal na hora (só aparece depois de gerar o código); "Como ativar" abre os passos com o código e a chave desta TV. Ponteiro também funciona. Código e chave continuam juntos no cartão (a linha "Use o código e a chave no Portal" saiu para dar lugar aos atalhos).

# 1.2.2 — 2026-11-19

- **Por que a lista não abre** (Android 2.17.77; `src/core/connectionDiagnosis.js`): sem resposta do servidor da lista, a TV consulta o nome dele no DNS público do Google (HTTPS, sem passar pelo nosso servidor e sem usuário nem senha) e diz o motivo: endereço que não existe, TV sem internet, servidor que não responde (demorou) ou provável bloqueio da operadora (falhou na hora), com a dica de trocar o DNS da TV ou do roteador. Vale ao abrir a lista (Xtream e M3U) e no Testar conexão do Diagnóstico. Novo teste `tests/connection-diagnosis.test.cjs`.
- **Interruptor Juntar qualidades** (Android 2.17.76): Ajustes › Conteúdo › Juntar qualidades, ligado por padrão. Desligado, cada canal da lista volta a ter a sua linha e o player fica sem o botão Fonte (`EP.ChannelGroups.enabled`). Linhas de Ajustes a cada 72 px para caber a nova.
- **Qualidades do mesmo canal numa linha** (Android 2.17.75): na TV ao Vivo, canais da mesma categoria cujo nome, sem as marcas de qualidade (4K, FHD, HD, SD, H265, ALT, Backup, Opção N, ᴴᴰ…), é igual viram uma linha com o nome limpo e "N fontes" (`src/core/channelGroups.js`). Coração vale para o grupo. No player, o botão "Fonte" (só ao vivo com mais de uma fonte) mostra "FHD 1/3" e troca de fonte; se a fonte não abre nos dois formatos, a próxima é tentada sozinha. ▲/▼ trocam de canal, não de qualidade.
- **Erros da lista com motivo:** lista vencida (com a data), bloqueada, usuário recusado, HTTP 401/403, servidor fora do ar (5xx) e resposta que não é uma lista, cada um com o que fazer.
- **Hora do servidor no guia** (`src/core/serverClock.js`): com o relógio da TV errado, o guia e o Rever usam a hora do servidor (cabeçalho `Date` quando o navegador o expõe, ou `timestamp_now` da conta; só a partir de 2 min).
- Novo teste `tests/sources-clock.test.cjs`.
- **Ao vivo engasgando e mostrando "Carregando" o tempo todo** — duas causas publicadas nas últimas 36 h, corrigidas:
  1. **Viewport (17/11):** o `index.html` passou a usar `width=device-width`. Em muitas TVs o WebView do MSX informa 960 ou 1280 px de largura, e o palco inteiro — inclusive o `<video>` — passou a ser reduzido com `transform: scale(...)`. Com transform, o vídeo sai do plano de vídeo da TV e vai para a composição por GPU, e o ao vivo engasga. Volta o viewport fixo 1920×1080, que funcionava antes; o `Stage.fit` continua encaixando o palco só onde o WebView ignora o viewport e mostra uma área menor (o caso do corte da ativação), e com escala 1 não aplica transform nenhum.
  2. **Novidades (18/11):** a lista completa de filmes (dezenas de MB, do mesmo servidor dos canais) era baixada logo ao abrir o app, junto com o primeiro canal. Agora a lista de Novidades guardada vale 12 h e o download só começa depois de 20 s com a TV parada fora do player e da TV ao Vivo; com o vídeo aberto, espera.
- Novo teste `tests/recent-defer.test.cjs`.

# 1.2.1 — 2026-11-18

Igual à LG e à Samsung/MSX 1.2.1 (mesmo código).

- **Novidades para você igual ao Android** (`recentTitles` do Android): nas listas Xtream, a fileira passa a mostrar os filmes adicionados mais recentemente no **catálogo inteiro** (data `added` do servidor), e não mais só os primeiros 150 da categoria de lançamentos. A Início abre como antes (com a última lista de Novidades guardada desta lista, ou a semente de lançamentos na primeira vez) e, em segundo plano, lê a lista completa de filmes (o mesmo download da Busca), separa os 60 mais novos sem converter o resto e troca só a fileira, sem mexer no destaque nem no foco. Versões do mesmo título agrupadas; mostra 30. Séries só completam quando a lista tem menos de 60 filmes, na ordem do servidor (como no Android). Categorias adultas ficam de fora. Lista M3U sem mudança.
- Novo teste `tests/recent-titles.test.cjs`.
- Worker e start parameter na versão 1.2.1.

# 1.2.0 — 2026-11-14

Redesign de TV aprovado, igual à LG 1.2.0 e à Samsung MSX 1.2.0 (mesmo código) e paridade com o Android 2.17.61–2.17.63 e a Roku 1.1.8.

- **Idioma do aplicativo: Português, English ou Automático** (canvas "Idioma do aplicativo", telas 9 e 10; mesmo do Android 2.17.72). Na ativação, botão com globo e "Português (Brasil)" ao lado do relógio (↑ leva até ele, ↓ volta); OK abre a janela de escolha com ✓ no idioma em uso e foco em pílula clara. Também em Ajustes › Sistema › Idioma (linhas a cada 80 px para caber a nova). Automático segue o idioma da TV; a escolha fica salva e o app reabre no idioma novo. `src/core/i18n.js` traduz todo texto que aparece na tela pelo dicionário `src/core/i18n-en.js` (texto exato ou modelo com partes variáveis); em português nada muda. Datas do relógio e do Rever no formato do idioma.
- **Novidades para você também na lista M3U** (inclusive a lista do Portal que volta para o M3U quando o servidor não libera a API Xtream): a fileira passa a usar os filmes e séries do grupo com nome de lançamentos (`newsItems()` no `catalogService.js`, mesma regra da semente Xtream, sem adultos). Antes, nesse caso, a fileira usava a lista toda e mostrava títulos antigos. Sem grupo de lançamentos, continua a lista toda pela data de inclusão.
- **Ativação no layout do canvas** ("Proposta visual Login e Ativação", tela 3): coluna à esquerda com título 72, passos com número ciano a cada 66 px, cartão escuro com a legenda e o código numa linha só, botão claro "Entrar com código do servidor" (760×76) e atalhos menores; QR code num cartão `#0E1524` à direita (quadro branco de 300 px) e rodapé com status e versão.
- **Imagens com reserva do TMDB** (Android 2.17.68 e Roku 1.1.8): o destaque da Início e a capa e o fundo dos Detalhes testam a imagem antes de mostrar; se o servidor de imagens do TMDB (`image.tmdb.org`) não responder, tentam o mesmo arquivo em `media.themoviedb.org` e depois a próxima imagem (sem imagem larga, a capa à direita no destaque e desfocada no fundo dos Detalhes, como antes). Só troca quando a anterior falha.
- **Ativação e Bem-vindo de volta** (canvas "Proposta visual Login e Ativação", mesmo fundo de hoje): passos com número ciano sobre `#1a2438`; código e chave numa linha só e menor (30 px), em cartão escuro sem borda ciano (também no aviso de teste encerrado, 34 px); botão em superfície escura, com o foco em pílula clara e texto escuro. Na primeira abertura com lista salva, "Bem-vindo de volta" com o nome da lista e uma barra de 1,2 s por cima da Início, que já carrega por baixo — entra sozinho, sem apertar nada.
- **Ícones iguais em todas as versões:** Início, TV ao Vivo (TV com antena), Filmes, Séries, Minha Lista, Ajustes, busca, coração e legendas com os mesmos desenhos do canvas aprovado e do Android 2.17.66 (traço 2, viewBox 24).
- **Menu com ícones na Início:** os seis blocos dão lugar a um menu no topo, ao lado da marca — Início, TV ao Vivo, Filmes, Séries e Minha Lista em pílulas com ícone, Ajustes só com ícone e o relógio à direita. Sem atalho de Busca (continua dentro de Filmes e Séries). Aba ativa com fundo elevado e ícone ciano; foco em pílula clara. Ordem vertical: menu › destaque › Novidades › Continuar.
- **Destaque acompanha o pôster em foco** (300 ms parado sobre um pôster de Novidades); a rotação para até a lista ser recarregada.
- **Foco:** anel branco nos pôsteres; categorias, temporadas e filtros com foco em pílula clara e selecionado com fundo elevado e marcador ciano.
- **Filmes e Séries:** faixa do título em foco acima da grade; painel de categorias sem borda.
- **Player:** relógio e "termina às HH:MM" no topo; ao abrir filme ou episódio, a capa da tela anterior aparece na hora, com título e uma linha fina animada, até o primeiro quadro.

# 1.1.9 — 2026-11-14

- **Novidades para você com os lançamentos de verdade:** nas listas Xtream, a semente do Início passa a ser a categoria do servidor com nome de lançamentos (ex.: "Lançamentos", "Novidades", "Recentes", "Adicionados"; categorias adultas ficam de fora). Sem uma, usa a primeira categoria não adulta. A fileira usa só essa semente e não mistura os títulos salvos (Minha Lista e Continuar assistindo). Mesmo ajuste da Samsung MSX 1.1.9, da LG 1.1.9 e da Roku 1.1.7.

# 1.1.8 — 2026-11-13 (abertura mais rápida)

- **Da prévia para a tela cheia sem nova conexão:** com a prévia tocando o canal, OK (ou o 2º clique do ponteiro) passa o mesmo `<video>` para o player, que só ocupa a tela inteira — a imagem continua sem recarregar e a lista não gasta uma 2ª conexão. O `<video>` parado do player vira a nova prévia (`PlayerView.swapVideo`, `LiveTVView.releasePreview` / `setPreviewElement`; eventos valem só para o vídeo em uso). A espera de 1,2 s fica só para quando a prévia está em outro canal.
- **1ª tentativa mais curta sem formato lembrado:** enquanto a TV ainda não sabe se a lista abre em TS ou HLS, o ao vivo troca de formato depois de 6 s sem imagem (antes 12 s). Com o formato lembrado, continua 12 s.
- **Pré-conexão com o servidor dos vídeos:** ao carregar a lista, a TV já resolve o endereço e abre a conexão (`dns-prefetch` + `preconnect`); TVs que não suportam ignoram.
- **Diagnóstico › Desempenho › Abertura de vídeos:** do clique até a primeira imagem, por canais, filmes e episódios (último, média, pior e quantos não abriram), mais quantas vezes abriu direto da prévia.
- Testes `tests/open-speed.test.cjs` e `tests/open-timeout.test.cjs` (6 s / 12 s).

# 1.1.7 — 2026-11-13 (paridade com o LG webOS 1.1.7 e o Roku 1.1.6)

- **Barra de tempo com foco** (filmes, episódios e rever): com a tela limpa, ◀/▶ já voltam e avançam; com os controles na tela, ▲ leva o foco para a barra e ▼ volta para os botões. Passo de 10 s com aceleração ao apertar seguido (até 0,7 s entre toques): ×3 a partir do 4º toque e ×6 a partir do 7º; trocar de direção recomeça em 10 s. Os toques se acumulam num destino mostrado na barra e o salto é aplicado uma vez, 0,6 s depois do último toque (ou na hora com OK, ▼ ou ao esconder os controles). ⏪/⏩ usam a mesma aceleração. Com o ponteiro do Magic Remote, clicar na barra salta para aquele ponto. Ao vivo não muda.
- **Capas pelo uso e pelo aparelho:** `EP.sizedImage` aceita o papel da imagem (`poster`, `detail`, `heroPoster`, `backdrop`, `still`). Padrão w342, w500, w780, w1280 e w300; em TVs simples (tela abaixo de Full HD ou até 1 GB informado pelo navegador) w185, w342, w500, w780 e w185.
- Novo teste `tests/v117-features.test.cjs`.

# 1.1.6 — 2026-11-11

- **Canais que ficavam em "Carregando"**: se o canal não começa em 12 s (filmes e episódios: 30 s), a TV desiste daquela conexão e segue a reconexão normal — na 1ª tentativa troca TS ↔ HLS — e, se nada abrir, mostra o erro com "Tentar" em vez de carregar para sempre.
- Ao abrir em tela cheia um canal que estava na prévia, a TV solta a prévia antes (1,2 s): em listas com 1 conexão o servidor ainda contava a prévia e segurava o tela cheia.
- **Lista atualizada com o app aberto** (Android 2.17.39): a TV deixa o app em segundo plano por dias. Ao voltar para o app (5 s depois), a cada 15 min e ao fechar o player, um catálogo carregado há mais de 6 h é recarregado em segundo plano, sem tela de espera e sem mexer no foco da seção aberta; as seções pegam a lista nova na próxima vez que forem abertas e as categorias já vistas são baixadas de novo. Nunca durante um vídeo. Se falhar, fica a lista atual e a próxima tentativa só depois de mais 6 h.
- **Diagnóstico > Desempenho** (Android 2.17.36, `src/core/perfMonitor.js`): tempo de abertura, tempo aberto, memória do app (`performance.memory`, quando a TV informa), pausas da tela acima de 0,4 s com a seção em que ocorreram, duração da carga do catálogo e da última categoria, e encerramentos inesperados da sessão anterior (app fechado com a tela aberta, sem sair pelo Voltar), com seção, versão e memória do último registro. OK limpa o histórico. Nada de usuário, senha ou endereço é guardado.
- No Diagnóstico, ◀/▶ escolhem entre "Testar conexão" e "Desempenho".
- Não se aplicam aqui: o download de filmes e séries por categoria (o catálogo já é sob demanda por categoria, como no Roku), a correção de foco de Filmes/Séries do Android (o foco aqui é controlado pelo app, sem esse efeito) e as otimizações nativas do APK.

# 1.1.5 — 2026-11-09

- Tela inicial com duas fileiras: Novidades para você e Continuar assistindo.

# Changelog — ELVANOQ Play LG (Media Station X)

## 1.1.4 — 08/11/2026 (auditoria técnica)

- **Categoria acima do limite:** quando o servidor tem mais de 5.000 títulos numa categoria, a grade mostra "5.000 de N títulos (use a busca para os demais)" em vez de cortar sem aviso.
- **Busca mais leve:** o texto bruto do catálogo usado na busca (filmes, séries e canais, dezenas de MB) sai da memória depois de 5 minutos sem buscar.
- **Grade de pôsteres (Busca e Minha Lista):** rolar uma linha mantém os pôsteres que continuam na tela e só cria os novos, sem apagar e redesenhar a grade inteira; tira o engasgo em TVs de 2016–2019.
- **Player:** se o vídeo não abrir depois das tentativas normais, tenta uma vez com usuário e senha sem codificação na URL (painéis que não aceitam `%40`, `%2B` etc., como o Android).
- **Relay:** o limite de 80 MB passa a valer também para respostas sem `Content-Length` (em partes); a transferência é cortada no limite.

## 1.1.3 — primeira versão LG/MSX
- Criada a partir da versão Samsung/MSX 1.1.3 (`elvanoq-play-msx`), com os mesmos recursos.
- Entrada `lg.elvanoqplay.app` (HTTPS) e app em `http://lg.elvanoqplay.com`.
- Código de ativação `LG-XXXXXXXXXXXX` com identidade local e `platform: lg-msx`.
- Saída pelo `webOS.platformBack()` quando disponível; senão volta ao MSX.
- Diagnóstico identifica a plataforma como LG webOS • Media Station X.
