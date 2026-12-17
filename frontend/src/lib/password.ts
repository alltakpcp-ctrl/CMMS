/** Regra forte de senha — espelha backend/src/modules/users/schema.ts#strongPasswordSchema. */
export function validatePasswordRule(value: string): string | null {
  if (value.length < 8) return "Senha deve ter ao menos 8 caracteres.";
  if (!/[A-Z]/.test(value)) return "Senha deve conter ao menos uma letra maiúscula.";
  if (!/[0-9]/.test(value)) return "Senha deve conter ao menos um número.";
  if (!/[^A-Za-z0-9]/.test(value)) return "Senha deve conter ao menos um caractere especial.";
  return null;
}

export const PASSWORD_RULE_HINT = "Mínimo 8 caracteres, com ao menos 1 letra maiúscula, 1 número e 1 caractere especial.";
