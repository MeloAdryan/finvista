const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const assert = require("node:assert/strict"),
  test = require("node:test");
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
        throw new Error(`Dependencia inesperada: ${name}`);
      },
    },
    { filename: relative },
  );
  return target.exports;
}
const h = load("services/revenueMonthlyComparison.ts");
let serial = 0;
const part = (date, value, props = {}) => {
  const id = ++serial;
  return {
    empresaId: 7,
    empresa: "Empresa Exemplo",
    id,
    movimento: `baixa-${id}`,
    chave: `rateio-${id}`,
    data: date,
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
const data = (
  parts,
  start = "2026-01-01",
  end = "2026-03-31",
  today = "2026-04-01",
  criterion = "BAIXA",
) => ({
  partes: parts,
  intervalo: { inicio: start, fim: end },
  hoje: today,
  filtro: { criterio: criterion, periodo: "PERSONALIZADO", situacao: "TODAS" },
  empresas: [{ id: 7, nome: "Empresa Exemplo" }],
});
const build = (d, selection = {}, basis = "CRITERIO") =>
  h.buildRevenueMonthlyComparison(d, selection, basis);
const demo = () =>
  data(
    [part("2026-01-10", 100), part("2026-02-10", 200), part("2026-03-10", 0)],
    "2026-01-01",
    "2026-04-30",
    "2026-04-12",
  );

test("média, melhor e menor usam os mesmos meses encerrados", () => {
  const r = build(demo());
  assert.equal(r.eligibleCount, 3);
  assert.equal(r.averageClosed, 100);
  assert.equal(r.best.value, 200);
  assert.equal(r.worst.value, 0);
  assert.equal(r.latestClosedMonth, "2026-03");
});
test("mês sem registros permanece desconhecido e fora da média", () => {
  const r = build(data([part("2026-01-10", 100), part("2026-03-10", 300)]));
  assert.equal(r.months[1].value, null);
  assert.equal(r.months[1].eligible, false);
  assert.equal(r.eligibleCount, 2);
  assert.equal(r.averageClosed, 200);
});
test("comparação não salta mês sem dados", () => {
  const r = build(data([part("2026-01-10", 100), part("2026-03-10", 300)]));
  const c = h.revenueMonthChange(r, "2026-03");
  assert.equal(c.previous, "2026-02");
  assert.equal(c.percent, null);
  assert.equal(c.delta, null);
  assert.match(c.reason, /não é substituído|Não substituímos/);
});
test("a última comparação não recua silenciosamente para mês antigo", () => {
  const r = build(data([part("2026-01-10", 100)]));
  assert.equal(r.latestClosedMonth, "2026-03");
  assert.equal(h.revenueMonthChange(r, r.latestClosedMonth).percent, null);
});
test("variação percentual e diferença em reais de meses consecutivos", () => {
  const r = build(data([part("2026-01-10", 100), part("2026-02-10", 80)]));
  const c = h.revenueMonthChange(r, "2026-02");
  assert.equal(c.delta, -20);
  assert.equal(c.percent, -20);
});
test("base anterior zero permite diferença, mas não percentual", () => {
  const r = build(data([part("2026-01-10", 0), part("2026-02-10", 20)]));
  const c = h.revenueMonthChange(r, "2026-02");
  assert.equal(c.delta, 20);
  assert.equal(c.percent, null);
});
test("base anterior negativa não produz percentual enganoso", () => {
  const r = build(data([part("2026-01-10", -10), part("2026-02-10", 20)]));
  const c = h.revenueMonthChange(r, "2026-02");
  assert.equal(c.delta, 30);
  assert.equal(c.percent, null);
});
test("queda para zero é menos 100 por cento", () => {
  const r = build(data([part("2026-01-10", 100), part("2026-02-10", 0)]));
  assert.equal(h.revenueMonthChange(r, "2026-02").percent, -100);
});
test("valores negativos preservam sinais e entram no melhor/menor", () => {
  const r = build(data([part("2026-01-10", 100), part("2026-02-10", -50)]));
  assert.equal(h.revenueMonthChange(r, "2026-02").percent, -150);
  assert.equal(r.worst.value, -50);
});
test("meses cortados pelo filtro ficam fora dos indicadores", () => {
  const r = build(
    data(
      [
        part("2026-01-20", 100),
        part("2026-02-10", 200),
        part("2026-03-10", 300),
      ],
      "2026-01-15",
      "2026-03-20",
    ),
  );
  assert.equal(r.eligibleCount, 1);
  assert.equal(r.averageClosed, 200);
  assert.equal(r.months[0].period, "PARCIAL");
  assert.equal(r.months[2].period, "PARCIAL");
});
test("mês atual não fecha nem no último dia", () => {
  const r = build(
    data([part("2026-03-10", 100)], "2026-03-01", "2026-03-31", "2026-03-31"),
  );
  assert.equal(r.months[0].period, "EM_ANDAMENTO");
  assert.equal(r.eligibleCount, 0);
  assert.equal(r.averageClosed, null);
});
test("ano bissexto é fechado somente no mês seguinte", () => {
  const r = build(
    data([part("2028-02-29", 100)], "2028-02-01", "2028-02-29", "2028-03-01"),
  );
  assert.equal(r.months[0].period, "ENCERRADO");
  assert.equal(r.eligibleCount, 1);
});
test("mês futuro não vira melhor mês em vencimento", () => {
  const r = build(
    data(
      [part("2027-01-10", 10000)],
      "2027-01-01",
      "2027-01-31",
      "2026-12-12",
      "VENCIMENTO",
    ),
  );
  assert.equal(r.months[0].period, "FUTURO");
  assert.equal(r.best, null);
  assert.equal(r.latestClosedMonth, null);
});
test("zero na seleção é válido quando existem registros na origem", () => {
  const r = build(
    data(
      [part("2026-01-10", 100, { operacional: false, centro: "Empréstimo" })],
      "2026-01-01",
      "2026-01-31",
    ),
  );
  assert.equal(r.months[0].sourceAllocations, 1);
  assert.equal(r.months[0].entries, 0);
  assert.equal(r.months[0].value, 0);
  assert.equal(r.averageClosed, 0);
});
test("filtros de categoria e grupo usam interseção sem apagar a origem", () => {
  const d = data(
    [
      part("2026-01-10", 100),
      part("2026-01-10", 200, { grupo: "PRODUTOS", categoria: "Produtos" }),
    ],
    "2026-01-01",
    "2026-01-31",
  );
  const r = build(d, { groups: ["SERVICOS"], categories: ["Produtos"] });
  assert.equal(r.months[0].sourceAllocations, 2);
  assert.equal(r.averageClosed, 0);
  assert.equal(build(d, { groups: [] }).averageClosed, 0);
});
test("categoria a classificar permanece operacional", () => {
  const r = build(
    data(
      [part("2026-01-10", 100, { grupo: "NAO_CLASSIFICADA" })],
      "2026-01-01",
      "2026-01-31",
    ),
  );
  assert.equal(r.averageClosed, 100);
});
test("pagamentos parciais ficam em seus meses sem repetir principal integral", () => {
  const r = build(
    data(
      [
        part("2026-09-10", 400, { id: 1, principal: 1000 }),
        part("2026-10-10", 600, { id: 1, principal: 1000 }),
      ],
      "2026-09-01",
      "2026-10-31",
      "2026-11-10",
    ),
  );
  assert.equal(r.months[0].value, 400);
  assert.equal(r.months[1].value, 600);
  assert.equal(r.months[0].entries, 1);
  assert.equal(r.averageClosed, 500);
  assert.equal(h.revenueMonthChange(r, "2026-10").percent, 50);
});
test("rateios não multiplicam a quantidade de lançamentos", () => {
  const r = build(
    data(
      [part("2026-01-10", 60, { id: 1 }), part("2026-01-10", 40, { id: 1 })],
      "2026-01-01",
      "2026-01-31",
    ),
  );
  assert.equal(r.months[0].value, 100);
  assert.equal(r.months[0].entries, 1);
  assert.equal(r.months[0].selectedAllocations, 2);
});
test("IDs e chaves são qualificados por empresa na consolidação", () => {
  const a = part("2026-01-10", 100, { id: 1, chave: "x" });
  const d = data(
    [a, { ...a, empresaId: 2, valor: 200, liquido: 200 }],
    "2026-01-01",
    "2026-01-31",
  );
  d.empresas.push({ id: 2, nome: "Outra empresa" });
  const r = build(d);
  assert.equal(r.months[0].value, 300);
  assert.equal(r.months[0].entries, 2);
});
test("líquido ausente não vira zero nem média parcial aparentemente completa", () => {
  const r = build(
    data([
      part("2026-01-10", 100),
      part("2026-01-11", 100, { liquido: null }),
      part("2026-02-10", 200),
    ]),
    {},
    "LIQUIDO",
  );
  assert.equal(r.months[0].value, null);
  assert.equal(r.months[0].missingValues, 1);
  assert.equal(r.averageClosed, 200);
  assert.equal(r.eligibleCount, 1);
});
test("líquido fora da seleção não bloqueia valores selecionados disponíveis", () => {
  const r = build(
    data(
      [
        part("2026-01-10", 100),
        part("2026-01-11", 10, { liquido: null, operacional: false }),
      ],
      "2026-01-01",
      "2026-01-31",
    ),
    {},
    "LIQUIDO",
  );
  assert.equal(r.averageClosed, 100);
});
test("competência não inventa líquido; extrato não exige principal", () => {
  const rows = [part("2026-01-10", 100, { principal: null, liquido: null })];
  const d = data(rows, "2026-01-01", "2026-01-31", "2026-04-01", "COMPETENCIA");
  assert.equal(build(d).averageClosed, 100);
  assert.throws(() => build(d, {}, "LIQUIDO"));
  assert.equal(
    build(data(rows, "2026-01-01", "2026-01-31", "2026-04-01", "BAIXA_EXTRATO"))
      .averageClosed,
    100,
  );
});
test("troca de ano compara janeiro com dezembro adjacente", () => {
  const r = build(
    data(
      [part("2025-12-10", 100), part("2026-01-10", 150)],
      "2025-12-01",
      "2026-01-31",
    ),
  );
  assert.equal(h.revenueMonthChange(r, "2026-01").previous, "2025-12");
  assert.equal(h.revenueMonthChange(r, "2026-01").percent, 50);
});
test("mês anterior fora do intervalo não é inventado", () => {
  const r = build(data([part("2026-01-10", 100)], "2026-01-01", "2026-01-31"));
  assert.equal(h.revenueMonthChange(r, "2026-01").percent, null);
  assert.match(h.revenueMonthChange(r, "2026-01").reason, /fora do intervalo/);
});
test("empates são preservados sem escolher um vencedor arbitrário", () => {
  const r = build(data([part("2026-01-10", 100), part("2026-02-10", 100)]));
  assert.equal(r.best.months.length, 2);
  assert.equal(r.worst.months.length, 2);
});
test("base inteira sem registros não produz média zero", () => {
  const r = build(data([]));
  assert.equal(r.averageClosed, null);
  assert.equal(r.best, null);
  assert.equal(r.worst, null);
  assert.ok(r.months.every((m) => m.value === null));
});
test("centavos são conservados e a média só é arredondada na exibição", () => {
  const r = build(
    data([
      part("2026-01-10", 0.1),
      part("2026-01-11", 0.2),
      part("2026-02-10", 0.2),
    ]),
  );
  assert.equal(r.months[0].value, 0.3);
  assert.equal(r.averageClosed, 0.25);
});
test("rateio duplicado, empresa fora do escopo e registro fora do intervalo são rejeitados", () => {
  const p = part("2026-01-10", 100);
  assert.throws(() => build(data([p, p])));
  assert.throws(() =>
    build(data([part("2026-01-10", 100, { empresaId: 999 })])),
  );
  assert.throws(() => build(data([part("2025-12-31", 100)])));
});
test("datas inválidas e intervalo invertido são rejeitados", () => {
  assert.throws(() => build(data([], "2026-02-30", "2026-03-31")));
  assert.throws(() => build(data([], "2026-03-01", "2026-01-01")));
  assert.throws(() => build(data([part("2026-02-30", 100)])));
});
test("valores inválidos e somas além da precisão são rejeitados", () => {
  assert.throws(() => build(data([part("2026-01-10", Infinity)])));
  assert.throws(() =>
    build(
      data([
        part("2026-01-10", 90000000000000),
        part("2026-01-11", 90000000000000),
      ]),
    ),
  );
});
test("diferença além da precisão fica indisponível sem quebrar o relatório", () => {
  const r = build(
    data([
      part("2026-01-10", -90000000000000),
      part("2026-02-10", 90000000000000),
    ]),
  );
  assert.equal(h.revenueMonthChange(r, "2026-02").delta, null);
  assert.match(h.revenueMonthChange(r, "2026-02").reason, /precisão/);
});
test("intervalo muito longo é limitado e o último ano ISO não gera laço", () => {
  assert.throws(() =>
    build(data([], "1000-01-01", "1400-12-31", "2026-04-01")),
  );
  assert.equal(
    build(data([], "9999-12-01", "9999-12-31", "2026-04-01")).months.length,
    1,
  );
});
test("a função não altera os registros e filtros originais", () => {
  const d = demo(),
    before = JSON.stringify(d),
    selection = { groups: ["SERVICOS"] };
  build(d, selection);
  assert.equal(JSON.stringify(d), before);
  assert.equal(selection.groups.length, 1);
});
test("CSV inclui meses sem dados, critérios e variação sem trocar nulo por zero", () => {
  const r = build(data([part("2026-01-10", 100), part("2026-03-10", 300)]));
  const csv = h.revenueMonthlyComparisonCsv(r, {
    criterion: "Baixa API",
    companies: "Empresa Exemplo (#7)",
    situation: "Todas",
    basis: "Principal",
    groups: "Todos",
    categories: "Todas",
  });
  const header = csv[0];
  assert.equal(csv.length, 4);
  assert.equal(
    csv[2][header.indexOf("Valor disponível selecionado")],
    "Indisponível",
  );
  assert.equal(csv[2][header.indexOf("Usado na média/melhor/menor")], "Não");
  assert.equal(csv[3][header.indexOf("Variação %")], "Indisponível");
  assert.match(csv[1][header.indexOf("Cobertura")], /Não confirmada/);
});

test("consolidado não usa mês sem registros de alguma empresa", () => {
  const d = data([
    part("2026-01-10", 100),
    part("2026-02-10", 200),
    part("2026-02-11", 100, { empresaId: 2 }),
  ]);
  d.empresas.push({ id: 2, nome: "Outra empresa" });
  const r = build(d);
  assert.equal(r.months[0].value, 100);
  assert.equal(r.months[0].eligible, false);
  assert.equal(r.months[0].sourceCompanies, 1);
  assert.equal(r.months[0].companiesWithoutRecords[0], 2);
  assert.equal(r.averageClosed, 300);
  assert.equal(r.eligibleCount, 1);
  assert.equal(h.revenueMonthChange(r, "2026-02").percent, null);
});
test("mudança da composição de empresas não produz crescimento aparente", () => {
  const d = data([
    part("2026-01-10", 100),
    part("2026-02-10", 200, { empresaId: 2 }),
  ]);
  d.empresas.push({ id: 2, nome: "Outra empresa" });
  const r = build(d);
  assert.equal(r.averageClosed, null);
  assert.equal(r.best, null);
  assert.equal(h.revenueMonthChange(r, "2026-02").percent, null);
});
test("CSV identifica escopo e empresas sem registros", () => {
  const d = data([part("2026-01-10", 100)], "2026-01-01", "2026-01-31");
  d.empresas.push({ id: 2, nome: "Outra empresa" });
  const r = build(d);
  const csv = h.revenueMonthlyComparisonCsv(r, {
    criterion: "Baixa API",
    companies: "Empresa Exemplo (#7) | Outra empresa (#2)",
    situation: "Todas",
    basis: "Principal",
    groups: "Todos",
    categories: "Todas",
  });
  assert.equal(csv[1][csv[0].indexOf("Empresas com registros")], "1/2");
  assert.equal(csv[1][csv[0].indexOf("Empresas sem registros (IDs)")], "2");
  assert.match(csv[1][csv[0].indexOf("Empresas no escopo")], /Outra empresa/);
});

const React = require(path.join(base, "node_modules/react"));
const server = require(path.join(base, "node_modules/react-dom/server"));
const Component = load("components/RevenueMonthlyComparison.tsx", {
  react: React,
  "react/jsx-runtime": require(
    path.join(base, "node_modules/react/jsx-runtime"),
  ),
  "../services/revenueMonthlyComparison": h,
  "../services/revenueAnalysisService": {
    revenueGroups: {
      SERVICOS: "Serviços",
      PRODUTOS: "Produtos",
      OUTRAS: "Outras receitas",
      NAO_CLASSIFICADA: "A classificar",
    },
  },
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
      throw new Error("Não deve exportar durante a renderização.");
    },
  },
}).default;
const render = (d, selection = {}) =>
  server.renderToString(React.createElement(Component, { data: d, selection }));
