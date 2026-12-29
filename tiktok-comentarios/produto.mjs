// produto.mjs — responde sozinho no TikTok quem comenta a palavra do produto. 29/12/2026.
//
// POR QUE EXISTE: o robô de produto só existia no YouTube. Em 28/12 um "TELESCÓPIO" ficou quase um dia sem resposta.
// REGRAS: as mesmas do YouTube (instagram-facebook/publicador/responde-produto-youtube.mjs), decididas pelo Marcelo em 25/12:
// o comentário inteiro tem de ser o pedido, e é uma vez por pessoa por produto.
// REPOSITÓRIO E LOG PÚBLICOS: nunca gravar nem imprimir @, nome ou texto do público. A pessoa vira um código (HMAC).
//
//   node tiktok-comentarios/produto.mjs [--seco]
// --seco: não publica; mostra o que responderia nos últimos 60 dias, com texto aprovado ou não.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { zernio, idemDe } from './zernio.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ESTADO = path.join(AQUI, 'produto-respondidos.json');
const DIAS_VIDEO = 60;    // só vídeos dos últimos 60 dias
const JANELA_HORAS = 48;  // pedido mais velho que isso fica pra resposta à mão
const MAX_POR_RODADA = 5; // trava contra enxurrada
const MAX_TENTATIVAS = 3;

