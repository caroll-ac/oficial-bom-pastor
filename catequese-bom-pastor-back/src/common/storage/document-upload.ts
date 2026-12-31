import { BadRequestException } from '@nestjs/common';

export type DocumentUpload = { buffer: Buffer; mimetype: string; originalname: string };

const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024;

export function validateDocumentUpload(file: DocumentUpload | undefined): DocumentUpload {
  if (
    !file ||
    !file.buffer?.length ||
    file.buffer.length > MAX_DOCUMENT_SIZE ||
    !ALLOWED_TYPES.includes(file.mimetype) ||
    !file.originalname?.trim()
  ) {
    throw new BadRequestException('Envie um arquivo PDF, JPG, PNG ou WEBP de até 5 MB com nome válido.');
  }
  return file;
}
