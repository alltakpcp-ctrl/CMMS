import { z } from "zod";
import { Role } from "../../domain/enums";

export const createUserSchema = z
  .object({
    name: z.string().min(1, "Nome é obrigatório."),
    email: z.string().email("E-mail inválido."),
    password: z.string().min(6, "Senha deve ter ao menos 6 caracteres."),
    role: z.nativeEnum(Role),
    sectorId: z.string().nullable().optional(),
    shiftId: z.string().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === Role.OPERADOR && !data.sectorId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sectorId"],
        message: "Setor é obrigatório para operador.",
      });
    }
  });

// Email é editável por aqui (checagem de unicidade fica no service, pois depende
// do id atual). Senha continua sendo um fluxo à parte (changePasswordSchema).
export const updateUserSchema = z
  .object({
    name: z.string().min(1, "Nome é obrigatório.").optional(),
    email: z.string().email("E-mail inválido.").optional(),
    role: z.nativeEnum(Role).optional(),
    active: z.boolean().optional(),
    sectorId: z.string().nullable().optional(),
    shiftId: z.string().nullable().optional(),
    canReceivePartRequests: z.boolean().optional(),
    canManageStock: z.boolean().optional(),
    canPurchase: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    // role pode não vir no payload (o resultante depende do usuário existente) —
    // essa checagem só cobre o caso em que role é enviado explicitamente. A regra
    // definitiva (usando o role resultante) é reforçada em usersService.updateUser.
    if (data.role === Role.OPERADOR && !data.sectorId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sectorId"],
        message: "Setor é obrigatório para operador.",
      });
    }
  });

export const listTecnicosQuerySchema = z.object({
  excludeUserId: z.string().min(1).optional(),
});

// Regra forte de senha — compartilhada pela redefinição do supervisor e pela
// troca da própria senha (auth/schema.ts#changeOwnPasswordSchema).
export const strongPasswordSchema = z
  .string()
  .min(8, "Senha deve ter ao menos 8 caracteres.")
  .regex(/[A-Z]/, "Senha deve conter ao menos uma letra maiúscula.")
  .regex(/[0-9]/, "Senha deve conter ao menos um número.")
  .regex(/[^A-Za-z0-9]/, "Senha deve conter ao menos um caractere especial.");

export const changePasswordSchema = z.object({
  password: strongPasswordSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ListTecnicosQuery = z.infer<typeof listTecnicosQuerySchema>;
