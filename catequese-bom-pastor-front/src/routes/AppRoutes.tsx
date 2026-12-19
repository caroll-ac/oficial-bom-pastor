import { Navigate, Route, Routes } from "react-router-dom";
import Index from "@/pages/public/Index";
import Login from "@/pages/public/Login";
import EsqueciSenha from "@/pages/public/EsqueciSenha";
import NotFound from "@/pages/public/NotFound";
import { MeusCatequizandos } from "@/pages/public/AreaResponsavel";
import { RenovacaoAdmin, RenovacaoResponsavel, RenovacaoSecretaria } from "@/pages/public/Renovacao";
import ParentDocumentos from "@/pages/responsavel/ParentDocumentos";
import ParentDashboard from "@/pages/responsavel/ParentDashboard";
import ParentComunicacao from "@/pages/responsavel/ParentComunicacao";
import ParentCronograma from "@/pages/responsavel/ParentCronograma";
import { MeusFilhosPage } from "@/pages/responsavel/MeusFilhosPage";
import { FrequenciaFilhoPage } from "@/pages/responsavel/FrequenciaFilhoPage";
import PrimeiroAcesso from "@/pages/public/PrimeiroAcesso";
import Sobre from "@/pages/public/Sobre";
import ProtectedRoute from "@/components/auth/protectedRoute";
import MeuPerfil from "@/pages/shared/MeuPerfil";
import CentralAdministrativa from "@/pages/shared/CentralAdministrativa";
import AdministrarUsuarios from "@/pages/shared/AdministrarUsuarios";
import AreaCatequista from "@/pages/catequista/AreaCatequista";
import AdministrarConteudos from "@/pages/catequista/AdministrarConteudos";
import AdministrarTurmas from "@/pages/catequista/AdministrarTurmas";
import { RegistrarFrequenciaPage } from "@/pages/catequista/frequencia/RegistrarFrequencia";
import MatriculaPage from "@/pages/public/MatriculaPage";
import FuncionalidadeIndisponivel from "@/pages/shared/FuncionalidadeIndisponivel";
import SecretariaMatriculasPage from "@/pages/secretaria/SecretariaMatriculasPage";
import CoordenadorMatriculasPage from "@/pages/coordenador/CoordenadorMatriculasPage";
import { AtribuirTurmaPage } from "@/pages/coordenador/AtribuirTurmaPage";
import { AnalisarFrequenciaPage } from "@/pages/coordenador/frequencia/AnalisarFrequencia";
import { CoordenadorEncontrosPage } from "@/pages/coordenador/encontros/ListarEncontros";
import { DetalhesEncontroPage } from "@/pages/catequista/encontros/DetalhesEncontro";
import { ResponsavelEncontrosPage } from "@/pages/responsavel/encontros/MeusEncontros";

