CREATE TABLE "renovacao_mensagem" (
    "id" BIGSERIAL NOT NULL,
    "renovacao_id" BIGINT NOT NULL,
    "usuario_id" BIGINT NOT NULL,
    "tipo" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "renovacao_mensagem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "renovacao_mensagem_renovacao_id_fkey" FOREIGN KEY ("renovacao_id") REFERENCES "renovacao"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "renovacao_mensagem_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE NO ACTION ON UPDATE CASCADE
);

CREATE INDEX "renovacao_mensagem_renovacao_id_criado_em_idx" ON "renovacao_mensagem"("renovacao_id", "criado_em");
