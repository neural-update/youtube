// levanta.mjs — levanta os comentários do TikTok @neuralupdate1 pelo Zernio (SÓ LEITURA). 14/12/2026.
//
// Igual ao levantamento do Insta (neural-update/instagram-facebook, publicador/levanta-comentarios.mjs):
// este repositório é PÚBLICO, então o resultado (com @ e texto de gente de verdade) sai CIFRADO com a mesma
// chave pública; a privada fica no PC do Marcelo (Instagram/_privado/chave/priv.pem). Log só mostra contagens.
//
//   node tiktok-comentarios/levanta.mjs [--autoteste]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zernio } from './zernio.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SAIDA = process.env.LEVANTA_SAIDA || path.join(AQUI, 'levantamento.enc.json');
const DIAS = Number(process.env.LEVANTA_DIAS || 15); // vídeos dos últimos N dias

const CHAVE_PUBLICA = `-----BEGIN PUBLIC KEY-----
MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEApnyYXiWgo7GPjZuOvazn
upAXNmBKrpaeIXFHU8WKscuP2GVfPrYN1hMxx/E8yvjm6tBUs8J9zrMSVhRi014p
PAMqAyMp+C9vjJO4rZp5/cgkWeSG1//qVOj5Ye9pJ2dd7dZfUeUbH8e52OXtl/8G
vyuRV+T052W8TFq9KJrZEFgfZRE9I+qz2FMDFAU4yE28W2knuBLBjVPhCNBl9iFn
FdLwsYW/9JLENvOXx0QMpZUCuTi36GEkU41ZEilkqntHUKZrQaIOcOEp01ZNRdF+
YnZXgbjuTxpKS4b9wp6SgT+0A8MZ2jEeL2q+NO2EBQ59o7IKeoQwgvfmpHgEKsVi
jmou6rXu3uSRjNvEy1+trO9zlJgZ5of0ZyF4TkYWNymwEGz+neLpRVkXd2y894qQ
Mn588p/bggR9qdl7HoQosuKLSZtalaK21952/K/JjWn8ebHOAYtEqh2J5VTGk4Ln
lqcYfcwfiXkzS1tn4Z363bTdbTkSoK1hgf7xxiqA2VcthPUONfA3yS7MpjHbGndU
9pp+r2A/NeuJd2/EVbfdommjkU8sAhpskEeRdMFr0B6I1DZjkIIxVCkASc8ztntu
wrerazhi6F+G+a8gasePxcFKeVcwKPoap8aFR3CdZYTJHAjwqpWRMJODhVy2WhCC
et6OD22e6wS6cwgi86sSVrkCAwEAAQ==
-----END PUBLIC KEY-----
`;

export function cifra(objeto, chavePublica = CHAVE_PUBLICA) {
  const aes = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', aes, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(objeto), 'utf8'), c.final()]);
  const tag = c.getAuthTag();
  const k = crypto.publicEncrypt({ key: chavePublica, oaepHash: 'sha256', padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, aes);
  return { alg: 'RSA-OAEP-SHA256+AES-256-GCM', k: k.toString('base64'), iv: iv.toString('base64'), tag: tag.toString('base64'), ct: ct.toString('base64') };
}

if (process.argv.includes('--autoteste')) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const env = cifra({ nome: 'teste ção' }, publicKey.export({ type: 'spki', format: 'pem' }));
  const aes = crypto.privateDecrypt({ key: privateKey, oaepHash: 'sha256', padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, Buffer.from(env.k, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', aes, Buffer.from(env.iv, 'base64'));
  d.setAuthTag(Buffer.from(env.tag, 'base64'));
  const txt = Buffer.concat([d.update(Buffer.from(env.ct, 'base64')), d.final()]).toString('utf8');
  if (JSON.parse(txt).nome !== 'teste ção' || JSON.stringify(env).includes('teste')) throw new Error('cifra falhou');
  console.log('autoteste levanta TikTok: OK');
  process.exit(0);
}

async function todasPaginas(caminho, query, campo, cursorDe, max = 20) {
  const itens = [];
  let cursor;
  for (let i = 0; i < max; i++) {
    const j = await zernio(caminho, { query: { ...query, cursor } });
    itens.push(...(j[campo] || []));
    cursor = cursorDe(j);
    if (!cursor) break;
  }
  return itens;
}

const autor = f => ({ quem: (f?.username || f?.name || '(sem nome)'), id_autor: f?.id || null, nosso: !!f?.isOwner });

async function main() {
  const erros = [];
  const since = new Date(Date.now() - DIAS * 864e5).toISOString();
  const videos = await todasPaginas('/inbox/comments', { platform: 'tiktok', since, limit: 100, view: 'summary' },
    'data', j => (j.pagination?.hasMore ? j.pagination.nextCursor : null));
  const comentarios = [];
  let lidos = 0;
  for (const v of videos) {
    if (!v.commentCount) continue;
    let cs;
    try {
      cs = await todasPaginas(`/inbox/comments/${encodeURIComponent(v.id)}`, { accountId: v.accountId, limit: 100 },
        'comments', j => (j.pagination?.hasMore ? j.pagination.cursor : null), 10);
    } catch (e) { erros.push(String(e.message).slice(0, 160)); continue; }
    lidos++;
    for (const c of cs) {
      const a = autor(c.from);
      
      let fio = (c.replies || []).map(r => ({ id: r.id, ...autor(r.from), texto: r.message || '', em: r.createdTime }));
      if (c.repliesHasMore || (c.replyCount || 0) > fio.length) {
        try {
          const rs = await todasPaginas(`/inbox/comments/${encodeURIComponent(v.id)}`, { accountId: v.accountId, commentId: c.id, limit: 100 },
            'comments', j => (j.pagination?.hasMore ? j.pagination.cursor : null), 5);
          fio = rs.map(r => ({ id: r.id, ...autor(r.from), texto: r.message || '', em: r.createdTime }));
        } catch (e) { erros.push('respostas: ' + String(e.message).slice(0, 120)); }
      }
      const nossa = fio.filter(r => r.nosso).sort((x, y) => (x.em < y.em ? -1 : 1))[0] || null;
      const replicas = nossa ? fio.filter(r => !r.nosso && r.em > nossa.em) : [];
      comentarios.push({
        rede: 'tt', id: c.id, video: v.id, conta: v.accountId, link: v.permalink || c.url || null,
        legenda_video: (v.content || '').slice(0, 80), em: c.createdTime, nosso: a.nosso, quem: a.quem, texto: c.message || '',
        curtidas: c.likeCount || 0, pode_responder: c.canReply !== false, escondido: !!c.isHidden,
        respondido: !!nossa, fio, nossa, replicas,
      });
    }
  }
  const resumo = {
    gerado_em: new Date().toISOString(), videos_com_comentario: videos.filter(v => v.commentCount).length, videos_lidos: lidos,
    comentarios_total: comentarios.length, sem_resposta: comentarios.filter(c => !c.respondido).length,
    contas: [...new Set(videos.map(v => v.accountId))].length, erros: [...new Set(erros)].slice(0, 6),
  };
  console.log(JSON.stringify(resumo)); // só contagens em claro
  fs.writeFileSync(SAIDA, JSON.stringify({ resumo_publico: resumo, envelope: cifra({ resumo, comentarios, videos: videos.map(v => ({ id: v.id, n: v.commentCount, em: v.createdTime || v.publishedAt || v.timestamp || null, t: (v.content || '').slice(0, 60) })) }) }, null, 1) + '\n', 'utf8');
}

main().catch(e => { console.error('ERRO: ' + (e.message || e)); process.exit(1); });
