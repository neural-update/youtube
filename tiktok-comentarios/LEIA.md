# Comentários do TikTok (@neuralupdate1) via Zernio — 14/12/2026

Por quê: o TikTok não dá API de comentário pra app pequeno, o Buffer não tem, e navegador é proibido.
O Zernio (zernio.com, grátis até 2 contas) lê e responde pelo app "TikTok for Business" dele.

Fluxo (igual ao Insta): **levantar → Marcelo dá ok item a item → robô publica**.

1. Levantar: Actions → `tiktok-comentarios-levanta` → Run workflow (ou mudar `levanta.gatilho`).
   Sai `levantamento.enc.json` CIFRADO; abrir no PC com `Instagram/_privado/chave/priv.pem`.
2. Mostrar ao Marcelo comentário + resposta sugerida. Só entra o que ele aprovou.
3. Acrescentar em `respostas-pendentes.json` (só ids e o nosso texto; nunca @ nem o texto do público):
   `{ "id_comentario", "video", "conta", "resposta", "aprovado_em" }` e dar push.
   `tiktok-comentarios-responde` publica 2 por rodada, com 90 s entre elas, de hora em hora 08h–22h BRT.

Segredo: `ZERNIO_API_KEY` (Settings → Secrets → Actions deste repositório). A chave começa com `sk_`.
Idempotência: cada resposta leva uma chave fixa (id + texto), então rodar de novo não responde 2x.
