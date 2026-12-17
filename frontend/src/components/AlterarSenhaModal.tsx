import { FormEvent, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import * as authApi from "../api/auth";
import { ApiError } from "../api/client";
import { Modal } from "./Modal";
import { Input } from "./Input";
import { Button } from "./Button";
import { useToast } from "./ToastProvider";
import { getErrorMessage } from "../lib/errors";
import { PASSWORD_RULE_HINT, validatePasswordRule } from "../lib/password";

/** Troca da própria senha (qualquer perfil) — aberto pelo menu do perfil em AppLayout. */
export function AlterarSenhaModal({ onClose }: { onClose: () => void }) {
  const { token } = useAuth();
  const { showSuccess, showError } = useToast();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erros, setErros] = useState<{ atual?: string; nova?: string; confirmacao?: string }>({});
  const [salvando, setSalvando] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;

    const novosErros: typeof erros = {};
    if (!atual) novosErros.atual = "Informe a senha atual.";
    const regra = validatePasswordRule(nova);
    if (regra) novosErros.nova = regra;
    else if (nova === atual) novosErros.nova = "A nova senha deve ser diferente da atual.";
    if (confirmacao !== nova) novosErros.confirmacao = "A confirmação não confere com a nova senha.";
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) return;

    setSalvando(true);
    try {
      await authApi.changeOwnPassword(token, atual, nova);
      showSuccess("Senha alterada. Use a nova senha no próximo acesso.");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_CURRENT_PASSWORD") {
        setErros({ atual: "Senha atual incorreta." });
      } else {
        showError(getErrorMessage(err));
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal title="Alterar minha senha" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          id="senha-atual"
          label="Senha atual"
          type="password"
          autoComplete="current-password"
          value={atual}
          onChange={(e) => {
            setAtual(e.target.value);
            setErros((x) => ({ ...x, atual: undefined }));
          }}
          error={erros.atual}
          autoFocus
          required
        />
        <Input
          id="senha-nova"
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          value={nova}
          onChange={(e) => {
            setNova(e.target.value);
            setErros((x) => ({ ...x, nova: undefined }));
          }}
          error={erros.nova}
          required
        />
        <Input
          id="senha-confirmacao"
          label="Confirmar nova senha"
          type="password"
          autoComplete="new-password"
          value={confirmacao}
          onChange={(e) => {
            setConfirmacao(e.target.value);
            setErros((x) => ({ ...x, confirmacao: undefined }));
          }}
          error={erros.confirmacao}
          required
        />
        <p className="text-xs text-muted-foreground">{PASSWORD_RULE_HINT}</p>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando}>
            {salvando ? "Salvando…" : "Alterar senha"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
