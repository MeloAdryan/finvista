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
const h = load("services/revenueAbc.ts");
let serial = 0;
const part = (category, value, props = {}) => {
  const id = ++serial;
  return {
    empresaId: 7,
    empresa: "Empresa Exemplo",
    id,
    movimento: `baixa-${id}`,
    chave: `rateio-${id}`,
    data: "2026-11-10",
    descricao: "Recebimento financeiro",
    documento: null,
    categoria: category,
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
const data = (parts, criterion = "BAIXA") => ({
  partes: parts,
  intervalo: { inicio: "2026-01-01", fim: "2026-12-31" },
  hoje: "2026-12-13",
  filtro: { criterio: criterion, periodo: "PERSONALIZADO", situacao: "TODAS" },
  empresas: [{ id: 7, nome: "Empresa Exemplo" }],
});
const build = (parts, selection = {}, basis = "CRITERIO") =>
  h.buildRevenueAbc(data(parts), selection, basis);
const context = {
  criterion: "Baixa API",
  start: "2026-01-01",
  end: "2026-12-31",
  companies: "Empresa Exemplo (#7)",
  situation: "Todas",
  basis: "Principal",
  groups: "Todos",
  categories: "Todas",
};
const valueRows = (values) =>
  values.map((value, index) =>
    part(`Categoria ${String(index + 1).padStart(2, "0")}`, value),
  );

test("ABC fecha em 80/15/5 com os cortes exatos", () => {
  const r = build(valueRows([600, 200, 150, 50]));
  assert.equal(r.total, 1000);
  assert.equal(r.positiveBase, 1000);
  assert.equal(r.classes.map((c) => c.amount).join(","), "800,150,50");
  assert.equal(r.rows.map((c) => c.abcClass).join(","), "A,A,B,C");
  assert.equal(r.rows.at(-1).cumulative, 100);
});
test("classe A inclui o item que cruza 80 por cento", () => {
  const r = build(valueRows([60, 25, 10, 5]));
  assert.equal(r.classes[0].amount, 85);
  assert.equal(r.rows[1].abcClass, "A");
});
test("classe B inclui o item que cruza 95 por cento", () => {
  const r = build(valueRows([81, 15, 4]));
  assert.equal(r.classes[0].amount, 81);
  assert.equal(r.classes[1].amount, 15);
  assert.equal(r.rows[1].abcClass, "B");
  assert.equal(r.rows[2].abcClass, "C");
});
test("empates não são separados por fronteira de classe", () => {
  const r = build(valueRows([70, 10, 10, 5, 5]));
  assert.equal(r.classes[0].amount, 90);
  assert.equal(r.classes[1].amount, 10);
  assert.equal(r.classes[2].count, 0);
  assert.equal(r.rows[1].position, r.rows[2].position);
  assert.equal(r.rows[3].abcClass, r.rows[4].abcClass);
});
test("todos empatados podem deixar B e C vazias", () => {
  const r = build(valueRows([100, 100, 100, 100, 100, 100]));
  assert.equal(r.classes[0].share, 100);
  assert.equal(r.classes[1].count, 0);
  assert.equal(r.classes[2].count, 0);
});
test("concentração usa exatamente cinco e identifica empate no corte", () => {
  const r = build(valueRows([100, 100, 100, 100, 100, 100]));
  assert.equal(r.topFive.count, 5);
  assert.equal(r.topFive.amount, 500);
  assert.ok(Math.abs(r.topFive.share - (500 / 600) * 100) < 1e-10);
  assert.equal(r.topFive.cutoffTie, true);
});
test("com menos de cinco categorias usa somente as existentes", () => {
  const r = build(valueRows([80, 20]));
  assert.equal(r.topFive.count, 2);
  assert.equal(r.topFive.share, 100);
});
test("cinco maiores e classes compartilham a base positiva inteira", () => {
  const r = build(valueRows([600, 200, 100, 50, 30, 20]));
  assert.equal(r.topFive.amount, 980);
  assert.equal(r.topFive.share, 98);
  assert.equal(
    r.classes.reduce((s, c) => s + c.amount, 0),
    1000,
  );
});
test("saldo da categoria inclui suas devoluções sem inflar a base", () => {
  const r = build([
    part("Consultas", 100),
    part("Consultas", -20),
    part("Outras", 20),
  ]);
  assert.equal(r.positiveBase, 100);
  assert.equal(r.rows.find((row) => row.category === "Consultas").amount, 80);
  assert.equal(r.rows.find((row) => row.category === "Consultas").share, 80);
});
test("categoria negativa reduz o total, mas não o denominador da ABC", () => {
  const r = build([part("Consultas", 100), part("Devoluções", -50)]);
  assert.equal(r.total, 50);
  assert.equal(r.positiveBase, 100);
  assert.equal(r.negativeTotal, -50);
  assert.equal(r.topFive.share, 100);
  assert.equal(r.rows.find((row) => row.amount < 0).abcClass, null);
});
test("total assinado zero não cria divisão por zero na base positiva", () => {
  const r = build([part("Consultas", 100), part("Devoluções", -100)]);
  assert.equal(r.total, 0);
  assert.equal(r.positiveBase, 100);
  assert.equal(r.topFive.share, 100);
});
test("somente zeros e negativos não recebem classes ou porcentagens", () => {
  const r = build([part("Zero", 0), part("Devolução", -20)]);
  assert.equal(r.status, "SEM_BASE_POSITIVA");
  assert.equal(r.total, -20);
  assert.equal(r.topFive.share, null);
  assert.ok(
    r.rows.every((row) => row.abcClass === null && row.position === null),
  );
});
test("sem registros não presume receita zero", () => {
  const r = build([]);
  assert.equal(r.status, "SEM_REGISTROS");
  assert.equal(r.total, null);
  assert.equal(r.positiveBase, null);
  assert.equal(r.topFive.share, null);
});
test("seleção vazia numa base com registros representa zero registrado", () => {
  const r = build(valueRows([100]), { groups: [] });
  assert.equal(r.status, "SEM_BASE_POSITIVA");
  assert.equal(r.total, 0);
  assert.equal(r.rows.length, 0);
});
test("filtros de grupo e categoria usam interseção", () => {
  const rows = [
    part("Consultas", 100),
    part("Produtos", 200, { grupo: "PRODUTOS" }),
  ];
  assert.equal(
    build(rows, { groups: ["SERVICOS"], categories: ["Produtos"] }).total,
    0,
  );
  assert.equal(build(rows, { groups: ["PRODUTOS"] }).total, 200);
});
test("somente elegibilidade do servidor decide a receita operacional", () => {
  const r = build([
    part("Aplicação de medicamento", 100),
    part("Empréstimo", 500, { operacional: false }),
  ]);
  assert.equal(r.total, 100);
  assert.equal(r.rows.length, 1);
});
test("a classificar continua no ranking e nas classes", () => {
  const r = build([part("Nova categoria", 100, { grupo: "NAO_CLASSIFICADA" })]);
  assert.equal(r.rows[0].group, "NAO_CLASSIFICADA");
  assert.equal(r.rows[0].abcClass, "A");
});
test("maiúsculas e espaços são reunidos na mesma empresa", () => {
  const r = build([
    part("  Consulta  Especial ", 50),
    part("consulta especial", 50),
  ]);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].amount, 100);
});
test("diferenças de acento não são fundidas", () => {
  const r = build([part("Cafe", 50), part("Café", 50)]);
  assert.equal(r.rows.length, 2);
});
test("categorias homônimas em empresas diferentes ficam separadas", () => {
  const a = part("Consultas", 100, { id: 1, chave: "x" }),
    b = { ...a, empresaId: 2, valor: 200, liquido: 200, grupo: "PRODUTOS" };
  const d = data([a, b]);
  d.empresas.push({ id: 2, nome: "Outra empresa" });
  const r = h.buildRevenueAbc(d);
  assert.equal(r.rows.length, 2);
  assert.equal(r.total, 300);
  assert.equal(r.selectedEntries, 2);
});
test("grupos conflitantes na mesma categoria são rejeitados", () => {
  const rows = [
    part("Consultas", 100),
    part("consultas", 50, { grupo: "PRODUTOS" }),
  ];
  assert.throws(() => build(rows));
  assert.throws(() => build(rows, { groups: ["SERVICOS"] }));
});
test("rateios não multiplicam principal ou contagem de lançamentos", () => {
  const r = build([
    part("Consultas", 60, { id: 1, principal: 1000 }),
    part("Consultas", 40, { id: 1, principal: 1000 }),
  ]);
  assert.equal(r.total, 100);
  assert.equal(r.rows[0].entries, 1);
  assert.equal(r.rows[0].allocations, 2);
});
test("pagamentos parciais preservam datas e somam apenas suas parcelas", () => {
  const r = build([
    part("Consultas", 400, { id: 1, data: "2026-09-10", principal: 1000 }),
    part("Consultas", 600, { id: 1, data: "2026-10-10", principal: 1000 }),
  ]);
  assert.equal(r.total, 1000);
  assert.equal(r.rows[0].entries, 1);
  assert.equal(
    r.rows[0].parts.map((p) => p.data).join(","),
    "2026-09-10,2026-10-10",
  );
});
test("líquido inclui ajustes atribuídos uma única vez", () => {
  const r = build(
    [
      part("Consultas", 600, {
        id: 1,
        principal: 1000,
        liquido: 588,
        ajuste: -12,
      }),
      part("Consultas", 400, {
        id: 1,
        principal: 1000,
        liquido: 392,
        ajuste: -8,
      }),
    ],
    {},
    "LIQUIDO",
  );
  assert.equal(r.total, 980);
  assert.equal(r.rows[0].amount, 980);
});
test("valor ausente impede classificar o restante como ranking completo", () => {
  const r = build(
    [part("Consultas", 100), part("Outra", 200, { liquido: null })],
    {},
    "LIQUIDO",
  );
  assert.equal(r.status, "INCOMPLETA");
  assert.equal(r.total, null);
  assert.equal(r.positiveBase, null);
  assert.equal(r.topFive.share, null);
  assert.ok(
    r.rows.every((row) => row.position === null && row.abcClass === null),
  );
  assert.equal(r.rows.find((row) => row.category === "Consultas").amount, 100);
});
test("líquido ausente fora da seleção não bloqueia a base selecionada", () => {
  const rows = [
    part("Consultas", 100),
    part("Produtos", 200, { grupo: "PRODUTOS", liquido: null }),
    part("Empréstimo", 500, { operacional: false, liquido: null }),
  ];
  const r = build(rows, { groups: ["SERVICOS"] }, "LIQUIDO");
  assert.equal(r.status, "DISPONIVEL");
  assert.equal(r.total, 100);
});
test("competência não inventa líquido e extrato não exige principal", () => {
  const rows = [part("Consultas", 100, { principal: null })];
  assert.throws(() =>
    h.buildRevenueAbc(data(rows, "COMPETENCIA"), {}, "LIQUIDO"),
  );
  assert.equal(h.buildRevenueAbc(data(rows, "BAIXA_EXTRATO")).total, 100);
});
test("ordem de entrada não altera empate, posições e classes", () => {
  const rows = valueRows([50, 50, 50, 50, 50, 50]);
  const a = build(rows),
    b = build([...rows].reverse());
  assert.equal(
    a.rows.map((row) => row.category).join(","),
    b.rows.map((row) => row.category).join(","),
  );
  assert.equal(
    a.rows.map((row) => row.abcClass).join(","),
    b.rows.map((row) => row.abcClass).join(","),
  );
});
test("percentual arredondado não decide a fronteira de 80 ou 95", () => {
  const r = build(valueRows([7999.99, 1500, 500.01]));
  assert.equal(r.rows[1].abcClass, "A");
  assert.equal(r.rows[2].abcClass, "B");
});
test("centavos e acumulado são conservados", () => {
  const r = build([
    part("Consultas", 0.1),
    part("Consultas", 0.2),
    part("Outras", 0.2),
  ]);
  assert.equal(r.total, 0.5);
  assert.equal(r.rows.find((row) => row.category === "Consultas").amount, 0.3);
  assert.equal(r.rows.at(-1).cumulative, 100);
});
test("rateio repetido não é descartado silenciosamente", () => {
  const p = part("Consulta", 10);
  assert.throws(() => build([p, p]));
});
test("empresa fora do escopo é rejeitada", () => {
  assert.throws(() => build([part("Consulta", 10, { empresaId: 999 })]));
});
test("datas inválidas, fora do intervalo e intervalo invertido são rejeitados", () => {
  assert.throws(() => build([part("Consulta", 10, { data: "2026-02-30" })]));
  assert.throws(() => build([part("Consulta", 10, { data: "2025-12-31" })]));
  const d = data([]);
  d.intervalo = { inicio: "2026-12-31", fim: "2026-01-01" };
  assert.throws(() => h.buildRevenueAbc(d));
});
test("valores não finitos e somas além da precisão são rejeitados", () => {
  assert.throws(() => build([part("Consulta", Infinity)]));
  assert.throws(() =>
    build([part("Consulta", 90000000000000), part("Consulta", 90000000000000)]),
  );
});
test("origem inconsistente não vira receita operacional", () => {
  assert.throws(() =>
    build([part("Consulta", 10, { ajusteSemVinculo: true })]),
  );
  assert.throws(() => build([part("Consulta", 10, { grupo: "INVALIDO" })]));
});
test("nomes ausentes de categoria ficam explícitos, sem presumir produto", () => {
  const r = build([part("", 10, { grupo: "NAO_CLASSIFICADA" })]);
  assert.equal(r.rows[0].category, "Sem categoria");
  assert.equal(r.rows[0].group, "NAO_CLASSIFICADA");
});
test("empresa sem registros é sinalizada sem criar categoria fictícia", () => {
  const d = data([part("Consulta", 100)]);
  d.empresas.push({ id: 2, nome: "Outra empresa" });
  const r = h.buildRevenueAbc(d);
  assert.equal(r.missingCompanies[0].id, 2);
  assert.equal(r.rows.length, 1);
  assert.equal(r.total, 100);
});
test("cálculo não modifica os dados e filtros originais", () => {
  const d = data(valueRows([600, 200, 100, 50, 30, 20])),
    before = JSON.stringify(d),
    selection = { groups: ["SERVICOS"] };
  h.buildRevenueAbc(d, selection);
  assert.equal(JSON.stringify(d), before);
  assert.equal(selection.groups.length, 1);
});
test("CSV do ranking preserva todas as linhas e critérios", () => {
  const r = build(valueRows([600, 200, 100, 50, 30, 20, 0, -50]));
  const csv = h.revenueAbcCsv(r, context),
    headers = csv[0];
  assert.equal(csv.length, 9);
  assert.equal(
    csv[1][headers.indexOf("Empresas no escopo")],
    context.companies,
  );
  assert.equal(csv.at(-1)[headers.indexOf("Valor selecionado")], "-50,00");
  assert.equal(csv.at(-1)[headers.indexOf("Classe")], "Sem classe");
});
test("CSV do detalhe usa rateios e conserva documentos sem inferir item", () => {
  const r = build([
    part("Consulta", 60, {
      id: 1,
      principal: 1000,
      documento: "=1+1",
      liquido: 58,
    }),
    part("Consulta", 40, { id: 1, principal: 1000, liquido: 40 }),
  ]);
  const csv = h.revenueAbcDetailCsv(r.rows[0], context, "LIQUIDO"),
    head = csv[0];
  assert.equal(csv.length, 3);
  assert.equal(csv[1][head.indexOf("Documento")], "=1+1");
  assert.equal(csv[1][head.indexOf("Valor usado no ranking")], "58,00");
  assert.equal(head.includes("Item ID"), false);
});

