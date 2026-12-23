-- Migration aditiva: cria somente a tabela de configuração global dos alertas de frequência.
-- Não altera tabelas existentes nem insere linhas: sem a linha id = 1 o sistema usa 75% e 3 registros.
CREATE TABLE "frequencia_configuracao" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "limite_percentual" INTEGER NOT NULL DEFAULT 75,
    "minimo_registros" INTEGER NOT NULL DEFAULT 3,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_por" BIGINT,
    CONSTRAINT "frequencia_configuracao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "frequencia_configuracao_singleton" CHECK ("id" = 1),
    CONSTRAINT "frequencia_configuracao_limite_check" CHECK ("limite_percentual" BETWEEN 1 AND 100),
    CONSTRAINT "frequencia_configuracao_minimo_check" CHECK ("minimo_registros" >= 1),
    CONSTRAINT "frequencia_configuracao_atualizado_por_fkey" FOREIGN KEY ("atualizado_por") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
