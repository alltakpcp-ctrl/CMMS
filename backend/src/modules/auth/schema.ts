import { z } from "zod";
import { strongPasswordSchema } from "../users/schema";

export const loginSchema = z.object({
  email: z.string().email("E-mail inválido."),
  password: z.string().min(1, "Senha é obrigatória."),
});

export type LoginInput = z.infer<typeof loginSchema>;

// Troca da própria senha (qualquer perfil logado): exige a senha atual.
export const changeOwnPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Senha atual é obrigatória."),
    newPassword: strongPasswordSchema,
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    path: ["newPassword"],
    message: "A nova senha deve ser diferente da atual.",
  });

export type ChangeOwnPasswordInput = z.infer<typeof changeOwnPasswordSchema>;