export const normaliza = (v) => String(v || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  .replace(/[^A-Z0-9]+/g, ' ').trim();

const EDUCACAO = new Set(('EU QUERO QUERIA GOSTARIA MANDA MANDE ME ENVIA O A UM UMA DE DO DA LINK POR FAVOR PF PFV PRA PARA MIM '
  + 'OI OLA OPA BOM BOA DIA TARDE NOITE').split(' '));
const PERGUNTA = new Set('ONDE COMO CONSIGO ACHO ENCONTRO TEM ESSE ESSA ESTE ESTA DESSE DESSA QUANTO QUAL E'.split(' '));
const COMPRA = new Set('COMPRAR COMPRO COMPRA'.split(' '));
const PRECO = new Set('PRECO VALOR CUSTA'.split(' '));
const DEBOCHE = /[👎🤮🤢😡🤬🤡💩🖕]/u;

/** Devolve a chave do produto pedido, ou null. */
export function produtoPedido(texto, produtos, doVideo = null) {
  if (DEBOCHE.test(texto || '')) return null;
  const partes = normaliza(texto).split(' ').filter(Boolean);
  if (!partes.length || partes.length > 12) return null;
  const tem = (c) => partes.some((p) => c.has(p));
  const limpa = (l, extra) => l.filter((p) => !EDUCACAO.has(p) && !extra.some((c) => c.has(p))).join(' ');
  const bate = (lista, extra) => { const x = limpa(partes, extra); return !!x && (lista || []).some((w) => limpa(w.split(' '), []) === x); };
  const compra = tem(COMPRA) ? [COMPRA, PERGUNTA] : [];
  const compraOuPreco = tem(COMPRA) || tem(PRECO) ? [COMPRA, PRECO, PERGUNTA] : [];
  for (const [chave, p] of Object.entries(produtos)) {
    if (bate(p.palavras, compraOuPreco)) return chave;
    if (doVideo === chave && bate(p.palavras_so_no_video, compra)) return chave;
  }
  return null;
}

/** Comentário que cita o produto mas não é pedido: só pra contar na rodada seca. */
export const citaProduto = (t) => /\b(GALAXIAS?|PROJETOR|TELESCOPIOS?|LUMINARIA|LUA ?3D)\b/.test(normaliza(t));

/** Produto que o vídeo chama: a legenda diz "Comenta PROJETOR que eu te mando o link". */
export function produtoDaLegenda(legenda) {
  const m = normaliza(legenda).match(/\bCOMENT[AE] (?:A PALAVRA )?(PROJETOR|GALAXIA|TELESCOPIO|LUA ?3D)\b/);
  if (!m) return null;
  return { PROJETOR: 'projetor', GALAXIA: 'projetor', TELESCOPIO: 'telescopio' }[m[1]] || 'lua3d';
}

/** Decide quem responder. Não fala com a rede, pra dar pra testar. */
export function escolhe({ comentarios, cfg, respondidos = [], manuais = [], falhas = {}, pessoa = (id) => id, agora = Date.now(), seco = false }) {
  const feitos = new Set([...respondidos.map((x) => x.id_comentario), ...manuais]);
  const vistos = new Set(respondidos.map((x) => `${x.pessoa}|${x.produto}`));
  const desde = seco ? 0 : cfg.ligado_desde ? Math.max(Date.parse(cfg.ligado_desde), agora - JANELA_HORAS * 36e5) : Infinity;
  const pedidos = comentarios.filter((c) => !c.nosso)
    .map((c) => ({ ...c, produto: produtoPedido(c.texto, cfg.produtos, produtoDaLegenda(c.legenda)) }))
    .filter((c) => c.produto)
    .map((c) => ({ ...c, chave: `${pessoa(c.id_autor || 'sem-id-' + c.id)}|${c.produto}`, jaRespondido: feitos.has(c.id) || !!c.respondido }))
    .sort((a, b) => (a.em < b.em ? -1 : 1)); // quem pediu primeiro recebe primeiro
  // quem já foi atendido (à mão ou pelo robô) em qualquer comentário não recebe de novo
  for (const c of pedidos) if (c.jaRespondido) vistos.add(c.chave);
  const out = [];
  for (const c of pedidos) {
    if (seco) { out.push(c); continue; }
    if (vistos.has(c.chave) || !c.podeResponder) continue;
    if (!(Date.parse(c.em) >= desde)) continue;
    if (!cfg.produtos[c.produto].aprovado_em || (falhas[c.id] || 0) >= MAX_TENTATIVAS) continue;
    vistos.add(c.chave);
    out.push(c);
  }
  return out;
}

async function paginas(caminho, query, campo, cursorDe, max) {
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
const doVideo = (v, extra = {}, max = 5) => paginas(`/inbox/comments/${encodeURIComponent(v.id)}`,
  { accountId: v.accountId, limit: 100, ...extra }, 'comments', (j) => (j.pagination?.hasMore ? j.pagination.cursor : null), max);

async function principal() {
  const seco = process.argv.includes('--seco');
  const cfg = JSON.parse(fs.readFileSync(path.join(AQUI, 'produtos.json'), 'utf8'));
  if (!seco && !cfg.ligado_desde) { console.log('robô desligado (ligado_desde vazio)'); return; }
  const estado = fs.existsSync(ESTADO) ? JSON.parse(fs.readFileSync(ESTADO, 'utf8')) : { respondidos: [], falhas: {} };
  const guarda = () => fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 2) + '\n');
  const manuais = JSON.parse(fs.readFileSync(path.join(AQUI, 'respostas-pendentes.json'), 'utf8')).map((x) => x.id_comentario);
  const plano = JSON.parse(fs.readFileSync(path.join(AQUI, '..', 'tiktok-plano.json'), 'utf8')).itens;
  const titulo = (t) => normaliza(String(t || '').split('\n')[0]);
  const pessoa = (id) => crypto.createHmac('sha256', process.env.ZERNIO_API_KEY).update(String(id)).digest('hex').slice(0, 24);

  const videos = await paginas('/inbox/comments', { platform: 'tiktok', limit: 100, view: 'summary',
    since: new Date(Date.now() - DIAS_VIDEO * 864e5).toISOString() },
  'data', (j) => (j.pagination?.hasMore ? j.pagination.nextCursor : null), 5);
  const comentarios = [];
  let errosLeitura = 0;
  for (const v of videos) {
    if (!v.commentCount) continue;
    // A legenda pode vir cortada: completa com a do plano, pelo título.
    const legenda = `${v.content || ''}\n${plano.find((i) => titulo(i.texto) && titulo(i.texto) === titulo(v.content))?.texto || ''}`;
    try {
      for (const c of await doVideo(v)) comentarios.push({ id: c.id, video: v.id, conta: v.accountId, legenda, em: c.createdTime,
        texto: c.message || '', id_autor: c.from?.id || c.from?.username || null, nosso: !!c.from?.isOwner,
        podeResponder: c.canReply !== false && !c.isHidden, nRespostas: c.replyCount || 0,
        respondido: (c.replies || []).some((r) => r.from?.isOwner) });
    } catch (e) {
      // 400/404 = vídeo apagado: não é defeito do robô, não vira e-mail de erro a cada rodada
      if (![400, 404].includes(e.status)) errosLeitura++;
      console.log(`não li ${v.id}: ${e.message}`);
    }
  }
  if (videos.some((v) => v.commentCount) && !comentarios.length) throw new Error('nenhum comentário lido');
  const lista = escolhe({ comentarios, cfg, respondidos: estado.respondidos, manuais, falhas: estado.falhas, pessoa, seco });
  console.log(`vídeos: ${videos.length}; comentários lidos: ${comentarios.length}; ${seco ? 'pedidos' : 'a responder'}: ${lista.length}`);
  if (seco) {
    for (const v of videos) {
      const c = comentarios.find((x) => x.video === v.id);
      const p = c && produtoDaLegenda(c.legenda);
      if (p) console.log(`[vídeo chama] ${v.id} ${p}`);
    }
    for (const c of comentarios) if (!c.nosso && citaProduto(c.texto) && !lista.some((x) => x.id === c.id)) console.log(`[não dispara] ${c.video} ${c.id}`);
    for (const x of lista) console.log(`[seco] ${x.em} ${x.video} ${x.id} ${x.produto} ${x.jaRespondido ? 'já respondido' : 'SEM RESPOSTA'}${x.id_autor ? '' : ' (sem id de autor)'}`);
    return;
  }

  let falhas = 0;
  for (const x of lista.slice(0, MAX_POR_RODADA)) {
    try {
      // A lista traz só algumas respostas de cada conversa: conferir todas antes de escrever.
      if (x.nRespostas) {
        const rs = await doVideo({ id: x.video, accountId: x.conta }, { commentId: x.id });
        if (rs.some((r) => r.from?.isOwner)) continue;
      }
      const texto = cfg.produtos[x.produto].texto;
      const r = await zernio(`/inbox/comments/${encodeURIComponent(x.video)}`, { metodo: 'POST',
        corpo: { accountId: x.conta, message: texto, commentId: x.id }, idem: idemDe(x.id, texto) });
      if (!r.success) throw new Error('Zernio não confirmou');
      estado.respondidos.push({ id_comentario: x.id, video: x.video, produto: x.produto, pessoa: x.chave.split('|')[0],
        pedido_em: x.em, respondido_em: new Date().toISOString(), id_resposta: r.data?.commentId || null });
      guarda();
      console.log(`respondido ${x.id} (${x.produto})`);
    } catch (e) {
      falhas++;
      estado.falhas[x.id] = (estado.falhas[x.id] || 0) + 1;
      guarda();
      console.log(`falhou ${x.id}: ${e.message}`);
    }
  }
  if (falhas || errosLeitura) process.exitCode = 1; // vermelho no GitHub: o Marcelo recebe o e-mail de erro
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((e) => { console.error('ERRO produto TikTok: ' + e.message); process.exitCode = 1; });
}
