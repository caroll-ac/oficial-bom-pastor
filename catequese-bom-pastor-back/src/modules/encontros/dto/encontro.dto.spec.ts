import { ValidationPipe } from '@nestjs/common';
import { CriarEncontroDto } from './encontro.dto';

// Mesmas opções do ValidationPipe global de main.ts
const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
const validar = (corpo: object) => pipe.transform(corpo, { type: 'body', metatype: CriarEncontroDto });
const valido = { turmaId: '1', data: '2026-12-22T14:00:00.000Z', tema: 'Tema', conteudoId: '3' };

describe('CriarEncontroDto', () => {
  it('aceita o corpo enviado pelo formulário (sem local)', async () => {
    await expect(validar({ ...valido, observacoes: 'Obs' })).resolves.toMatchObject(valido);
  });

  it('rejeita campos fora do contrato, como local (o local vem da turma)', async () => {
    await expect(validar({ ...valido, local: 'Sala 1' })).rejects.toMatchObject({ response: { statusCode: 400 } });
  });

  it('exige conteudoId', async () => {
    const { conteudoId, ...semConteudo } = valido;
    void conteudoId;
    await expect(validar(semConteudo)).rejects.toMatchObject({ response: { statusCode: 400 } });
    await expect(validar({ ...valido, conteudoId: '' })).rejects.toMatchObject({ response: { statusCode: 400 } });
  });

  it.each(['abc', '0', '-1', '1.5', '12345678901234567890'])('rejeita conteudoId inválido (%s)', async (conteudoId) => {
    await expect(validar({ ...valido, conteudoId })).rejects.toMatchObject({ response: { statusCode: 400 } });
  });
});
