import assert from 'node:assert/strict';
import fs from 'node:fs';
import { produtoPedido, produtoDaLegenda, escolhe } from './produto.mjs';

const cfg = JSON.parse(fs.readFileSync(new URL('./produtos.json', import.meta.url), 'utf8'));
const P = cfg.produtos;
const pede = (t, v) => produtoPedido(t, P, v);

for (const t of ['PROJETOR', 'projetor 🌌', 'quero o projetor', 'Projetor de galáxia', 'onde compro esse projetor?', 'quanto custa o projetor', 'Oi, boa noite, manda o link do projetor por favor']) assert.equal(pede(t), 'projetor', t);
for (const t of ['LUA3D', 'lua 3d', 'Lua 3D por favor', 'quero a luminária']) assert.equal(pede(t), 'lua3d', t);
for (const t of ['TELESCÓPIO', 'telescopio', 'telescópio 🔭', 'eu quero o telescópio', 'onde compro um telescópio?']) assert.equal(pede(t, 'telescopio'), 'telescopio', t);
for (const v of [null, 'projetor', 'lua3d', 'telescopio']) for (const t of [
  'o telescópio Webb é incrível', 'o telescópio Hubble é antigo', 'telescópio James Webb', 'qual telescópio é esse?', 'com telescópio dá pra ver?',
  'tenho um telescópio', 'quanto custa esse telescópio?', 'telescópio espacial', 'telescópio 👎', 'comentei telescópio e nada',
  'quero ver provar', 'Quero', 'eu quero', 'qual galáxia é essa?', 'nossa galáxia é enorme', 'galáxia kkkk',
  'não quero projetor', 'meu projetor quebrou', 'esse projetor é bom?', 'isso é projetor kkk', 'projetor 🤡', 'cadê o projetor',
  'Lua', 'linda lua', 'a lua é 3D', 'essa lua 3D é fake', 'lua 3 dias', '', '👏', 'boa noite', 'qual o preço?',
]) assert.equal(pede(t, v), null, `${v}: ${t}`);
// palavra comum sozinha em vídeo SEM chamada desse produto
for (const t of ['Galáxia', 'telescópio']) for (const v of [null, 'lua3d']) assert.equal(pede(t, v), null, t);

// legendas de verdade, do tiktok-plano.json
assert.equal(produtoDaLegenda('x\n\n🔭 Comenta TELESCÓPIO que eu te mando o link. #publi'), 'telescopio');
assert.equal(produtoDaLegenda('x\n\n🌌 Comenta PROJETOR que eu te mando o link. #publi'), 'projetor');
assert.equal(produtoDaLegenda('x\n\nComenta LUA3D que eu te mando o link'), 'lua3d');
assert.equal(produtoDaLegenda('As primeiras fotos do telescópio Roman saíram 🔭 #telescopio'), null);

for (const p of Object.values(P)) {
  assert.ok(!/https?:|\.com|afiliad|link da nossa bio/i.test(p.texto), 'sem link, sem "afiliado", sem "nossa bio"');
  assert.ok(/Instagram/.test(p.texto) && /YouTube/.test(p.texto));
}

const agora = Date.parse('2026-12-30T12:00:00Z');
const c = (id, texto, { autor = 'u' + id, h = 1, ...x } = {}) => ({ id, texto, id_autor: autor, legenda: 'Comenta TELESCÓPIO que', podeResponder: true,
  em: new Date(agora - h * 36e5).toISOString(), ...x });
const lig = structuredClone(cfg);
lig.ligado_desde = '2026-12-20T00:00:00Z';
lig.produtos.telescopio.aprovado_em = lig.produtos.projetor.aprovado_em = '2026-12-29T00:00:00Z';
lig.produtos.lua3d.aprovado_em = null;
const ids = (comentarios, extra = {}) => escolhe({ comentarios, cfg: lig, agora, ...extra }).map((x) => x.id);
assert.deepEqual(ids([c('1', 'telescópio')]), ['1']);
assert.deepEqual(ids([c('1', 'telescópio', { respondido: true })]), [], 'já respondido');
assert.deepEqual(ids([c('1', 'telescópio')], { manuais: ['1'] }), [], 'está na fila de respostas à mão');
assert.deepEqual(ids([c('1', 'telescópio', { autor: 'a', h: 90 }), c('2', 'telescópio', { autor: 'a' })], { manuais: ['1'] }), [], 'atendido à mão não recebe de novo');
assert.deepEqual(ids([c('2', 'telescópio', { autor: 'a', h: 3 }), c('1', 'telescópio', { autor: 'a', respondido: true })]), [], 'atendido em comentário mais novo também conta');
assert.deepEqual(ids([c('1', 'telescópio')], { respondidos: [{ id_comentario: '9', pessoa: 'u1', produto: 'telescopio' }] }), [], 'uma vez por pessoa por produto, para sempre');
assert.deepEqual(ids([c('1', 'projetor')], { respondidos: [{ id_comentario: '9', pessoa: 'u1', produto: 'telescopio' }] }), ['1'], 'outro produto pode');
assert.deepEqual(ids([c('2', 'telescópio', { autor: 'a' }), c('1', 'telescópio', { autor: 'a', h: 2 })]), ['1'], 'duas vezes seguidas, uma resposta');
assert.deepEqual(ids([c('2', 'projetor'), c('1', 'telescópio', { h: 2 })]), ['1', '2'], 'duas pessoas');
assert.deepEqual(ids([c('1', 'telescópio', { h: 60 })]), [], 'fora da janela');
assert.deepEqual(ids([c('1', 'lua3d')]), [], 'texto sem ok não sai');
assert.deepEqual(ids([c('1', 'telescópio', { nosso: true })]), [], 'nosso comentário');
assert.deepEqual(ids([c('1', 'telescópio')], { falhas: { 1: 3 } }), [], 'desiste depois de 3 falhas');
assert.deepEqual(ids([c('1', 'o telescópio Webb é incrível')]), []);
assert.deepEqual(escolhe({ comentarios: [c('1', 'telescópio')], cfg: { ...lig, ligado_desde: null }, agora }), [], 'desligado não responde');
console.log('produto TikTok: PASS');
