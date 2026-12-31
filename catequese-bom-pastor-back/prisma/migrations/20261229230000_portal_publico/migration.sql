-- Migration aditiva do Portal Público: cria SOMENTE tipos e tabelas novos.
-- Não altera, remove nem move dados de nenhuma tabela existente (só referencia usuario/etapa_catequetica por FK).

CREATE TYPE "StatusPagamentoPortal" AS ENUM ('CRIADO', 'PENDENTE', 'APROVADO', 'REJEITADO', 'CANCELADO', 'REEMBOLSADO');
CREATE TYPE "CategoriaAlbum" AS ENUM ('CELEBRACOES', 'ENCONTROS_ESPECIAIS', 'EVENTOS_COMUNITARIOS', 'ATIVIDADES_CATEQUETICAS');
CREATE TYPE "StatusPublicacao" AS ENUM ('RASCUNHO', 'PUBLICADO');
CREATE TYPE "AutorizacaoImagem" AS ENUM ('NAO_INFORMADA', 'SEM_PESSOAS_IDENTIFICAVEIS', 'ADULTOS_AUTORIZADOS', 'MENORES_AUTORIZADOS_RESPONSAVEIS');

CREATE TABLE "matricula_periodo" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "ativo" BOOLEAN NOT NULL DEFAULT false,
    "data_abertura" TIMESTAMP(3),
    "data_encerramento" TIMESTAMP(3),
    "orientacoes" TEXT,
    "mensagem_encerramento" TEXT,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_por" BIGINT,
    CONSTRAINT "matricula_periodo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "matricula_periodo_singleton" CHECK ("id" = 1),
    CONSTRAINT "matricula_periodo_datas_check" CHECK ("data_abertura" IS NULL OR "data_encerramento" IS NULL OR "data_encerramento" >= "data_abertura")
);

