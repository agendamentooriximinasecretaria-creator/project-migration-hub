import { z } from 'zod';
export const cadUserSchema=z.object({ full_name: z.string().min(1), email: z.email(), password: z.string().min(12).max(128), role: z.enum(['admin','coordenador','recepcao','entrevistador','consulta','auditor']), phone: z.string().optional() });
export type CadUserInput=z.infer<typeof cadUserSchema>;
