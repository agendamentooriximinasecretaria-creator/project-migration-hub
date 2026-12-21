import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  MasterOrganizationDraftProvider,
  useMasterOrganizationDraft,
} from '@/cad/features/master/MasterOrganizationDraftProvider';

function CadastroDeTeste() {
  const {
    form,
    setForm,
    passoCadastro,
    setPassoCadastro,
    hasDraft,
    resetOrganizationDraft,
  } = useMasterOrganizationDraft();

  return (
    <section>
      <label>
        Nome da prefeitura
        <input
          aria-label="Nome da prefeitura"
          value={form.name}
          onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
        />
      </label>
      <label>
        Senha do primeiro administrador
        <input
          aria-label="Senha do primeiro administrador"
          type="password"
          value={form.admin_password}
          onChange={(event) => setForm((current) => ({ ...current, admin_password: event.target.value }))}
        />
      </label>
      <p>Etapa {passoCadastro}</p>
      <p>{hasDraft ? 'Rascunho preservado' : 'Sem rascunho'}</p>
      <button type="button" onClick={() => setPassoCadastro(3)}>Ir para a etapa 3</button>
      <button type="button" onClick={resetOrganizationDraft}>Limpar após cadastro concluído</button>
    </section>
  );
}

function NavegacaoDeTeste() {
  const [pagina, setPagina] = useState<'cadastro' | 'outra'>('cadastro');

  return (
    <MasterOrganizationDraftProvider>
      <button type="button" onClick={() => setPagina('outra')}>Abrir outra página</button>
      {pagina === 'cadastro' ? (
        <CadastroDeTeste />
      ) : (
        <section>
          <p>Outra página do sistema</p>
          <button type="button" onClick={() => setPagina('cadastro')}>Voltar ao cadastro</button>
        </section>
      )}
    </MasterOrganizationDraftProvider>
  );
}

describe('rascunho do cadastro de organização Master', () => {
  it('preserva campos e etapa ao sair da tela e voltar', () => {
    render(<NavegacaoDeTeste />);

    fireEvent.change(screen.getByLabelText('Nome da prefeitura'), {
      target: { value: 'Prefeitura Municipal de Teste' },
    });
    fireEvent.change(screen.getByLabelText('Senha do primeiro administrador'), {
      target: { value: 'SenhaForte12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ir para a etapa 3' }));

    fireEvent.click(screen.getByRole('button', { name: 'Abrir outra página' }));
    expect(screen.getByText('Outra página do sistema')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao cadastro' }));
    expect(screen.getByLabelText('Nome da prefeitura')).toHaveValue('Prefeitura Municipal de Teste');
    expect(screen.getByLabelText('Senha do primeiro administrador')).toHaveValue('SenhaForte12345');
    expect(screen.getByText('Etapa 3')).toBeTruthy();
    expect(screen.getByText('Rascunho preservado')).toBeTruthy();
  });

  it('avisa antes de atualizar ou fechar a aba com um rascunho pendente', () => {
    render(
      <MasterOrganizationDraftProvider>
        <CadastroDeTeste />
      </MasterOrganizationDraftProvider>,
    );

    fireEvent.change(screen.getByLabelText('Nome da prefeitura'), {
      target: { value: 'Prefeitura Municipal de Teste' },
    });

    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('limpa os campos e volta à primeira etapa quando o cadastro é concluído', () => {
    render(
      <MasterOrganizationDraftProvider>
        <CadastroDeTeste />
      </MasterOrganizationDraftProvider>,
    );

    fireEvent.change(screen.getByLabelText('Nome da prefeitura'), {
      target: { value: 'Prefeitura Municipal de Teste' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ir para a etapa 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Limpar após cadastro concluído' }));

    expect(screen.getByLabelText('Nome da prefeitura')).toHaveValue('');
    expect(screen.getByText('Etapa 1')).toBeTruthy();
    expect(screen.getByText('Sem rascunho')).toBeTruthy();
  });
});
