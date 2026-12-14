const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const test = require("node:test");
const base =
  process.env.FINVISTA_FRONTEND ||
  path.resolve(__dirname, "..", "finvista-frontend");
const ts = require(path.join(base, "node_modules/typescript"));
function load(relative, imports = {}) {
  const source = fs.readFileSync(path.join(base, "src", relative), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const target = { exports: {} };
  vm.runInNewContext(
    compiled,
    {
      module: target,
      exports: target.exports,
      require: (name) => {
        if (name in imports) return imports[name];
        if (name.endsWith(".css")) return {};
        throw new Error(`Dependencia inesperada no teste: ${name}`);
      },
    },
    { filename: relative },
  );
  return target.exports;
}
const h = load("services/revenueReconciliation.ts");
let next = 0;
const part = (value, props = {}) => {
  const id = ++next;
  return {
    empresaId: 7,
    empresa: "Empresa Exemplo",
    id,
    movimento: `baixa-${id}`,
    chave: `rateio-${id}`,
    data: "2026-11-10",
    descricao: "Recebimento",
    documento: null,
    categoria: "Consultoria",
    centro: "Receita",
    grupo: "SERVICOS",
    operacional: true,
    valor: value,
    principal: value,
    ajuste: 0,
    liquido: value,
    ajusteSemVinculo: false,
    ...props,
  };
};
const example = () => [
  part(1000),
  part(200, { grupo: "PRODUTOS", categoria: "Produtos" }),
  part(50, { grupo: "OUTRAS", categoria: "Outras" }),
  part(30, { grupo: "NAO_CLASSIFICADA", categoria: "Nova" }),
  part(100, { operacional: false, centro: "Empréstimos bancários" }),
  part(20, { operacional: false, centro: "Sem centro de custo" }),
];
const reconcile = (rows, selection = {}, basis) =>
  h.reconcileRevenue(rows, "BAIXA", selection, basis);
const sum = (values) =>
  values.reduce((a, b) => a + Math.round(b * 100), 0) / 100;

test("total = fora da regra + fora dos filtros + selecionado", () => {
  const r = reconcile(example());
  assert.equal(r.total, 1400);
  assert.equal(r.outside, 120);
  assert.equal(r.operational, 1280);
  assert.equal(r.selected, 1280);
  assert.equal(r.residual, 0);
  assert.equal(r.status, "FECHA");
  assert.equal(sum(r.groups.map((g) => g.available.value)), 1280);
});
test("filtro de serviços não oculta empréstimo ou sem centro", () => {
  const r = reconcile(example(), { groups: ["SERVICOS"] });
  assert.equal(r.total, 1400);
  assert.equal(r.outside, 120);
  assert.equal(r.filteredOut, 280);
  assert.equal(r.selected, 1000);
  assert.equal(r.reasons.length, 2);
  assert.equal(r.residual, 0);
});
test("categoria e grupo usam interseção, seleção vazia não vira todos", () => {
  const rows = example();
  assert.equal(
    reconcile(rows, { groups: ["SERVICOS"], categories: ["Produtos"] })
      .selected,
    0,
  );
  assert.equal(reconcile(rows, { groups: [] }).selected, 0);
  assert.equal(reconcile(rows, { categories: [] }).selected, 0);
});
test("a classificar permanece na receita operacional", () => {
  const r = reconcile([part(30, { grupo: "NAO_CLASSIFICADA" })]);
  assert.equal(r.operational, 30);
  assert.equal(
    r.groups.find((g) => g.group === "NAO_CLASSIFICADA").available.value,
    30,
  );
});
test("líquido inclui ajustes uma vez e principal continua separado", () => {
  const rows = [
    part(600, { id: 1, principal: 1000, liquido: 588, ajuste: -12 }),
    part(400, { id: 1, principal: 1000, liquido: 392, ajuste: -8 }),
  ];
  const net = reconcile(rows);
  assert.equal(net.total, 980);
  assert.equal(net.entries, 1);
  assert.equal(net.allocations, 2);
  assert.equal(reconcile(rows, {}, "CRITERIO").total, 1000);
});
test("mesmo lançamento em duas baixas não multiplica metadados", () => {
  const rows = [
    part(400, { id: 8, data: "2026-09-10" }),
    part(600, { id: 8, data: "2026-10-10" }),
  ];
  assert.equal(reconcile(rows).total, 1000);
  assert.equal(reconcile(rows).entries, 1);
});
test("consolidação qualifica IDs e chaves por empresa", () => {
  const a = part(100, { id: 1, chave: "a" });
  const b = { ...a, empresaId: 2, empresa: "Outra", liquido: 200, valor: 200 };
  const r = reconcile([a, b]);
  assert.equal(r.entries, 2);
  assert.equal(r.total, 300);
});
test("devoluções e estornos operacionais preservam o sinal", () => {
  const r = reconcile([
    part(100),
    part(-20, { categoria: "Devolução" }),
    part(-10, { categoria: "Estorno" }),
  ]);
  assert.equal(r.operational, 70);
  assert.equal(r.outside, 0);
  assert.equal(r.total, 70);
});
test("elegibilidade do backend prevalece sobre palavras dos centros", () => {
  const r = reconcile([
    part(100, { centro: "Aplicação de medicamento" }),
    part(10, {
      operacional: false,
      centro: "Centro personalizado fora da regra",
    }),
  ]);
  assert.equal(r.operational, 100);
  assert.equal(r.outside, 10);
  assert.equal(r.reasons[0].reason, "OUTROS_CENTROS");
});
test("exclusões agrupam centro, não texto livre da descrição", () => {
  assert.equal(
    h.outsideReason(
      part(10, {
        operacional: false,
        centro: "SEM CENTRO",
        descricao: "Empréstimo",
      }),
    ),
    "SEM_CENTRO",
  );
  assert.equal(
    h.outsideReason(
      part(10, { operacional: false, centro: "Aplicações bancárias" }),
    ),
    "APLICACOES",
  );
  assert.equal(
    h.outsideReason(
      part(10, { operacional: false, centro: "Centro a revisar" }),
    ),
    "CENTRO_A_REVISAR",
  );
});
test("líquido ausente não vira zero nem selo de conferência", () => {
  const r = reconcile([part(100), part(100, { liquido: null })]);
  assert.equal(r.total, null);
  assert.equal(r.selected, null);
  assert.equal(r.residual, null);
  assert.equal(r.unavailable, 1);
  assert.equal(r.status, "INCOMPLETA");
});
test("ajuste sem vínculo fica separado e pode tornar conciliação incompleta", () => {
  const r = reconcile([
    part(0, { liquido: null }),
    part(0, {
      liquido: 10,
      operacional: false,
      ajusteSemVinculo: true,
      ajuste: 10,
    }),
  ]);
  assert.equal(r.outside, 10);
  assert.equal(r.reasons[0].reason, "AJUSTE_SEM_VINCULO");
  assert.equal(r.status, "INCOMPLETA");
});
test("competência usa valor do critério e não inventa líquido", () => {
  const rows = [part(100, { liquido: null })];
  assert.equal(h.reconcileRevenue(rows, "COMPETENCIA").total, 100);
  assert.throws(() => h.reconcileRevenue(rows, "COMPETENCIA", {}, "LIQUIDO"));
});
test("extrato não precisa de principal para conciliar", () => {
  const r = h.reconcileRevenue(
    [part(100, { principal: null, liquido: 100 })],
    "BAIXA_EXTRATO",
  );
  assert.equal(r.total, 100);
  assert.equal(r.status, "FECHA");
});
test("sem registros, zero ou total negativo não geram percentuais inválidos", () => {
  for (const rows of [[], [part(0)], [part(-10)]]) {
    const r = reconcile(rows);
    assert.equal(r.percentages.selected, null);
    assert.equal(r.status, "FECHA");
  }
});
test("somas em centavos e exclusão negativa mantêm a identidade", () => {
  const r = reconcile([
    part(0.1),
    part(0.2),
    part(-0.1, { operacional: false }),
  ]);
  assert.equal(r.total, 0.2);
  assert.equal(r.outside, -0.1);
  assert.equal(r.selected, 0.3);
  assert.equal(r.residual, 0);
});
test("rateio duplicado e valores inválidos são rejeitados", () => {
  const p = part(1);
  assert.throws(() => reconcile([p, p]));
  assert.throws(() => reconcile([part(Infinity)]));
  assert.throws(() => reconcile([part(1e20)]));
  assert.throws(() => reconcile([part(1, { operacional: undefined })]));
});
test("função não altera os dados importados", () => {
  const rows = example();
  const before = JSON.stringify(rows);
  reconcile(rows, { groups: ["PRODUTOS"] });
  assert.equal(JSON.stringify(rows), before);
});

const React = require(path.join(base, "node_modules/react"));
const server = require(path.join(base, "node_modules/react-dom/server"));
const groups = {
  SERVICOS: "Serviços",
  PRODUTOS: "Produtos",
  OUTRAS: "Outras receitas",
  NAO_CLASSIFICADA: "A classificar",
};
const Component = load("components/RevenueReconciliation.tsx", {
  react: React,
  "react/jsx-runtime": require(
    path.join(base, "node_modules/react/jsx-runtime"),
  ),
  "../services/revenueReconciliation": h,
  "../services/revenueAnalysisService": { revenueGroups: groups },
  "../services/financialViewService": {
    criterionNames: {
      BAIXA: "Baixa — API",
      COMPETENCIA: "Competência",
      VENCIMENTO: "Vencimento",
      BAIXA_EXTRATO: "Baixa — extrato",
    },
  },
  "../services/dashboardAnalysisService": {
    exportarCSV: () => {
      throw new Error("Exportação não deve acontecer durante a renderização.");
    },
  },
}).default;
const analysis = (parts, criterion = "BAIXA") => ({
  partes: parts,
  filtro: { criterio: criterion, periodo: "PERSONALIZADO", situacao: "TODAS" },
  intervalo: { inicio: "2026-11-01", fim: "2026-11-30" },
  hoje: "2026-12-11",
});
const render = (data, selection = {}) =>
  server.renderToString(React.createElement(Component, { data, selection }));
test("componente apresenta conciliação, detalhes e filtros sem requisições", () => {
  const html = render(analysis(example()), { groups: ["SERVICOS"] });
  assert.match(html, /Conciliação dos recebimentos/);
  assert.match(html, /Operacionais fora dos filtros locais/);
  assert.match(html, /CSV da conciliação/);
  assert.match(html, /Os valores fecham entre si/);
  assert.match(html, /não confirma que toda a base/);
  assert.match(html, /A classificar/);
});
test("componente informa incompletude e usa aviso para competência", () => {
  assert.match(
    render(analysis([part(100, { liquido: null })])),
    /Conciliação incompleta/,
  );
  assert.match(
    render(analysis([part(100, { liquido: null })], "COMPETENCIA")),
    /não representa necessariamente dinheiro recebido/,
  );
});
if (process.env.FINVISTA_PREVIEW_DIR) {
  const out = path.resolve(process.env.FINVISTA_PREVIEW_DIR);
  fs.mkdirSync(out, { recursive: true });
  const css =
    fs.readFileSync(path.join(base, "src/styles/revenues.css"), "utf8") +
    fs.readFileSync(
      path.join(base, "src/styles/revenue-reconciliation.css"),
      "utf8",
    );
  const html = render(analysis(example()), { groups: ["SERVICOS"] });
  for (const theme of ["light", "dark"]) {
    fs.writeFileSync(
      path.join(out, `conciliacao-${theme}.html`),
      `<!doctype html><html lang="pt-BR" data-fv-theme="${theme}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prévia de teste — Conciliação</title><style>body{font-family:Arial,sans-serif;margin:0;padding:24px;background:${theme === "dark" ? "#0b1724" : "#f6f4ef"}}${css}</style><main class="rev-page">${html}</main></html>`,
    );
  }
}
