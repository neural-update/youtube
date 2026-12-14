// responde.mjs — publica no TikTok SÓ as respostas que o Marcelo aprovou, uma a uma. 14/12/2026.
//
// Entrada: tiktok-comentarios/respostas-pendentes.json (repositório PÚBLICO: só ids e o NOSSO texto,
// nunca @ nem o comentário do público):
//   [{ "id_comentario": "...", "video": "<id do vídeo>", "conta": "<accountId do Zernio>",
//      "resposta": "Oi! ...", "aprovado_em": "2026-12-14T18:30:00Z" }]
// O robô marca publicado_em / id_resposta (ou erro) no próprio arquivo. Máx. POR_RODADA por vez,
// com intervalo, pra não parecer robô. Item sem aprovado_em NÃO sai.
//
//   node tiktok-comentarios/responde.mjs [--seco]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zernio, idemDe } from './zernio.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ARQ = path.join(AQUI, 'respostas-pendentes.json');
const POR_RODADA = Number(process.env.POR_RODADA || 2);
const INTERVALO_MS = Number(process.env.INTERVALO_MS || 90_000);
const SECO = process.argv.includes('--seco');

const lista = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const prontos = lista.filter(x => x.aprovado_em && !x.publicado_em && !x.erro && x.id_comentario && x.video && x.resposta);
console.log(`pendentes aprovados: ${prontos.length} (esta rodada: ${Math.min(prontos.length, POR_RODADA)})`);

let feitos = 0;
for (const it of prontos.slice(0, POR_RODADA)) {
  if (feitos) await new Promise(s => setTimeout(s, INTERVALO_MS));
  if (SECO) { console.log(`[seco] responderia ${it.id_comentario}`); continue; }
  try {
    let conta = it.conta;
    if (!conta) {
      const j = await zernio('/inbox/comments', { query: { platform: 'tiktok', limit: 1, view: 'summary' } });
      conta = j.data?.[0]?.accountId;
      if (!conta) throw new Error('não achei a conta do TikTok no Zernio');
    }
    const r = await zernio(`/inbox/comments/${encodeURIComponent(it.video)}`, {
      metodo: 'POST', corpo: { accountId: conta, message: it.resposta, commentId: it.id_comentario }, idem: idemDe(it.id_comentario, it.resposta),
    });
    if (!r.success) throw new Error('Zernio não confirmou: ' + JSON.stringify(r).slice(0, 120));
    it.publicado_em = new Date().toISOString();
    it.id_resposta = r.data?.commentId || null;
    feitos++;
    console.log(`ok ${it.id_comentario} -> ${it.id_resposta}`);
  } catch (e) {
    // 4xx = problema do item (não tenta de novo sozinho); 5xx/rede = tenta na próxima rodada
    if (e.status && e.status < 500 && e.status !== 429) it.erro = String(e.message).slice(0, 200);
    console.log(`falhou ${it.id_comentario}: ${e.message}`);
  }
}
if (!SECO) fs.writeFileSync(ARQ, JSON.stringify(lista, null, 2) + '\n', 'utf8');
console.log(`respondidos nesta rodada: ${feitos}; faltam: ${lista.filter(x => x.aprovado_em && !x.publicado_em && !x.erro).length}`);
