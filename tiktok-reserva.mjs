// tiktok-reserva.mjs — PLANO B do TikTok (02/01/2027): agenda no Zernio o que o Buffer não aceita enquanto a cota dele
// não volta. Grátis (a conta já está ligada lá por causa dos comentários). Só roda à mão, e o padrão é ensaio.
//   node tiktok-reserva.mjs --ate=2027-01-09T21:30:00Z            # ensaio: mostra e valida, não agenda nada
//   node tiktok-reserva.mjs --ate=... [--so=slug] --valendo       # agenda
// Contra post em dobro: só vídeo que NÃO entrou no Buffer, chave de idempotência fixa por vídeo, e cada um fica anotado
// em tiktok-reserva.json, que o tiktok-fila-nuvem.js lê para não pôr o mesmo no Buffer.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { zernio } from './tiktok-comentarios/zernio.mjs';

const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3);
const VALENDO = process.argv.includes('--valendo');
const ate = Date.parse(arg('ate')); const so = arg('so');
if (!ate) { console.error('falta --ate=DATA'); process.exit(1); }
const le = (f, v) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : v);
const SAIDA = 'tiktok-reserva.json';
const titulo = (t) => String(t || '').split('\n')[0].trim();
const reserva = le(SAIDA, { postos: [] });
// já no Buffer: o estado do robô e, para o que entrou antes de ele existir, a data do último dia garantido (dom 03/01 18h)
const noBuffer = new Set((le('tiktok-fila-estado.json', {}).na_fila || []).map((m) => m.split('|')[0]));
const GARANTIDO_ATE = Date.parse('2027-01-03T21:00:00Z');

const itens = le('tiktok-plano.json').itens
  .filter((i) => { const d = Date.parse(i.dueAt); return d > Date.now() + 15 * 60e3 && d > GARANTIDO_ATE && d <= ate; })
  .filter((i) => (!so || i.slug === so) && !noBuffer.has(i.slug) && !reserva.postos.some((p) => p.slug === i.slug))
  .sort((a, b) => (a.dueAt < b.dueAt ? -1 : 1));
console.log(`${VALENDO ? 'VALENDO' : 'ensaio'}: ${itens.length} vídeo(s) para o plano B`);
if (!itens.length) process.exit(0);

const conta = ((await zernio('/accounts')).accounts || []).find((c) => c.platform === 'tiktok' && c.username === 'neuralupdate1' && c.isActive);
if (!conta) throw new Error('conta neuralupdate1 não está ativa no Zernio');
for (const i of itens) {
  const corpo = { content: i.texto, scheduledFor: i.dueAt, mediaItems: [{ type: 'video', url: i.url }],
    platforms: [{ platform: 'tiktok', accountId: conta._id }],
    tiktokSettings: { privacyLevel: 'PUBLIC_TO_EVERYONE', allowComment: true, allowDuet: true, allowStitch: true,
      contentPreviewConfirmed: true, expressConsentGiven: true, videoMadeWithAi: true, videoCoverTimestampMs: 1500 } };
  const ensaio = await zernio('/posts', { metodo: 'POST', corpo: { ...corpo, dryRun: true, isDraft: true } });
  if (ensaio.dryRun !== true || ensaio.canPublish !== true) throw new Error(`${i.slug}: o ensaio não passou`);
  console.log(`${i.dueAt.slice(0, 16)}  ${titulo(i.texto).slice(0, 60)}  ensaio ok`);
  if (!VALENDO) continue;
  const idem = 'nu-tt-post-' + crypto.createHash('sha256').update(i.slug).digest('hex').slice(0, 40);
  const r = await zernio('/posts', { metodo: 'POST', corpo, idem });
  const id = r.post?._id || r.post?.id;
  if (!id || r.post.status !== 'scheduled') throw new Error(`${i.slug}: resposta inesperada (${r.post?.status})`);
  reserva.postos.push({ slug: i.slug, dueAt: i.dueAt, id });
  fs.writeFileSync(SAIDA, JSON.stringify(reserva, null, 2) + '\n'); // anota um por um: se cair no meio, não repete
  console.log('   agendado');
}