CREATE TABLE "parceiro" (
    "id" BIGSERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "contato" TEXT,
    "site" TEXT,
    "logo_chave" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "destaque" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "parceiro_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "idx_parceiro_ativo_destaque" ON "parceiro"("ativo", "destaque");

CREATE TABLE "parceiro_credencial_mp" (
    "parceiro_id" BIGINT NOT NULL,
    "mp_user_id" TEXT,
    "access_token_cifrado" TEXT NOT NULL,
    "refresh_token_cifrado" TEXT,
    "public_key" TEXT,
    "expira_em" TIMESTAMP(3),
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "parceiro_credencial_mp_pkey" PRIMARY KEY ("parceiro_id"),
    CONSTRAINT "parceiro_credencial_mp_parceiro_id_fkey" FOREIGN KEY ("parceiro_id") REFERENCES "parceiro"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "produto_parceiro" (
    "id" BIGSERIAL NOT NULL,
    "parceiro_id" BIGINT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "preco_centavos" INTEGER NOT NULL,
    "moeda" TEXT NOT NULL DEFAULT 'BRL',
    "disponivel" BOOLEAN NOT NULL DEFAULT true,
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "produto_parceiro_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "produto_parceiro_preco_check" CHECK ("preco_centavos" > 0),
    CONSTRAINT "produto_parceiro_parceiro_id_fkey" FOREIGN KEY ("parceiro_id") REFERENCES "parceiro"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_produto_parceiro" ON "produto_parceiro"("parceiro_id");
CREATE INDEX "idx_produto_publicado" ON "produto_parceiro"("publicado", "disponivel");

CREATE TABLE "produto_parceiro_imagem" (
    "id" BIGSERIAL NOT NULL,
    "produto_id" BIGINT NOT NULL,
    "chave" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "produto_parceiro_imagem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "produto_parceiro_imagem_produto_id_fkey" FOREIGN KEY ("produto_id") REFERENCES "produto_parceiro"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idx_produto_imagem" ON "produto_parceiro_imagem"("produto_id");

CREATE TABLE "venda_parceiro" (
    "id" BIGSERIAL NOT NULL,
    "produto_id" BIGINT NOT NULL,
    "parceiro_id" BIGINT NOT NULL,
    "comprador_nome" TEXT NOT NULL,
    "comprador_email" TEXT NOT NULL,
    "valor_centavos" INTEGER NOT NULL,
    "moeda" TEXT NOT NULL DEFAULT 'BRL',
    "status" "StatusPagamentoPortal" NOT NULL DEFAULT 'CRIADO',
    "external_reference" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "mp_preference_id" TEXT,
    "mp_payment_id" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aprovado_em" TIMESTAMP(3),
    CONSTRAINT "venda_parceiro_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "venda_parceiro_valor_check" CHECK ("valor_centavos" > 0),
    CONSTRAINT "venda_parceiro_produto_id_fkey" FOREIGN KEY ("produto_id") REFERENCES "produto_parceiro"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "venda_parceiro_parceiro_id_fkey" FOREIGN KEY ("parceiro_id") REFERENCES "parceiro"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "venda_parceiro_external_reference_key" ON "venda_parceiro"("external_reference");
CREATE UNIQUE INDEX "venda_parceiro_idempotency_key_key" ON "venda_parceiro"("idempotency_key");
CREATE UNIQUE INDEX "venda_parceiro_mp_payment_id_key" ON "venda_parceiro"("mp_payment_id");
CREATE INDEX "idx_venda_parceiro_status" ON "venda_parceiro"("parceiro_id", "status");
CREATE INDEX "idx_venda_criado" ON "venda_parceiro"("criado_em");

CREATE TABLE "doacao_configuracao" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "ativa" BOOLEAN NOT NULL DEFAULT false,
    "finalidade" TEXT,
    "recebedor" TEXT,
    "valores_sugeridos" INTEGER[],
    "access_token_cifrado" TEXT,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_por" BIGINT,
    CONSTRAINT "doacao_configuracao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "doacao_configuracao_singleton" CHECK ("id" = 1)
);

CREATE TABLE "doacao" (
    "id" BIGSERIAL NOT NULL,
    "doador_nome" TEXT,
    "doador_email" TEXT,
    "anonima" BOOLEAN NOT NULL DEFAULT false,
    "valor_centavos" INTEGER NOT NULL,
    "moeda" TEXT NOT NULL DEFAULT 'BRL',
    "status" "StatusPagamentoPortal" NOT NULL DEFAULT 'CRIADO',
    "external_reference" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "mp_preference_id" TEXT,
    "mp_payment_id" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aprovado_em" TIMESTAMP(3),
    CONSTRAINT "doacao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "doacao_valor_check" CHECK ("valor_centavos" > 0)
);
CREATE UNIQUE INDEX "doacao_external_reference_key" ON "doacao"("external_reference");
CREATE UNIQUE INDEX "doacao_idempotency_key_key" ON "doacao"("idempotency_key");
CREATE UNIQUE INDEX "doacao_mp_payment_id_key" ON "doacao"("mp_payment_id");
CREATE INDEX "idx_doacao_status" ON "doacao"("status", "criado_em");

CREATE TABLE "pagamento_notificacao" (
    "id" BIGSERIAL NOT NULL,
    "origem" TEXT NOT NULL,
    "mp_payment_id" TEXT NOT NULL,
    "status_mp" TEXT NOT NULL,
    "request_id" TEXT,
    "recebido_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processado_em" TIMESTAMP(3),
    CONSTRAINT "pagamento_notificacao_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "uq_notificacao_pagamento" ON "pagamento_notificacao"("origem", "mp_payment_id", "status_mp");

CREATE TABLE "album_galeria" (
    "id" BIGSERIAL NOT NULL,
    "titulo" TEXT NOT NULL,
    "descricao" TEXT,
    "data_evento" DATE,
    "categoria" "CategoriaAlbum" NOT NULL,
    "status" "StatusPublicacao" NOT NULL DEFAULT 'RASCUNHO',
    "autorizacao_imagem" "AutorizacaoImagem" NOT NULL DEFAULT 'NAO_INFORMADA',
    "autorizacao_obs" TEXT,
    "publicado_em" TIMESTAMP(3),
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "album_galeria_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "album_galeria_publicado_autorizado_check" CHECK ("status" = 'RASCUNHO' OR "autorizacao_imagem" <> 'NAO_INFORMADA')
);
CREATE INDEX "idx_album_status" ON "album_galeria"("status", "data_evento");

CREATE TABLE "foto_album" (
    "id" BIGSERIAL NOT NULL,
    "album_id" BIGINT NOT NULL,
    "chave" TEXT NOT NULL,
    "legenda" TEXT,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "foto_album_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "foto_album_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "album_galeria"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idx_foto_album" ON "foto_album"("album_id", "ordem");

CREATE TABLE "musica_portal" (
    "id" BIGSERIAL NOT NULL,
    "titulo" TEXT NOT NULL,
    "artista" TEXT NOT NULL,
    "tema" TEXT,
    "descricao" TEXT,
    "youtube_id" TEXT NOT NULL,
    "publicada" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "musica_portal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "musica_portal_youtube_id_check" CHECK ("youtube_id" ~ '^[A-Za-z0-9_-]{11}$')
);
CREATE INDEX "idx_musica_publicada" ON "musica_portal"("publicada");

CREATE TABLE "musica_portal_etapa" (
    "musica_id" BIGINT NOT NULL,
    "etapa_id" BIGINT NOT NULL,
    CONSTRAINT "musica_portal_etapa_pkey" PRIMARY KEY ("musica_id", "etapa_id"),
    CONSTRAINT "musica_portal_etapa_musica_id_fkey" FOREIGN KEY ("musica_id") REFERENCES "musica_portal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "musica_portal_etapa_etapa_id_fkey" FOREIGN KEY ("etapa_id") REFERENCES "etapa_catequetica"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idx_musica_etapa" ON "musica_portal_etapa"("etapa_id");
