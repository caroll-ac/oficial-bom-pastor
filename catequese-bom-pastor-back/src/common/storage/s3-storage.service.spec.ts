import { InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3StorageService } from './s3-storage.service';

const send = jest.fn();
jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send })),
  CreateBucketCommand: jest.fn(),
  DeleteObjectCommand: jest.fn(),
  GetObjectCommand: jest.fn(),
  HeadBucketCommand: jest.fn(),
  PutObjectCommand: jest.fn(),
}));

const servico = (env: Record<string, string>) =>
  new S3StorageService({ get: (chave: string) => env[chave] } as unknown as ConfigService);

const ambiente = {
  S3_BUCKET: 'bucket-teste',
  S3_ENDPOINT: 'http://localhost:8333',
  S3_ACCESS_KEY_ID: 'chave-secreta-de-teste',
  S3_SECRET_ACCESS_KEY: 'segredo-de-teste',
};

describe('S3StorageService: falhas registradas no log', () => {
  let erro: jest.SpyInstance;

  beforeEach(() => {
    send.mockReset();
    erro = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => erro.mockRestore());

  const mensagens = () => erro.mock.calls.map(([mensagem]) => String(mensagem)).join('\n');

  it('sem S3_BUCKET responde 500 e informa no log que o bucket não está configurado', async () => {
    await expect(
      servico({}).uploadPrivateBufferDocument(Buffer.from('x'), 'image/png', 'matriculas', 'rg'),
    ).rejects.toThrow('S3_BUCKET nao configurado');
    expect(mensagens()).toContain('S3_BUCKET não está configurado');
  });

  it('falha ao criar o bucket registra a causa real e mantém a resposta 500', async () => {
    send
      .mockRejectedValueOnce(new Error('NoSuchBucket'))
      .mockRejectedValueOnce(new Error('connect ECONNREFUSED 127.0.0.1:8333'));
    const promessa = servico(ambiente).uploadPrivateBufferDocument(Buffer.from('x'), 'image/png', 'matriculas', 'rg');
    await expect(promessa).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(promessa).rejects.toThrow('Falha ao preparar bucket no storage');
    expect(mensagens()).toContain('ECONNREFUSED');
    expect(mensagens()).toContain('bucket-teste');
  });

  it('falha no envio do objeto registra a causa real e nunca as credenciais', async () => {
    send.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('AccessDenied'));
    await expect(
      servico(ambiente).uploadPrivateBufferDocument(Buffer.from('x'), 'image/png', 'matriculas', 'rg'),
    ).rejects.toThrow('Falha ao enviar arquivo para o storage');
    expect(mensagens()).toContain('AccessDenied');
    expect(mensagens()).not.toContain('chave-secreta-de-teste');
    expect(mensagens()).not.toContain('segredo-de-teste');
  });

  it('falha na remoção registra a causa real', async () => {
    send.mockRejectedValueOnce(new Error('ServiceUnavailable'));
    await expect(servico(ambiente).deleteObject('matriculas/x.png')).rejects.toThrow(
      'Falha ao remover arquivo do storage',
    );
    expect(mensagens()).toContain('ServiceUnavailable');
  });
});
