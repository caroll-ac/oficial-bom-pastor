-- Histórico de vínculos entre catequizando e turma.
-- Aditiva: cria 2 tabelas, índices, constraints e triggers; faz backfill LEGADO. Não altera nem apaga dados existentes
-- e não altera colunas de tabelas existentes. `catequizando.turma_id` continua sendo o vínculo ATUAL.
-- Aplicar junto com o deploy do código que grava os vínculos (sem ele, mudar turma passa a falhar no commit).

-- 1) Tabelas ---------------------------------------------------------------------------------------------------------
CREATE TABLE "catequizando_turma_vinculo" (
    "id" BIGSERIAL NOT NULL,
    "catequizando_id" BIGINT NOT NULL,
    "turma_id" BIGINT NOT NULL,
    "inicio_em" TIMESTAMP(3),
    "fim_em" TIMESTAMP(3),
    "origem" VARCHAR(20) NOT NULL,
    "encerramento" VARCHAR(20),
    "motivo" TEXT,
    "usuario_inicio_id" BIGINT,
    "usuario_fim_id" BIGINT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "catequizando_turma_vinculo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fk_vinculo_catequizando" FOREIGN KEY ("catequizando_id") REFERENCES "catequizando"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "fk_vinculo_turma" FOREIGN KEY ("turma_id") REFERENCES "turma"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "fk_vinculo_usuario_inicio" FOREIGN KEY ("usuario_inicio_id") REFERENCES "usuario"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "fk_vinculo_usuario_fim" FOREIGN KEY ("usuario_fim_id") REFERENCES "usuario"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "ck_vinculo_origem" CHECK ("origem" IN ('ATRIBUICAO', 'REMANEJAMENTO', 'CORRECAO_ETAPA', 'MATRICULA', 'LEGADO')),
    CONSTRAINT "ck_vinculo_encerramento" CHECK ("encerramento" IS NULL OR "encerramento" IN ('REMANEJAMENTO', 'DESVINCULO', 'CORRECAO_ETAPA')),
    -- vínculo aberto <=> sem encerramento
    CONSTRAINT "ck_vinculo_aberto_sem_encerramento" CHECK (("fim_em" IS NULL) = ("encerramento" IS NULL)),
    CONSTRAINT "ck_vinculo_periodo" CHECK ("inicio_em" IS NULL OR "fim_em" IS NULL OR "fim_em" >= "inicio_em"),
    -- LEGADO: entrada desconhecida (sem data nem usuário); as demais origens sempre têm data e usuário
    CONSTRAINT "ck_vinculo_legado_inicio" CHECK (("origem" = 'LEGADO') = ("inicio_em" IS NULL)),
    CONSTRAINT "ck_vinculo_usuario_inicio" CHECK (("origem" = 'LEGADO' AND "usuario_inicio_id" IS NULL) OR ("origem" <> 'LEGADO' AND "usuario_inicio_id" IS NOT NULL)),
    CONSTRAINT "ck_vinculo_usuario_fim" CHECK ("fim_em" IS NULL OR "usuario_fim_id" IS NOT NULL),
    CONSTRAINT "ck_vinculo_desvinculo_motivo" CHECK ("encerramento" IS DISTINCT FROM 'DESVINCULO' OR btrim(coalesce("motivo", '')) <> '')
);

CREATE TABLE "historico_vinculos_marco" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "marco_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "historico_vinculos_marco_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "historico_vinculos_marco_singleton" CHECK ("id" = 1)
);

-- 2) Índices ---------------------------------------------------------------------------------------------------------
CREATE INDEX "idx_vinculo_turma_periodo" ON "catequizando_turma_vinculo"("turma_id", "inicio_em", "fim_em");
CREATE INDEX "idx_vinculo_catequizando_inicio" ON "catequizando_turma_vinculo"("catequizando_id", "inicio_em");
-- Um único vínculo aberto por catequizando (índice parcial: não é modelado no schema.prisma).
CREATE UNIQUE INDEX "uk_vinculo_aberto_por_catequizando" ON "catequizando_turma_vinculo"("catequizando_id") WHERE "fim_em" IS NULL;

-- 3) Marco T0 (relógio do PostgreSQL, em UTC como os demais DateTime do Prisma) e backfill --------------------------------
-- Idempotentes: T0 nunca é regravado; só ganha linha LEGADO quem tem turma e ainda não tem vínculo aberto.
-- Nenhuma data de entrada é inventada (inicio_em fica nulo) e nenhuma decisão histórica é convertida.
INSERT INTO "historico_vinculos_marco" ("id", "marco_em")
VALUES (1, (now() AT TIME ZONE 'UTC'))
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "catequizando_turma_vinculo" ("catequizando_id", "turma_id", "inicio_em", "origem", "criado_em")
SELECT c."id", c."turma_id", NULL, 'LEGADO', (SELECT m."marco_em" FROM "historico_vinculos_marco" m WHERE m."id" = 1)
FROM "catequizando" c
WHERE c."turma_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "catequizando_turma_vinculo" v WHERE v."catequizando_id" = c."id" AND v."fim_em" IS NULL
  );

-- 4) Triggers de integridade (criados depois do backfill) ------------------------------------------------------------
-- Mensagens iniciam com VINCULO_TURMA_INCONSISTENTE e usam SQLSTATE CT001: o backend as traduz para HTTP 409.

