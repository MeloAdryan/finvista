-- Executar primeiro somente no banco LOCAL. Idempotente; nao altera dados financeiros.
BEGIN;
ALTER TABLE clientes ADD COLUMN IF NOT EXISTS plano varchar(20) DEFAULT 'PREMIUM';
UPDATE clientes SET plano='PREMIUM' WHERE plano IS NULL;
ALTER TABLE clientes ALTER COLUMN plano SET DEFAULT 'PREMIUM';
ALTER TABLE clientes ALTER COLUMN plano SET NOT NULL;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ck_clientes_plano_v24' AND conrelid='clientes'::regclass) THEN
        ALTER TABLE clientes ADD CONSTRAINT ck_clientes_plano_v24 CHECK (plano IN ('ESSENCIAL','PREMIUM'));
    END IF;
END $$;
COMMIT;