const AppRoutes = () => (
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/sobre" element={<Sobre />} />
              <Route path="/lojinha" element={<FuncionalidadeIndisponivel title="Lojinha" />} />
              <Route path="/login" element={<Login />} />
              <Route path="/esqueci-senha" element={<EsqueciSenha />} />
              <Route path="/inscricao" element={<FuncionalidadeIndisponivel title="Inscrição de catequistas" />} />
              <Route path="/inscricao/sucesso" element={<Navigate to="/matricula" replace />} />
              <Route path="/matricula" element={<MatriculaPage />} />
              <Route path="/criar-senha" element={<PrimeiroAcesso />} />
              <Route path="/pre-matricula" element={<Navigate to="/matricula" replace />} />
              <Route element={<ProtectedRoute />} >
                <Route path="/perfil" element={<MeuPerfil />} />
                <Route element={<ProtectedRoute roles={["admin", "catequista"]} />}>
                  <Route path="/comunicacao" element={<ParentComunicacao />} />
                </Route>

                <Route element={<ProtectedRoute roles={["secretaria", "coordenador", "admin"]} />}>
                <Route path="/secretaria/matriculas" element={<SecretariaMatriculasPage />} />
                <Route path="/secretaria/renovacoes" element={<RenovacaoSecretaria />} />
                </Route>

                <Route element={<ProtectedRoute roles={["coordenador", "admin"]} />}>
                <Route path="/coordenador/matriculas" element={<CoordenadorMatriculasPage />} />
                <Route path="/coordenador/renovacoes" element={<RenovacaoAdmin />} />
                <Route path="/coordenador/atribuir-turma" element={<AtribuirTurmaPage />} />
                <Route path="/coordenador/analisar-frequencia" element={<AnalisarFrequenciaPage />} />
                <Route path="/coordenador/encontros" element={<CoordenadorEncontrosPage />} />
                <Route path="/coordenador/encontros/:id" element={<DetalhesEncontroPage />} />
                </Route>

                <Route element={<ProtectedRoute roles={["responsavel"]} />}>
                <Route path="/pais" element={<ParentDashboard />} />
                <Route path="/pais/filhos" element={<MeusCatequizandos />} />
                <Route path="/pais/meus-filhos" element={<MeusFilhosPage />} />
                <Route path="/pais/encontros" element={<ResponsavelEncontrosPage />} />
                <Route path="/pais/encontros/:id" element={<DetalhesEncontroPage />} />
                <Route path="/pais/frequencia/:filhoId" element={<FrequenciaFilhoPage />} />
                <Route path="/pais/comunicacao" element={<ParentComunicacao />} />
                <Route path="/pais/renovacao" element={<RenovacaoResponsavel />} />
                <Route path="/pais/documentos" element={<ParentDocumentos />} />
                <Route path="/pais/cronograma" element={<ParentCronograma />} />
                <Route path="/pais/galeria" element={<FuncionalidadeIndisponivel title="Galeria" responsavel />} />
                </Route>

                <Route element={<ProtectedRoute roles={["admin"]} />}>
                <Route path="/admin" element={<CentralAdministrativa />} />
                <Route path="/admin/usuarios" element={<AdministrarUsuarios />} />
                <Route path="/admin/conteudos" element={<AdministrarConteudos />} />
                <Route path="/admin/vinculos-turmas" element={<AdministrarTurmas />} />
                <Route path="/admin/renovacoes" element={<RenovacaoAdmin />} />
                <Route path="/admin/turmas" element={<Navigate to="/admin/vinculos-turmas" replace />} />
                <Route path="/admin/add-catequizando" element={<Navigate to="/admin/vinculos-turmas" replace />} />
                <Route path="/admin/inscricoes-catequistas" element={<Navigate to="/admin/usuarios" replace />} />
                <Route path="/admin/minhas-turmas" element={<Navigate to="/admin/vinculos-turmas" replace />} />
                <Route path="/admin/material" element={<Navigate to="/admin/conteudos" replace />} />
                <Route path="/admin/chamada" element={<Navigate to="/admin" replace />} />
                <Route path="/admin/cronograma" element={<Navigate to="/admin" replace />} />
                <Route path="/admin/musicas" element={<Navigate to="/admin" replace />} />
                <Route path="/admin/fotos" element={<Navigate to="/admin" replace />} />
                <Route path="/admin/contabilidade" element={<Navigate to="/admin" replace />} />
                <Route path="/admin/historico" element={<Navigate to="/admin" replace />} />
                </Route>

                <Route element={<ProtectedRoute roles={["catequista"]} />}>
                <Route path="/catequista" element={<AreaCatequista section="dashboard" />} />
                <Route path="/catequista/chamada" element={<AreaCatequista section="frequencia" />} />
                <Route path="/catequista/registrar-frequencia" element={<RegistrarFrequenciaPage />} />
                <Route path="/catequista/encontros" element={<CoordenadorEncontrosPage />} />
                <Route path="/catequista/encontros/:id" element={<DetalhesEncontroPage />} />
                <Route path="/catequista/minhas-turmas" element={<AreaCatequista section="turmas" />} />
                <Route path="/catequista/cronograma" element={<AreaCatequista section="eventos" />} />
                <Route path="/catequista/material" element={<AreaCatequista section="materiais" />} />
                <Route path="/catequista/historico" element={<AreaCatequista section="historico" />} />
                </Route>
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
);

export default AppRoutes;