test("componente exibe indicadores e alerta de cobertura sem requisições", () => {
  const html = render(demo());
  assert.match(html, /Comparativos mensais/);
  assert.match(html, /Melhor mês/);
  assert.match(html, /não confirma a cobertura mensal/);
  assert.match(html, /CSV dos meses/);
  assert.match(html, /Mês em andamento/);
});
test("componente sem registros e com entrada inválida apresenta estado explícito", () => {
  assert.match(render(data([])), /Sem registros na base disponível/);
  assert.match(render(data([part("2026-01-10", Infinity)])), /role="alert"/);
});
if (process.env.FINVISTA_PREVIEW_DIR) {
  const out = path.resolve(process.env.FINVISTA_PREVIEW_DIR);
  fs.mkdirSync(out, { recursive: true });
  const css =
    fs.readFileSync(path.join(base, "src/styles/revenues.css"), "utf8") +
    fs.readFileSync(
      path.join(base, "src/styles/revenue-monthly-comparison.css"),
      "utf8",
    );
  const html = render(
    data(
      [
        part("2026-08-10", 10000),
        part("2026-09-10", 15000),
        part("2026-11-10", 12000),
        part("2026-12-10", 500),
      ],
      "2026-08-01",
      "2026-12-31",
      "2026-12-12",
    ),
  );
  for (const theme of ["light", "dark"])
    fs.writeFileSync(
      path.join(out, `mensais-${theme}.html`),
      `<!doctype html><html lang="pt-BR" data-fv-theme="${theme}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Teste — Comparativos mensais</title><style>body{font-family:Arial,sans-serif;margin:0;padding:24px;background:${theme === "dark" ? "#0b1724" : "#f6f4ef"}}${css}</style><main class="rev-page">${html}</main></html>`,
    );
}
