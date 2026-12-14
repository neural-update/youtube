// zernio.mjs — cliente mínimo da API do Zernio (comentários do TikTok @neuralupdate1). 14/12/2026.
// Por que Zernio: o TikTok não dá API de comentário pra app pequeno e o Buffer não tem; o Zernio usa o app
// "TikTok for Business" deles e é grátis até 2 contas. Chave: segredo ZERNIO_API_KEY (nunca no código).
import crypto from 'node:crypto';

export const BASE = process.env.ZERNIO_BASE || 'https://zernio.com/api/v1';

export async function zernio(caminho, { metodo = 'GET', query = {}, corpo, idem } = {}) {
  const chave = process.env.ZERNIO_API_KEY;
  if (!chave) throw new Error('falta o segredo ZERNIO_API_KEY');
  const u = new URL(BASE + caminho);
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  const headers = { Authorization: `Bearer ${chave}`, Accept: 'application/json' };
  if (corpo) headers['Content-Type'] = 'application/json';
  if (idem) headers['Idempotency-Key'] = idem;
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    const r = await fetch(u, { method: metodo, headers, body: corpo ? JSON.stringify(corpo) : undefined });
    const txt = await r.text();
    let j; try { j = JSON.parse(txt); } catch { j = { bruto: txt.slice(0, 200) }; }
    if (r.status === 429 && tentativa < 3) { await new Promise(s => setTimeout(s, 1000 * (Number(r.headers.get('retry-after')) || 10))); continue; }
    if (!r.ok) {
      const e = new Error(`${metodo} ${caminho} -> ${r.status} ${(j.error?.code || j.code || '')} ${(j.error?.message || j.error || j.message || '').toString().slice(0, 160)}`);
      e.status = r.status; throw e;
    }
    return j;
  }
}

// chave de idempotência estável por comentário: repetir a rodada nunca responde 2x (o Zernio guarda 24h)
export const idemDe = (idComentario, texto) => 'nu-tt-' + crypto.createHash('sha256').update(idComentario + '|' + texto).digest('hex').slice(0, 40);
