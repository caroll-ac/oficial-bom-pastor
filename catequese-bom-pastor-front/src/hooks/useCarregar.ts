import { useCallback, useEffect, useState } from "react";

/** Carrega dados assíncronos. `buscar` deve ser estável (useCallback) para não recarregar a cada render. */
export function useCarregar<T>(buscar: () => Promise<T>) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    buscar()
      .then((d) => {
        if (!ativo) return;
        setDados(d);
        setErro("");
      })
      .catch((e: unknown) => {
        if (ativo) setErro(e instanceof Error ? e.message : "Não foi possível carregar.");
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [buscar, tick]);

  const recarregar = useCallback(() => setTick((t) => t + 1), []);
  return { dados, erro, carregando, recarregar, setDados };
}
