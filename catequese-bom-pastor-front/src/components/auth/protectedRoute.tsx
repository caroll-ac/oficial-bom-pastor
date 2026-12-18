import { Navigate, Outlet } from "react-router-dom";
import { useAuth, type UserRole } from "@/contexts/AuthContext";

const ProtectedRoute = ({ roles }: { roles?: UserRole[] }) => {
  const { isAuthenticated, isLoading, role, user } = useAuth();

  if (isLoading) return <p role="status">Carregando sessão...</p>;
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const perfis = user?.perfis?.map((perfil) => perfil.toLowerCase() === "administrador" ? "admin" : perfil.toLowerCase()) ?? [];
  if (roles && !roles.some((allowed) => allowed === role || perfis.includes(allowed))) {
    return <main className="p-8"><h1 className="text-xl font-semibold">Acesso não autorizado</h1></main>;
  }

  return <Outlet />;
};

export default ProtectedRoute;