-- 4.1) Inserção: sempre aberta, nunca LEGADO, sem sobreposição com períodos anteriores (sem movimento retroativo).
CREATE FUNCTION "vinculo_turma_antes_inserir"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."origem" = 'LEGADO' THEN
    RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: vínculos legados só são criados pela migração inicial.' USING ERRCODE = 'CT001';
  END IF;
  IF NEW."fim_em" IS NOT NULL THEN
    RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: um vínculo novo deve nascer aberto; o encerramento é um passo separado.' USING ERRCODE = 'CT001';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "catequizando_turma_vinculo" v
    WHERE v."catequizando_id" = NEW."catequizando_id" AND (v."fim_em" IS NULL OR v."fim_em" > NEW."inicio_em")
  ) THEN
    RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: o catequizando já possui vínculo aberto ou o novo período se sobrepõe ao histórico. Encerre o vínculo atual antes.' USING ERRCODE = 'CT001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "trg_vinculo_turma_antes_inserir" BEFORE INSERT ON "catequizando_turma_vinculo"
  FOR EACH ROW EXECUTE FUNCTION "vinculo_turma_antes_inserir"();

-- 4.2) Atualização: só é permitido ENCERRAR um vínculo aberto (preencher fim, encerramento, motivo e usuário do fim).
CREATE FUNCTION "vinculo_turma_antes_atualizar"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."fim_em" IS NOT NULL THEN
    RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: vínculo já encerrado não pode ser alterado.' USING ERRCODE = 'CT001';
  END IF;
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."catequizando_id" IS DISTINCT FROM OLD."catequizando_id"
     OR NEW."turma_id" IS DISTINCT FROM OLD."turma_id"
     OR NEW."inicio_em" IS DISTINCT FROM OLD."inicio_em"
     OR NEW."origem" IS DISTINCT FROM OLD."origem"
     OR NEW."usuario_inicio_id" IS DISTINCT FROM OLD."usuario_inicio_id"
     OR NEW."criado_em" IS DISTINCT FROM OLD."criado_em" THEN
    RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: o histórico de vínculos só pode ser encerrado, nunca reescrito.' USING ERRCODE = 'CT001';
  END IF;
  IF NEW."fim_em" IS NULL THEN
    RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: o vínculo aberto só pode ser alterado para encerrá-lo.' USING ERRCODE = 'CT001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "trg_vinculo_turma_antes_atualizar" BEFORE UPDATE ON "catequizando_turma_vinculo"
  FOR EACH ROW EXECUTE FUNCTION "vinculo_turma_antes_atualizar"();

-- 4.3) Histórico e marco T0 nunca são apagados nem reescritos.
CREATE FUNCTION "vinculo_turma_proibir_remocao"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: o histórico de vínculos não pode ser apagado.' USING ERRCODE = 'CT001';
END $$;
CREATE TRIGGER "trg_vinculo_turma_proibir_delete" BEFORE DELETE ON "catequizando_turma_vinculo"
  FOR EACH ROW EXECUTE FUNCTION "vinculo_turma_proibir_remocao"();
CREATE TRIGGER "trg_vinculo_turma_proibir_truncate" BEFORE TRUNCATE ON "catequizando_turma_vinculo"
  FOR EACH STATEMENT EXECUTE FUNCTION "vinculo_turma_proibir_remocao"();

CREATE FUNCTION "historico_vinculos_marco_imutavel"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: o marco T0 do histórico é imutável.' USING ERRCODE = 'CT001';
END $$;
CREATE TRIGGER "trg_historico_vinculos_marco_imutavel" BEFORE UPDATE OR DELETE ON "historico_vinculos_marco"
  FOR EACH ROW EXECUTE FUNCTION "historico_vinculos_marco_imutavel"();

-- 4.4) Consistência: ao final de cada transação, catequizando.turma_id deve ser igual à turma do único vínculo aberto
-- (ambos nulos quando não há vínculo aberto). Constraint triggers DEFERRABLE INITIALLY DEFERRED: dentro da transação
-- pode-se encerrar um vínculo, abrir outro e trocar turma_id em qualquer ordem; só o estado final é validado.
CREATE FUNCTION "vinculo_turma_validar_atual"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_catequizando BIGINT;
  v_atual BIGINT;
  v_aberto BIGINT;
  v_existe BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'catequizando' THEN
    v_catequizando := NEW."id";
  ELSE
    v_catequizando := NEW."catequizando_id";
  END IF;
  SELECT c."turma_id", TRUE INTO v_atual, v_existe FROM "catequizando" c WHERE c."id" = v_catequizando;
  IF v_existe IS NOT TRUE THEN
    RETURN NULL;
  END IF;
  SELECT v."turma_id" INTO v_aberto FROM "catequizando_turma_vinculo" v
    WHERE v."catequizando_id" = v_catequizando AND v."fim_em" IS NULL;
  IF v_atual IS DISTINCT FROM v_aberto THEN
    RAISE EXCEPTION 'VINCULO_TURMA_INCONSISTENTE: a turma atual do catequizando % (%) não corresponde ao seu vínculo histórico aberto (%). A mudança de turma deve ser feita pelas operações do sistema, que registram o histórico.',
      v_catequizando, coalesce(v_atual::text, 'sem turma'), coalesce(v_aberto::text, 'nenhum') USING ERRCODE = 'CT001';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "ctrg_catequizando_turma_atual" AFTER INSERT OR UPDATE OF "turma_id" ON "catequizando"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "vinculo_turma_validar_atual"();
CREATE CONSTRAINT TRIGGER "ctrg_vinculo_turma_atual" AFTER INSERT OR UPDATE ON "catequizando_turma_vinculo"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "vinculo_turma_validar_atual"();
