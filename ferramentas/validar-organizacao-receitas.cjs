const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const assert = require("node:assert/strict"),
  { test } = require("node:test");
const front =
  process.env.FINVISTA_FRONTEND ||
  path.resolve(__dirname, "../finvista-frontend");
const ts = require(path.join(front, "node_modules/typescript"));
let response;
const code = ts.transpileModule(
  fs.readFileSync(
    path.join(front, "src/services/revenueAnalysisService.ts"),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const moduleBox = { exports: {} };
vm.runInNewContext(code, {
  exports: moduleBox.exports,
  module: moduleBox,
  URLSearchParams,
  require(name) {
    if (name === "../config/api") return { API_URL: "http://fixture.invalid" };
    if (name === "../config/http")
      return {
        apiFetch: async () => ({ ok: true, json: async () => response }),
      };
    throw Error(name);
  },
});
const api = moduleBox.exports;
const filter = {
  criterio: "BAIXA",
  periodo: "PERSONALIZADO",
  situacao: "TODAS",
  inicio: "2026-11-01",
  fim: "2026-11-30",
  clienteId: 7,
};
const fixture = () => ({
  filtro: { ...filter },
  intervalo: { inicio: filter.inicio, fim: filter.fim },
  partes: [],
  empresas: [{ id: 7 }],
});
const load = () => api.getRevenueAnalysis(filter, new AbortController().signal);
test("aceita resposta do critério, período e empresa aplicados", async () => {
  response = fixture();
  await load();
});
test("recusa intervalo personalizado diferente do solicitado", async () => {
  response = fixture();
  response.intervalo.inicio = "2026-10-01";
  await assert.rejects(load(), /não corresponde/);
});
test("recusa critério de outra consulta", async () => {
  response = fixture();
  response.filtro.criterio = "COMPETENCIA";
  await assert.rejects(load(), /incompatível/);
});
test("recusa empresa divergente", async () => {
  response = fixture();
  response.empresas = [{ id: 2 }];
  await assert.rejects(load(), /empresa selecionada mudou/);
});
test("base vazia permanece vazia sem criar lançamentos", async () => {
  response = fixture();
  const result = await load();
  assert.equal(result.partes.length, 0);
});
test("não descarta explicitamente valores negativos ou a classificar", () => {
  const parts = [
    { valor: 100, grupo: "NAO_CLASSIFICADA" },
    { valor: -10, grupo: "NAO_CLASSIFICADA" },
  ];
  assert.equal(api.sumRevenue(parts, "valor"), 90);
});
test("líquido indisponível continua desconhecido", () => {
  assert.equal(api.sumRevenue([{ liquido: null }], "liquido", true), null);
});
