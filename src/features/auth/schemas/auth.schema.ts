import { z } from "zod";

// Limites óbvios para retorno rápido; a validação final é da API (422 por campo).
const email = z.email("Informe um e-mail válido.").max(254);

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Informe a senha."),
});

export const registerStudentSchema = z.object({
  name: z.string().trim().min(1, "Informe seu nome.").max(120),
  email,
  password: z
    .string()
    .min(8, "Use pelo menos 8 caracteres.")
    .max(128, "Use no máximo 128 caracteres.")
    .regex(/\p{L}/u, "Inclua ao menos uma letra.")
    .regex(/\p{N}/u, "Inclua ao menos um número."),
  loadUnit: z.enum(["KG", "LBS"]),
  acceptedTerms: z.literal(true, "Aceite os termos para continuar."),
});

export const forgotPasswordSchema = z.object({ email });

export type RegisterStudentForm = z.infer<typeof registerStudentSchema>;
