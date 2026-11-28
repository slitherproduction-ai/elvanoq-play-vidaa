# ELVANOQ Play — VIDAA (Hisense / Toshiba)

Versão **1.2.12** para TVs com **VIDAA** (Hisense, Toshiba e outras marcas; o sistema também aparece como *V* / *Home OS*). Mesmo código das versões LG MSX e Samsung MSX 1.2.12: ativação por QR, login por código do servidor (lembrado na TV), Bem-vindo de volta, DNS seguro, teste grátis de 7 dias, controle parental, retomada automática, catch-up, busca na TV ao Vivo, inglês e Ajustes premium.

Abre de duas formas, com o mesmo app:

1. **Pelo Media Station X** (igual LG MSX e Samsung MSX):
   1. Na TV VIDAA, instale o **Media Station X** pela loja VIDAA (App Store).
   2. Abra o MSX e vá em **Settings → Start Parameter → Setup**.
   3. Ative o **cadeado de segurança** e digite `vidaa.elvanoqplay.app`.
   4. Daí em diante o MSX abre com o bloco **ELVANOQ Play**; OK abre o app em tela cheia.
   5. A TV mostra o código `VD-XXXXXXXXXXXX` e a chave; o vínculo é feito no Portal.
2. **Direto pelo endereço** (loja VIDAA, quando publicada, ou navegador da TV): `https://vidaa.elvanoqplay.app` ou `http://vidaa.elvanoqplay.com`.

Com `AUTO_OPEN = "true"` no `wrangler.toml`, o MSX abre o app direto, sem o bloco (o Voltar na tela inicial devolve ao MSX, que reabre o app).

## Estrutura

```
public/                 o app (ES5 + Promise)
  src/core/platform.js  diferenças VIDAA: configuração, ID do aparelho, saída, deep link
  src/core/keys.js      controle VIDAA (HbbTV/W3C) + códigos LG/Tizen
  src/core/http.js      GET direto (DNS seguro) e, se o navegador bloquear (CORS), via /api/fetch
worker/                 Cloudflare Worker: app + /msx/start.json + /msx/launch.json + relays
portal/                 ajustes do Portal para a plataforma vidaa (VD-), aplicados em 11/11/2026
store/                  banner e ícone para a loja VIDAA
tests/                  regras (Node), cliente VIDAA e Worker
scripts/validate.mjs    sintaxe ES5, arquivos e testes
```

## Diferenças em relação à LG MSX / Samsung MSX

| LG MSX / Samsung MSX | VIDAA |
|---|---|
| Código `LG-…` / `SM-…`, `platform: lg-msx` / `samsung-msx` | Código `VD-…`, `platform: "vidaa"` (Portal e telemetria) |
| Identidade aleatória | SHA-256 do ID do aparelho (`Hisense_GetDeviceID`) quando a página consegue ler; senão aleatória (ex.: dentro do MSX) |
| Voltar = 461 (LG) / 10009 (Tizen) | Voltar = 8; cores 403–406; mídia 19/412/413/415/417 (os outros códigos continuam aceitos) |
| Saída: `webOS.platformBack()` / `tizen.application.exit()` | `Hisense_closeApp()`; dentro do MSX volta ao MSX |
| `lg.` / `samsung.elvanoqplay.app` e `.com` | `vidaa.elvanoqplay.app` e `vidaa.elvanoqplay.com` |

O vídeo **não** passa pelo relay: a TV toca direto do servidor da lista.

## Domínios
- `vidaa.elvanoqplay.app` (HTTPS): o endereço digitado no MSX (entrega o `/msx/start.json`) e o endereço da loja VIDAA (serve também o app).
- `vidaa.elvanoqplay.com` (HTTP puro): onde o MSX abre o app, sem bloqueio de vídeo `http://` por conteúdo misto. A zona `elvanoqplay.com` já está sem Always Use HTTPS, Automatic HTTPS Rewrites e HSTS (configurada para a Samsung).

## Publicação
- **Worker:** cada push na `main` publica sozinho (Actions → **Deploy VIDAA Worker**; também dá para rodar manualmente). Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `PORTAL_KEY`.
- Confira `https://vidaa.elvanoqplay.app/msx/start.json` (deve apontar para `http://vidaa.elvanoqplay.com/msx/launch.json`) e `http://vidaa.elvanoqplay.com/health`.
- **Portal:** a plataforma `vidaa` existe no banco e no `portal-control` desde 11/11/2026 (`portal/`). Ficou suspensa por um tempo; reativada em 28/11/2026 (`portal-control` v63, sem o bloqueio de `VD-`/`vidaa`) e `tv-telemetry` v6 aceita `platform: "vidaa"`.
- **Loja VIDAA:** por parceria (https://www.vidaa.com/partners/); materiais em `store/`.

## Testes
```sh
node scripts/validate.mjs
```

## Homologação na TV
Em TV VIDAA física (U4 ou mais nova), pelos dois caminhos (MSX e endereço direto): ativação pelo QR, login por código, Bem-vindo de volta ao reabrir, catálogo, TV ao vivo (`.ts` e `.m3u8`), filmes/séries (`mp4`/`mkv`), teclas coloridas e de mídia, Voltar e saída. Confira se o código `VD-` se mantém ao reabrir.
