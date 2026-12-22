import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { USER_ROLES } from '../../common/constants/user-roles';
import { AdministracaoTurmaController } from '../area-catequista/area-catequista.controller';
import { TurmasController } from './turmas.controller';

// Garante no backend (metadados do RolesGuard) o que o Coordenador pode e não pode fazer em Turmas.
describe('Permissões de Turmas', () => {
  const reflector = new Reflector();
  const papeisDoMetodo = (controller: { prototype: object }, metodo: string) =>
    reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [
      (controller.prototype as Record<string, () => void>)[metodo],
      controller as never,
    ]);

  describe('administracao/turmas (consulta e vínculos)', () => {
    it.each(['listar', 'etapas', 'catequistas', 'catequizandos', 'criar', 'vincularCatequista', 'vincularCatequizando'])(
      '%s aceita Administrador e Coordenador e nenhum outro perfil',
      (metodo) => {
        const papeis = papeisDoMetodo(AdministracaoTurmaController, metodo);
        expect(papeis).toEqual([USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR]);
        expect(papeis).not.toContain(USER_ROLES.SECRETARIA);
        expect(papeis).not.toContain(USER_ROLES.CATEQUISTA);
        expect(papeis).not.toContain(USER_ROLES.RESPONSAVEL);
      },
    );
  });

  describe('turmas (criar, editar, excluir)', () => {
    it('create e update aceitam Administrador e Coordenador', () => {
      expect(papeisDoMetodo(TurmasController, 'create')).toEqual([USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR]);
      expect(papeisDoMetodo(TurmasController, 'update')).toEqual([USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR]);
    });

    it('remove continua exclusivo do Administrador', () => {
      expect(papeisDoMetodo(TurmasController, 'remove')).toEqual([USER_ROLES.ADMINISTRADOR]);
    });
  });
});
