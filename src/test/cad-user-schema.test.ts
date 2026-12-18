import { describe, expect, it } from 'vitest';
import { userFormSchema } from '@/cad/lib/schemas';
import { cadUserSchema } from '@/lib/cad-user-schema';

const baseUser = {
  full_name: 'Servidor de Teste',
  email: 'servidor@example.test',
  role: 'entrevistador' as const,
};

describe('senha de acesso dos usuários municipais', () => {
  it('exige senha inicial com pelo menos 12 caracteres na interface', () => {
    expect(userFormSchema.safeParse({ ...baseUser, password: '' }).success).toBe(false);
    expect(userFormSchema.safeParse({ ...baseUser, password: '12345678901' }).success).toBe(false);
    expect(userFormSchema.safeParse({ ...baseUser, password: 'SenhaForte123' }).success).toBe(true);
  });

  it('rejeita senhas acima do limite definido na interface', () => {
    expect(userFormSchema.safeParse({ ...baseUser, password: 'A'.repeat(129) }).success).toBe(false);
  });

  it('aplica o mesmo mínimo e máximo na validação do servidor', () => {
    expect(cadUserSchema.safeParse({ ...baseUser, password: '123456' }).success).toBe(false);
    expect(cadUserSchema.safeParse({ ...baseUser, password: 'SenhaForte123' }).success).toBe(true);
    expect(cadUserSchema.safeParse({ ...baseUser, password: 'A'.repeat(129) }).success).toBe(false);
  });
});
