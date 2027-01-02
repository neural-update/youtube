// Diagnóstico temporário (02/01/2027): 1 pedido ao Buffer para ler a data de volta da cota + leituras no Zernio. Não publica nada.
import { zernio } from '../tiktok-comentarios/zernio.mjs';
console.log('agora', new Date().toISOString());
const r = await fetch('https://api.buffer.com', { method: 'POST',
  headers: { Authorization: `Bearer ${process.env.BUFFER_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: 'query { account { organizations { id } } }' }) });
console.log('Buffer HTTP', r.status);
for (const h of ['retry-after', 'ratelimit', 'ratelimit-policy']) console.log(' ', h, '=', r.headers.get(h));
const s = Number(r.headers.get('retry-after'));
if (s) console.log('  volta em', new Date(Date.now() + s * 1000).toISOString());
const corpo = await r.text(); console.log('  corpo:', r.ok ? 'ok' : corpo.slice(0, 1500));
const tenta = async (nome, f) => { try { await f(); } catch (e) { console.log(nome, 'falhou:', e.message); } };
await tenta('contas', async () => { const j = await zernio('/accounts');
  for (const c of j.accounts || []) console.log('conta', c.platform, c.username || c.displayName, 'ativa:', c.isActive, 'campos:', Object.keys(c).join(',')); });
await tenta('vídeos', async () => { const j = await zernio('/inbox/comments', { query: { platform: 'tiktok', limit: 100, view: 'summary', since: new Date(Date.now() - 3 * 864e5).toISOString() } });
  const l = j.data || j.posts || j.comments || []; console.log('vídeos 3 dias:', l.length);
  for (const v of l) { const id = String(v.platformPostId || v.postId || v.id || ''); const t = /^\d{15,}$/.test(id) ? new Date(Number(BigInt(id) >> 32n) * 1000).toISOString() : '?';
    console.log(' ', t, v.createdTime || v.createdAt || '', String(v.content || v.caption || v.title || '').split('\n')[0].slice(0, 70)); } });
// Ensaio do plano B: dryRun não cria nem publica (documentado). Por segurança extra vai como rascunho e com data em 2028.
await tenta('ensaio', async () => {
  const c = ((await zernio('/accounts')).accounts || []).find((x) => x.platform === 'tiktok');
  const fs = await import('node:fs');
  const it = JSON.parse(fs.readFileSync('tiktok-plano.json', 'utf8')).itens[0];
  const j = await zernio('/posts', { metodo: 'POST', corpo: { dryRun: true, isDraft: true, scheduledFor: '2028-01-01T12:00:00Z',
    content: it.texto, mediaItems: [{ type: 'video', url: it.url }], platforms: [{ platform: 'tiktok', accountId: c._id || c.id }],
    tiktokSettings: { privacyLevel: 'PUBLIC_TO_EVERYONE', allowComment: true, allowDuet: true, allowStitch: true, contentPreviewConfirmed: true, expressConsentGiven: true, videoMadeWithAi: true, videoCoverTimestampMs: 1500 } } });
  console.log('ensaio:', JSON.stringify({ dryRun: j.dryRun, canPublish: j.canPublish, criou: !!j.post, motivos: (j.tiktok || []).map((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !/id$/i.test(k)))) }).slice(0, 900));
});
