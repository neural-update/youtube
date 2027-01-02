// Diagnóstico temporário (02/01/2027): 1 pedido ao Buffer para ler a data de volta da cota + leituras no Zernio. Não publica nada.
import { zernio } from '../tiktok-comentarios/zernio.mjs';
console.log('agora', new Date().toISOString());
const tenta = async (nome, f) => { try { await f(); } catch (e) { console.log(nome, 'falhou:', e.message); } };
await tenta('contas', async () => { const j = await zernio('/accounts');
  for (const c of j.accounts || []) console.log('conta', c.platform, c.username || c.displayName, 'ativa:', c.isActive, 'campos:', Object.keys(c).join(',')); });
await tenta('vídeos', async () => { const j = await zernio('/inbox/comments', { query: { platform: 'tiktok', limit: 100, view: 'summary', since: new Date(Date.now() - 3 * 864e5).toISOString() } });
  const l = j.data || j.posts || j.comments || []; console.log('vídeos 3 dias:', l.length);
  for (const v of l) { const id = String(v.platformPostId || v.postId || v.id || ''); const t = /^\d{15,}$/.test(id) ? new Date(Number(BigInt(id) >> 32n) * 1000).toISOString() : '?';
    console.log(' ', t, v.createdTime || v.createdAt || '', String(v.content || v.caption || v.title || '').split('\n')[0].slice(0, 70)); } });
