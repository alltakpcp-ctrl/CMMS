import { useCallback, useEffect, useState } from "react";

// Temas do design system do CRM HOTEIS: claro (padrão) e escuro (marinho Alltak), escolhidos no menu do perfil.
// Sem seguir o SO: quem nunca escolheu vê o claro, como no CRM. A escolha fica no navegador; o script em
// index.html aplica a classe antes do React montar, para não piscar.
export type Tema = "light" | "dark";
const CHAVE = "cmms-tema";

function temaSalvo(): Tema {
  try {
    return localStorage.getItem(CHAVE) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function useTema() {
  const [tema, setTemaState] = useState<Tema>(temaSalvo);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", tema === "dark");
  }, [tema]);

  const setTema = useCallback((novo: Tema) => {
    try {
      localStorage.setItem(CHAVE, novo);
    } catch {
      // navegador sem storage: vale só nesta aba
    }
    setTemaState(novo);
  }, []);

  return { tema, setTema };
}
