import { api } from "@/lib/api";
import { mensagemDeErro } from "@/lib/turmasAdmin";

export const USUARIOS_ADMIN_BASE = "/api/administracao/usuarios";
export const USUARIOS_ADMIN_ROTA = "/admin/usuarios";

export const PERFIS_EQUIPE = ["ADMINISTRADOR", "COORDENADOR", "SECRETARIA", "CATEQUISTA"] as const;
export type PerfilEquipe = (typeof PERFIS_EQUIPE)[number];

export const ROTULO_PERFIL: Record<string, string> = {
  ADMINISTRADOR: "Administrador",
  COORDENADOR: "Coordenador",
  SECRETARIA: "Secretaria",
  CATEQUISTA: "Catequista",
  RESPONSAVEL: "Responsável",
};

export type UsuarioAdmin = {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  ativo: boolean | null;
  primeiroAcesso: boolean;
  perfis: string[];
};

export const rotuloPerfil = (perfil: string) => ROTULO_PERFIL[perfil] ?? perfil;

export function situacaoUsuario(u: UsuarioAdmin): "Inativa" | "Primeiro acesso pendente" | "Ativa" {
  if (u.ativo !== true) return "Inativa";
  return u.primeiroAcesso ? "Primeiro acesso pendente" : "Ativa";
}

export const mensagemConvite = (resultado: { emailEnviado?: boolean }) =>
  resultado.emailEnviado ? "Convite enviado." : "O convite não foi enviado. Consulte os logs e tente reenviar.";

export async function listarUsuariosAdmin(): Promise<UsuarioAdmin[]> {
  const response = await api.get(USUARIOS_ADMIN_BASE);
  if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar os usuários"));
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("O servidor retornou dados inválidos.");
  return data as UsuarioAdmin[];
}
