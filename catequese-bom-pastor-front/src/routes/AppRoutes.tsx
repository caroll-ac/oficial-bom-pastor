import { Navigate, Route, Routes } from "react-router-dom";
import Index from "@/pages/public/Index";
import Login from "@/pages/public/Login";
import EsqueciSenha from "@/pages/public/EsqueciSenha";
import NotFound from "@/pages/public/NotFound";
import { RenovacaoAdmin, RenovacaoResponsavel } from "@/pages/public/Renovacao";
import ParentDocumentos from "@/pages/responsavel/ParentDocumentos";
import ParentDashboard from "@/pages/responsavel/ParentDashboard";
import ParentComunicacao from "@/pages/responsavel/ParentComunicacao";
import NovaMensagem from "@/pages/comunicacao/NovaMensagem";
import ParentCronograma from "@/pages/responsavel/ParentCronograma";
import { MeusFilhosPage } from "@/pages/responsavel/MeusFilhosPage";
import { FrequenciaFilhoPage } from "@/pages/responsavel/FrequenciaFilhoPage";
import PrimeiroAcesso from "@/pages/public/PrimeiroAcesso";
import Sobre from "@/pages/public/Sobre";
import ProtectedRoute from "@/components/auth/protectedRoute";
import MeuPerfil from "@/pages/shared/MeuPerfil";
import CentralAdministrativa from "@/pages/shared/CentralAdministrativa";
import AdministrarUsuarios from "@/pages/shared/AdministrarUsuarios";
import NovoUsuario from "@/pages/admin/usuarios/NovoUsuario";
import DetalheUsuario from "@/pages/admin/usuarios/DetalheUsuario";
import AdministrarConteudos from "@/pages/catequista/AdministrarConteudos";
import NovoConteudo from "@/pages/admin/conteudos/NovoConteudo";
import DetalheConteudo from "@/pages/admin/conteudos/DetalheConteudo";
import AdministrarTurmas from "@/pages/catequista/AdministrarTurmas";
import MinhasTurmasPage from "@/pages/catequista/minhas-turmas/MinhasTurmasPage";
import DetalheTurmaCatequista from "@/pages/catequista/minhas-turmas/DetalheTurmaCatequista";
import NovaTurma from "@/pages/admin/turmas/NovaTurma";
import DetalheTurma from "@/pages/admin/turmas/DetalheTurma";
import AdministrarCatequistas from "@/pages/admin/catequistas/AdministrarCatequistas";
import { RegistrarFrequenciaPage } from "@/pages/catequista/frequencia/RegistrarFrequencia";
import MatriculaPage from "@/pages/public/MatriculaPage";
import FuncionalidadeIndisponivel from "@/pages/shared/FuncionalidadeIndisponivel";
import SecretariaMatriculasPage from "@/pages/secretaria/SecretariaMatriculasPage";
import SecretariaDashboardPage from "@/pages/secretaria/SecretariaDashboardPage";
import SecretariaRenovacoesPage from "@/pages/secretaria/SecretariaRenovacoesPage";
import CoordenadorMatriculasPage from "@/pages/coordenador/CoordenadorMatriculasPage";
import ConfiguracaoFrequencia from "@/pages/configuracoes/ConfiguracaoFrequencia";
import ListaEventos from "@/pages/eventos/ListaEventos";
import FormEvento from "@/pages/eventos/FormEvento";
import ListaCatequizandos from "@/pages/catequizandos/ListaCatequizandos";
import GerenciarCatequizando from "@/pages/catequizandos/GerenciarCatequizando";
import { AtribuirTurmaPage } from "@/pages/coordenador/AtribuirTurmaPage";
import { AnalisarFrequenciaPage } from "@/pages/coordenador/frequencia/AnalisarFrequencia";
import { CoordenadorEncontrosPage } from "@/pages/coordenador/encontros/ListarEncontros";
import EventosCatequistaPage from "@/pages/catequista/eventos/EventosCatequistaPage";
import MateriaisCatequistaPage from "@/pages/catequista/materiais/MateriaisCatequistaPage";
import AlertasFrequenciaPage from "@/pages/catequista/alertas/AlertasFrequenciaPage";
import DashboardCatequistaPage from "@/pages/catequista/dashboard/DashboardCatequistaPage";
import { DetalhesEncontroPage } from "@/pages/catequista/encontros/DetalhesEncontro";
import { ResponsavelEncontrosPage } from "@/pages/responsavel/encontros/MeusEncontros";
import PortalParceiros from "@/pages/portal/PortalParceiros";
import PortalParceiroDetalhe from "@/pages/portal/PortalParceiroDetalhe";
import PortalProduto from "@/pages/portal/PortalProduto";
import PortalGaleria from "@/pages/portal/PortalGaleria";
import PortalAlbum from "@/pages/portal/PortalAlbum";
import PortalMusicas from "@/pages/portal/PortalMusicas";
import PortalDoacao from "@/pages/portal/PortalDoacao";
import PortalPagamentoResultado from "@/pages/portal/PortalPagamentoResultado";
import GestaoPortalPage from "@/pages/gestao-portal/GestaoPortalPage";
import PeriodoMatriculaPage from "@/pages/gestao-portal/PeriodoMatriculaPage";
import ParceirosLista from "@/pages/gestao-portal/ParceirosLista";
import ParceiroForm from "@/pages/gestao-portal/ParceiroForm";
import ProdutosLista from "@/pages/gestao-portal/ProdutosLista";
import ProdutoForm from "@/pages/gestao-portal/ProdutoForm";
import AlbunsLista from "@/pages/gestao-portal/AlbunsLista";
import AlbumForm from "@/pages/gestao-portal/AlbumForm";
import MusicasGestao from "@/pages/gestao-portal/MusicasGestao";
import DoacoesGestao from "@/pages/gestao-portal/DoacoesGestao";
import Financeiro from "@/pages/gestao-portal/Financeiro";