const React = require(path.join(base, "node_modules/react")),
  server = require(path.join(base, "node_modules/react-dom/server"));
const Component = load("components/RevenueAbc.tsx", {
  react: React,
  "react/jsx-runtime": require(
    path.join(base, "node_modules/react/jsx-runtime"),
  ),
  recharts: require(path.join(base, "node_modules/recharts")),
  "../services/revenueAbc": h,
  "../services/financialViewService": {
    criterionNames: {
      BAIXA: "Baixa API",
      COMPETENCIA: "Competência",
      VENCIMENTO: "Vencimento",
      BAIXA_EXTRATO: "Baixa extrato",
    },
  },
  "../services/dashboardAnalysisService": {
    exportarCSV: () => {
      throw new Error("Não deve exportar durante a renderização.");
    },
  },
}).default;
const render = (d) =>
  server.renderToString(
    React.createElement(Component, { data: d, selection: {} }),
  );
test("componente informa nível categoria, classes e acesso aos lançamentos", () => {
  const html = render(data(valueRows([600, 200, 100, 50, 30, 20]))).replace(
    /<!--.*?-->/gu,
    "",
  );
  assert.match(html, /Ranking e curva ABC/);
  assert.match(html, /API atual não informa IDs/);
  assert.match(html, /Participação das cinco maiores/);
  assert.match(html, /Ver lançamentos/);
  assert.match(html, /Classe A/);
});
test("componente sem registros ou com origem inválida não inventa ranking", () => {
  assert.match(render(data([])), /Sem registros de receita neste recorte/);
  assert.match(render(data([part("Consulta", Infinity)])), /role="alert"/);
});
