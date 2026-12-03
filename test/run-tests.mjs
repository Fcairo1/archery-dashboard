// Testes automatizados (Node >=18, sem dependências).
// Extrai as funções reais de index.html/registrar.html por casamento de chaves
// e roda contra elas, para nunca testar uma cópia divergente da implementação.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

let pass = 0, fail = 0;
function assert(cond, msg) {
  if (cond) { pass++; }
  else { fail++; console.error('FAIL: ' + msg); }
}
function eq(a, b, msg) {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  assert(ok, `${msg} — esperado ${JSON.stringify(b)}, obtido ${JSON.stringify(a)}`);
}
function close(a, b, msg, eps = 1e-6) {
  assert(Math.abs(a - b) < eps, `${msg} — esperado ~${b}, obtido ${a}`);
}

function extractFunction(src, name) {
  const startMatch = src.match(new RegExp(`function\\s+${name}\\s*\\(`));
  if (!startMatch) throw new Error(`função ${name} não encontrada no arquivo`);
  let i = startMatch.index + startMatch[0].length - 1; // aponta pro '('
  // pula até achar o '{' que abre o corpo
  while (src[i] !== '{') i++;
  let depth = 0, start = i;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return src.slice(startMatch.index, i);
}

function extractConst(src, name) {
  const m = src.match(new RegExp(`const\\s+${name}\\s*=[^;]+;`));
  return m ? m[0] : '';
}

function loadFns(file, names, consts = []) {
  const src = readFileSync(path.join(root, file), 'utf8');
  const constDecls = [...new Set(consts.map(c => extractConst(src, c)))].join('\n');
  const parts = names.map(n => extractFunction(src, n));
  const ctx = { console, TextEncoder, TextDecoder, btoa, atob, Math, JSON };
  vm.createContext(ctx);
  vm.runInContext(constDecls + '\n' + parts.join('\n\n') + `\n;globalThis.__out = {${names.join(',')}};`, ctx);
  return ctx.__out;
}

// ---------- 1) classify() (registrar.html) ----------
{
  const { classify } = loadFns('registrar.html', ['classify'], ['R_OUT', 'R_X', 'STEP']);
  // 10 bandas + X, diâmetro de flecha 0 (sem folga) pra testar limites exatos
  const bands = [
    [0, 10, 11],    // dentro do X (r<=10) -> 11
    [10, 0, 11],    // exatamente na borda do X -> 11
    [10.01, 0, 10], // logo fora do X -> anel 10
    [20, 0, 10],    // borda 20mm -> ainda anel 10 (eff<=20 -> ceil(20/20)=1 -> 11-1=10)
    [20.01, 0, 9],
    [40, 0, 9],
    [40.01, 0, 8],
    [200, 0, 1],    // borda externa -> anel 1
    [200.01, 0, 0], // fora
  ];
  for (const [r, diam, expected] of bands) {
    close(classify(r, 0, diam), expected, `classify(${r},0,${diam})`, 0.001);
  }
  // efeito do diâmetro da flecha na regra da linha: tubo de 6mm, centro do disparo a 202mm
  // borda interna do tubo = 202 - 3 = 199 <= 200 -> ainda vale anel 1, não "fora"
  eq(classify(202, 0, 6), 1, 'classify com diâmetro de flecha deve contar a borda interna do tubo');
  eq(classify(204, 0, 6), 0, 'classify: fora do alvo quando até a borda interna do tubo passa de 200mm');
}

// ---------- 5) base64 UTF-8 round-trip (registrar.html) ----------
{
  const { b64EncodeUtf8, b64DecodeUtf8 } = loadFns('registrar.html', ['b64EncodeUtf8', 'b64DecodeUtf8']);
  const original = 'Treino de postura, ótimo agrupamento — chuva à tarde, arco emprestado.';
  const decoded = b64DecodeUtf8(b64EncodeUtf8(original));
  assert(decoded === original, 'base64 UTF-8 deve sobreviver ao ciclo salvar → ler, com acentos e travessão');
}

// ---------- 2) dados/sessoes.json: única fonte (planilha migrada em 03/12/2026) ----------
{
  const store = JSON.parse(readFileSync(path.join(root, 'dados/sessoes.json'), 'utf8'));
  const ss = store.sessoes;
  assert(Array.isArray(ss) && ss.length >= 79, 'sessoes.json deve ter ao menos as 79 sessões (77 da planilha + 2 do registrador)');
  eq(ss[0].data, '2024-01-20', 'primeira sessão continua sendo 2024-01-20');
  const d0816 = ss.find(s => s.data === '2025-08-16');
  eq(d0816 && d0816.counts, [1, 3, 7, 5, 3, 16, 16, 18, 16, 13, 3, 2], 'sessão 2025-08-16 (última da planilha) preservada');
  eq(d0816 && d0816.total, 103, 'total da sessão 2025-08-16 preservado');
  const datas = ss.map(s => s.data);
  eq(datas, [...datas].sort(), 'sessões em ordem cronológica');
  eq(new Set(datas).size, datas.length, 'sem datas repetidas');
  assert(ss.every(s => /^\d{4}-\d{2}-\d{2}$/.test(s.data) && Array.isArray(s.counts) && s.counts.length === 12), 'toda sessão tem data ISO e 12 contagens');
  assert(ss.every(s => typeof s.media === 'number'), 'toda sessão tem média numérica');
  assert(Array.isArray(store.marcos) && store.marcos.length >= 7, 'marcos migrados para o JSON');
  const notas = ss.find(s => s.data === '2024-07-04');
  assert(notas && notas.notas.includes('RECURVO OLÍMPICO'), 'notas da planilha migradas (2024-07-04)');

  const { normalizeJsonSession } = loadFns('index.html', ['normalizeJsonSession']);
  eq(normalizeJsonSession({ data: '2024-07-04', total: 1, counts: [], media: 1, notas: 'a\nb' }).notes, ['a', 'b'], 'notas com várias linhas viram várias notas');
  eq(normalizeJsonSession({ data: 'x', total: 1, counts: [], media: 1, notas: '' }).notes, [], 'nota vazia não vira nota');
}

// ---------- soma das contagens == total (invariante das sessões novas) ----------
{
  const { classify } = loadFns('registrar.html', ['classify'], ['R_OUT', 'R_X', 'STEP']);
  const shots = [[5, 5], [-30, 10], [null, null], [0, 0], [190, 0]];
  const counts = Array(12).fill(0);
  for (const [x, y] of shots) {
    const cat = x == null ? 0 : classify(x, y, 6);
    counts[cat]++;
  }
  const total = shots.length;
  eq(counts.reduce((a, b) => a + b, 0), total, 'soma das contagens deve bater com o total de flechas');
}

console.log(`\n${pass} passaram, ${fail} falharam.`);
if (fail > 0) process.exit(1);
