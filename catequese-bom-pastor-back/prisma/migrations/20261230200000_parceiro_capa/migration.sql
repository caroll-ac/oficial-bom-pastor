-- Capa própria do parceiro (imagem de banner exibida no cartão e na página do parceiro).
-- Migration aditiva: apenas uma coluna opcional, sem valor padrão e sem alterar dados existentes.
ALTER TABLE "parceiro" ADD COLUMN "capa_chave" TEXT;
