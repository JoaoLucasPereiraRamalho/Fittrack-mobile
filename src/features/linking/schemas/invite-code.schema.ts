import { z } from "zod";

// O código do convite tem o formato "JS-7K2QX9"; a API confere de fato se ele existe.
export const inviteCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, "Informe o código do convite.")
    .max(32, "Confira o código do convite."),
});
