BEGIN;
CREATE TABLE IF NOT EXISTS receita_centros_config (
    cliente_id BIGINT PRIMARY KEY REFERENCES clientes(id),
    centros_json TEXT NOT NULL,
    alterado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    alterado_por BIGINT,
    versao BIGINT NOT NULL DEFAULT 0
);

INSERT INTO receita_centros_config(cliente_id,centros_json)
SELECT id,'["Receitas de Serviços"]' FROM clientes
WHERE (id=2 AND lower(btrim(nome))='intituto ricker')
   OR (id=7 AND lower(btrim(nome)) IN ('lr clinic ltda','lr clinic ltda.'))
ON CONFLICT(cliente_id) DO NOTHING;
COMMIT;
SELECT c.id,c.nome,r.centros_json,r.versao
FROM receita_centros_config r JOIN clientes c ON c.id=r.cliente_id ORDER BY c.id;