const AppRoutes = () => (
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/sobre" element={<Sobre />} />
              <Route path="/lojinha" element={<Navigate to="/parceiros" replace />} />
              <Route path="/parceiros" element={<PortalParceiros />} />
              <Route path="/parceiros/:id" element={<PortalParceiroDetalhe />} />
              <Route path="/produtos/:id" element={<PortalProduto />} />
              <Route path="/galeria" element={<PortalGaleria />} />
              <Route path="/galeria/:id" element={<PortalAlbum />} />
              <Route path="/musicas" element={<PortalMusicas />} />
              <Route path="/doacao" element={<PortalDoacao />} />
              <Route path="/pagamento/resultado" element={<PortalPagamentoResultado />} />
              <Route path="/login" element={<Login />} />
              <Route path="/esqueci-senha" element={<EsqueciSenha />} />
              <Route path="/inscricao" element={<FuncionalidadeIndisponivel title="Inscrição de catequistas" />} />
              <Route path="/inscricao/sucesso" element={<Navigate to="/matricula" replace />} />
              <Route path="/matricula" element={<MatriculaPage />} />
              <Route path="/criar-senha" element={<PrimeiroAcesso />} />
              <Route path="/pre-matricula" element={<Navigate to="/matricula" replace />} />
              <Route element={<ProtectedRoute />} >
                <Route path="/perfil" element={<MeuPerfil />} />
                <Route element={<ProtectedRoute roles={["admin", "coordenador", "catequista", "secretaria"]} />}>
                  <Route path="/comunicacao" element={<ParentComunicacao />} />
                  <Route path="/comunicacao/nova" element={<NovaMensagem />} />
                </Route>

                <Route element={<ProtectedRoute roles={["secretaria", "coordenador", "admin"]} />}>
                <Route path="/secretaria" element={<SecretariaDashboardPage />} />
                <Route path="/secretaria/matriculas" element={<SecretariaMatriculasPage />} />
                <Route path="/secretaria/renovacoes" element={<SecretariaRenovacoesPage />} />
                <Route path="/secretaria/catequizandos" element={<ListaCatequizandos />} />
                <Route path="/secretaria/catequizandos/:id" element={<GerenciarCatequizando />} />
                </Route>

                <Route element={<ProtectedRoute roles={["coordenador", "admin"]} />}>
                <Route path="/gestao-portal" element={<GestaoPortalPage />} />
                <Route path="/gestao-portal/matricula" element={<PeriodoMatriculaPage />} />
                <Route path="/gestao-portal/parceiros" element={<ParceirosLista />} />
                <Route path="/gestao-portal/parceiros/novo" element={<ParceiroForm />} />
                <Route path="/gestao-portal/parceiros/:id" element={<ParceiroForm />} />
                <Route path="/gestao-portal/produtos" element={<ProdutosLista />} />
                <Route path="/gestao-portal/produtos/novo" element={<ProdutoForm />} />
                <Route path="/gestao-portal/produtos/:id" element={<ProdutoForm />} />
                <Route path="/gestao-portal/galeria" element={<AlbunsLista />} />
                <Route path="/gestao-portal/galeria/novo" element={<AlbumForm />} />
                <Route path="/gestao-portal/galeria/:id" element={<AlbumForm />} />
                <Route path="/gestao-portal/musicas" element={<MusicasGestao />} />
                <Route path="/gestao-portal/doacoes" element={<DoacoesGestao />} />
                <Route path="/gestao-portal/financeiro" element={<Financeiro />} />
                <Route path="/coordenador" element={<CentralAdministrativa />} />
                <Route path="/coordenador/catequizandos" element={<ListaCatequizandos />} />
                <Route path="/coordenador/catequizandos/:id" element={<GerenciarCatequizando />} />
                <Route path="/coordenador/eventos" element={<ListaEventos />} />
                <Route path="/coordenador/configuracoes/frequencia" element={<ConfiguracaoFrequencia />} />
                <Route path="/coordenador/eventos/novo" element={<FormEvento />} />
                <Route path="/coordenador/eventos/:id" element={<FormEvento />} />
                <Route path="/coordenador/matriculas" element={<CoordenadorMatriculasPage />} />
                <Route path="/coordenador/renovacoes" element={<RenovacaoAdmin />} />
                <Route path="/coordenador/atribuir-turma" element={<AtribuirTurmaPage />} />
                <Route path="/coordenador/turmas" element={<AdministrarTurmas />} />
                <Route path="/coordenador/turmas/nova" element={<NovaTurma />} />
                <Route path="/coordenador/turmas/:id" element={<DetalheTurma />} />
                <Route path="/coordenador/catequistas" element={<AdministrarCatequistas />} />
                <Route path="/coordenador/conteudos" element={<AdministrarConteudos />} />
                <Route path="/coordenador/conteudos/novo" element={<NovoConteudo />} />
                <Route path="/coordenador/conteudos/:id" element={<DetalheConteudo />} />
                <Route path="/coordenador/analisar-frequencia" element={<AnalisarFrequenciaPage />} />
                <Route path="/coordenador/encontros" element={<CoordenadorEncontrosPage />} />
                <Route path="/coordenador/encontros/:id" element={<DetalhesEncontroPage />} />
                </Route>

                <Route element={<ProtectedRoute roles={["responsavel"]} />}>
                <Route path="/pais" element={<ParentDashboard />} />
                <Route path="/pais/filhos" element={<MeusFilhosPage />} />
                <Route path="/pais/meus-filhos" element={<Navigate to="/pais/filhos" replace />} />
                <Route path="/pais/encontros" element={<ResponsavelEncontrosPage />} />
                <Route path="/pais/encontros/:id" element={<DetalhesEncontroPage />} />
                <Route path="/pais/frequencia/:filhoId" element={<FrequenciaFilhoPage />} />
                <Route path="/pais/comunicacao" element={<ParentComunicacao />} />
                <Route path="/pais/comunicacao/nova" element={<NovaMensagem />} />
                <Route path="/pais/renovacao" element={<RenovacaoResponsavel />} />
                <Route path="/pais/documentos" element={<ParentDocumentos />} />
                <Route path="/pais/cronograma" element={<ParentCronograma />} />
                <Route path="/pais/galeria" element={<FuncionalidadeIndisponivel title="Galeria" responsavel />} />
                </Route>

                <Route element={<ProtectedRoute roles={["admin"]} />}>
                <Route path="/admin" element={<CentralAdministrativa />} />
                <Route path="/admin/usuarios" element={<AdministrarUsuarios />} />
                <Route path="/admin/usuarios/novo" element={<NovoUsuario />} />
                <Route path="/admin/usuarios/:id" element={<DetalheUsuario />} />
                <Route path="/admin/catequistas" element={<AdministrarCatequistas />} />
                <Route path="/admin/conteudos" element={<AdministrarConteudos />} />
                <Route path="/admin/conteudos/novo" element={<NovoConteudo />} />
                <Route path="/admin/conteudos/:id" element={<DetalheConteudo />} />
                <Route path="/admin/vinculos-turmas" element={<AdministrarTurmas />} />
                <Route path="/admin/catequizandos" element={<ListaCatequizandos />} />
                <Route path="/admin/catequizandos/:id" element={<GerenciarCatequizando />} />
                <Route path="/admin/eventos" element={<ListaEventos />} />
                <Route path="/admin/configuracoes/frequencia" element={<ConfiguracaoFrequencia />} />
                <Route path="/admin/eventos/novo" element={<FormEvento />} />
                <Route path="/admin/eventos/:id" element={<FormEvento />} />
                <Route path="/admin/vinculos-turmas/nova" element={<NovaTurma />} />
                <Route path="/admin/vinculos-turmas/:id" element={<DetalheTurma />} />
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
                <Route path="/catequista" element={<DashboardCatequistaPage />} />
                <Route path="/catequista/alertas-frequencia" element={<AlertasFrequenciaPage />} />
                <Route path="/catequista/chamada" element={<Navigate to="/catequista/registrar-frequencia" replace />} />
                <Route path="/catequista/registrar-frequencia" element={<RegistrarFrequenciaPage />} />
                <Route path="/catequista/encontros" element={<CoordenadorEncontrosPage />} />
                <Route path="/catequista/encontros/:id" element={<DetalhesEncontroPage />} />
                <Route path="/catequista/minhas-turmas" element={<MinhasTurmasPage />} />
                <Route path="/catequista/minhas-turmas/:turmaId" element={<DetalheTurmaCatequista />} />
                <Route path="/catequista/eventos" element={<EventosCatequistaPage />} />
                <Route path="/catequista/cronograma" element={<Navigate to="/catequista/eventos" replace />} />
                <Route path="/catequista/material" element={<MateriaisCatequistaPage />} />
                <Route path="/catequista/historico" element={<Navigate to="/catequista/minhas-turmas" replace />} />
                </Route>
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
);

export default AppRoutes;
