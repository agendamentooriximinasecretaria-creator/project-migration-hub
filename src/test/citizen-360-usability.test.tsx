import type { ChangeEvent, ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  canWrite: true,
  canManage: true,
  citizenIdFromRoute: 'citizen-existing-1',
  navigate: vi.fn(),
  createCitizen: vi.fn(),
  updateCitizen: vi.fn(),
  deleteCitizen: vi.fn(),
  restoreCitizen: vi.fn(),
  saveDependent: vi.fn(),
  deleteDependent: vi.fn(),
  citizensQuery: null as any,
  citizen360Query: null as any,
  citizenCurrentAddressQuery: null as any,
  citizensHook: vi.fn(),
}));

vi.mock('@/lib/cad-navigation', () => ({
  Link: ({ to, children, ...props }: { to: string; children?: ReactNode; [key: string]: any }) => (
    <a href={to} {...props}>{children}</a>
  ),
  useNavigate: () => mocks.navigate,
  useParams: () => ({ id: mocks.citizenIdFromRoute }),
}));

vi.mock('@/cad/features/auth/AuthProvider', () => ({
  useAuth: () => ({ canWrite: mocks.canWrite, canManage: mocks.canManage }),
}));

vi.mock('@/cad/features/hooks', () => ({
  useCitizens: (...args: any[]) => { mocks.citizensHook(...args); return mocks.citizensQuery; },
  useCreateCitizen: () => ({ mutateAsync: mocks.createCitizen, isPending: false }),
  useCitizen360: () => mocks.citizen360Query,
  useCitizenCurrentAddress: () => mocks.citizenCurrentAddressQuery,
  useUpdateCitizen: () => ({ mutateAsync: mocks.updateCitizen, isPending: false }),
  useDeleteCitizen: () => ({ mutate: mocks.deleteCitizen, isPending: false }),
  useRestoreCitizen: () => ({ mutate: mocks.restoreCitizen, isPending: false }),
  useSaveCitizenDependent: () => ({ mutateAsync: mocks.saveDependent, isPending: false }),
  useDeleteCitizenDependent: () => ({ mutate: mocks.deleteDependent, isPending: false }),
}));

vi.mock('@/cad/components/ui', () => ({
  Badge: ({ children, ...props }: { children?: ReactNode; [key: string]: any }) => <span {...props}>{children}</span>,
  Button: ({
    children,
    onClick,
    type = 'button',
    disabled,
    className,
  }: {
    children?: ReactNode;
    onClick?: () => void;
    type?: 'button' | 'submit' | 'reset';
    disabled?: boolean;
    className?: string;
    [key: string]: any;
  }) => <button type={type} onClick={onClick} disabled={disabled} className={className}>{children}</button>,
  Card: ({ children, ...props }: { children?: ReactNode; [key: string]: any }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }: { children?: ReactNode; [key: string]: any }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }: { children?: ReactNode; [key: string]: any }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }: { children?: ReactNode; [key: string]: any }) => <h2 {...props}>{children}</h2>,
  EmptyState: ({ titulo }: { titulo?: string }) => <p>{titulo}</p>,
  Input: (props: { value?: string; onChange?: (event: ChangeEvent<HTMLInputElement>) => void; [key: string]: any }) => <input {...props} />,
  Label: ({ children, ...props }: { children?: ReactNode; [key: string]: any }) => <label {...props}>{children}</label>,
  ListaSkeleton: () => <p>Carregando…</p>,
  Modal: ({ open, title, children, footer }: { open: boolean; title: string; children?: ReactNode; footer?: ReactNode }) => (
    open ? <div role="dialog" aria-label={title}>{children}{footer}</div> : null
  ),
  Textarea: (props: { value?: string; onChange?: (event: ChangeEvent<HTMLTextAreaElement>) => void; [key: string]: any }) => <textarea {...props} />,
  Paginacao: () => null,
  Tabs: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  TabsContent: ({ children, value }: { children?: ReactNode; value: string }) => <section data-tab={value}>{children}</section>,
  TabsList: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ children }: { children?: ReactNode }) => <button type="button">{children}</button>,
}));

vi.mock('@/cad/components/PageHeader', () => ({
  PageHeader: ({ titulo, acoes }: { titulo: string; acoes?: ReactNode }) => (
    <header><h1>{titulo}</h1><div>{acoes}</div></header>
  ),
}));

vi.mock('@/cad/components/QuickActions', () => ({
  AbrirMapaLink: () => null,
  AvisarAgendamentoLink: () => null,
}));

vi.mock('@/cad/components/StatusBadges', () => ({
  TempoEsperaBadge: () => null,
  VisitStatusBadge: () => null,
}));

vi.mock('@/cad/lib/export', () => ({
  exportarPdf: vi.fn(),
}));

vi.mock('@/cad/features/citizens/CitizenForm', () => ({
  CitizenForm: ({
    citizen,
    address,
    onSubmit,
    onSaved,
  }: {
    citizen?: unknown;
    address?: { id: string } | null;
    onSubmit: (values: { full_name: string }) => Promise<boolean | void> | boolean | void;
    onSaved?: () => void;
  }) => (
    <div
      data-testid={citizen ? 'citizen-edit-form' : 'citizen-create-form'}
      data-address-id={address?.id ?? 'none'}
    >
      <button
        type="button"
        onClick={async () => {
          const persisted = await onSubmit({ full_name: 'Pessoa de teste' });
          if (persisted === true || persisted === false) onSaved?.();
        }}
      >
        {citizen ? 'Salvar edição de teste' : 'Confirmar cadastro de teste'}
      </button>
    </div>
  ),
}));

import { CitizensPage } from '@/cad/features/citizens/CitizensPage';
import { CitizenDetailPage } from '@/cad/features/citizens/CitizenDetailPage';

const citizen = {
  id: 'citizen-existing-1',
  full_name: 'Ana Maria da Silva',
  cpf: '12345678901',
  nis: '12345678901',
  birth_date: '1980-04-12',
  mobile: '93999990000',
  phone: '',
  notes: '',
  active: true,
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-02T10:00:00.000Z',
  cadunico_last_updated_at: null,
  social_benefits: [],
};

const address = {
  id: 'address-1',
  citizen_id: citizen.id,
  is_current: true,
  street_type: 'Rua',
  street: 'Do Comércio',
  number: '100',
  complement: '',
  neighborhood: 'Centro',
  city: 'Oriximiná',
  state: 'PA',
  created_at: '2026-12-01T10:00:00.000Z',
};

function configureQueries() {
  mocks.citizensQuery = {
    data: {
      items: [{
        ...citizen,
        cadunico_last_updated_at: null,
      }],
      total: 1,
    },
    isLoading: false,
    isError: false,
    error: null,
  };
  mocks.citizen360Query = {
    data: {
      citizen,
      addresses: [address],
      cases: [],
      events: [],
      visits: [],
      dependents: [],
    },
    isLoading: false,
    isError: false,
    error: null,
  };
  mocks.citizenCurrentAddressQuery = {
    data: address,
    isLoading: false,
    isError: false,
    error: null,
  };
}

describe('Fluxo de usabilidade da Ficha 360°', () => {
  beforeEach(() => {
    mocks.canWrite = true;
    mocks.canManage = true;
    mocks.citizensHook.mockClear();
    mocks.citizenIdFromRoute = citizen.id;
    mocks.navigate.mockReset();
    mocks.createCitizen.mockReset().mockResolvedValue({ id: 'citizen-created-123' });
    mocks.updateCitizen.mockReset().mockResolvedValue(citizen);
    mocks.deleteCitizen.mockReset().mockImplementation((_input: unknown, callbacks?: { onSuccess?: () => void }) => callbacks?.onSuccess?.());
    mocks.restoreCitizen.mockReset().mockImplementation((_id: string) => undefined);
    mocks.saveDependent.mockReset().mockResolvedValue(undefined);
    mocks.deleteDependent.mockReset();
    configureQueries();
  });

  it('redireciona para a Ficha 360° após cadastrar um cidadão online', async () => {
    render(<CitizensPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Novo cidadão' }));
    expect(screen.getByRole('dialog', { name: 'Novo cidadão' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cadastro de teste' }));

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/cidadaos/citizen-created-123');
    });
    expect(screen.queryByRole('dialog', { name: 'Novo cidadão' })).not.toBeInTheDocument();
  });

  it('fecha o modal sem redirecionar quando o cadastro fica pendente offline', async () => {
    mocks.createCitizen.mockResolvedValueOnce({ id: 'pendente-citizen-123' });
    render(<CitizensPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Novo cidadão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cadastro de teste' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Novo cidadão' })).not.toBeInTheDocument();
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('abre a Ficha 360° ao clicar no nome do cidadão na tabela', () => {
    render(<CitizensPage />);

    expect(screen.getByRole('link', { name: citizen.full_name })).toHaveAttribute(
      'href',
      `/cidadaos/${citizen.id}`,
    );
    expect(screen.getByRole('link', { name: 'Ficha 360°' })).toHaveAttribute(
      'href',
      `/cidadaos/${citizen.id}`,
    );
  });

  it('permite editar diretamente na listagem desktop e mobile usando o endereço atual', async () => {
    render(<CitizensPage />);

    const botoesEditar = screen.getAllByRole('button', { name: 'Editar' });
    expect(botoesEditar).toHaveLength(2);
    fireEvent.click(botoesEditar[0]!);

    expect(screen.getByRole('dialog', { name: 'Editar cidadão' })).toBeInTheDocument();
    expect(screen.getByTestId('citizen-edit-form')).toHaveAttribute('data-address-id', address.id);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar edição de teste' }));

    await waitFor(() => {
      expect(mocks.updateCitizen).toHaveBeenCalledWith({
        id: citizen.id,
        values: { full_name: 'Pessoa de teste' },
      });
      expect(screen.queryByRole('dialog', { name: 'Editar cidadão' })).not.toBeInTheDocument();
    });
  });

  it('envia um cidadão à lixeira somente após informar o motivo', () => {
    render(<CitizensPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Excluir' })[0]!);
    expect(screen.getByRole('dialog', { name: 'Enviar cidadão para a lixeira' })).toBeInTheDocument();

    const confirm = screen.getByRole('button', { name: 'Confirmar exclusão' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Motivo da exclusão'), { target: { value: 'Cadastro duplicado' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);

    expect(mocks.deleteCitizen).toHaveBeenCalledWith(
      { id: citizen.id, reason: 'Cadastro duplicado' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(screen.queryByRole('dialog', { name: 'Enviar cidadão para a lixeira' })).not.toBeInTheDocument();
  });

  it('exibe a lixeira e permite restaurar registros para usuários que podem gerenciar', () => {
    mocks.citizensQuery.data.items = [{
      ...citizen,
      deleted_at: '2026-12-20T10:00:00.000Z',
      deleted_reason: 'Cadastro duplicado',
    }];
    render(<CitizensPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Lixeira' }));
    expect(mocks.citizensHook).toHaveBeenLastCalledWith('', 1, 20, false, true, undefined);
    expect(screen.getByText(/Cadastro duplicado/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Restaurar' })[0]!);
    expect(mocks.restoreCitizen).toHaveBeenCalledWith(citizen.id);
  });

  it('não apresenta lixeira nem ação de exclusão para quem não pode gerenciar', () => {
    mocks.canManage = false;
    render(<CitizensPage />);
    expect(screen.queryByRole('button', { name: 'Lixeira' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
  });

  it('oculta a edição direta da listagem quando o usuário não tem permissão de escrita', () => {
    mocks.canWrite = false;
    render(<CitizensPage />);

    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ficha 360°' })).toHaveAttribute(
      'href',
      `/cidadaos/${citizen.id}`,
    );
  });

  it('abre o modal de edição pelos botões internos de dados pessoais e endereço', () => {
    render(<CitizenDetailPage />);

    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Editar dados pessoais' }));
    expect(screen.getByRole('dialog', { name: 'Editar cidadão' })).toBeInTheDocument();
    expect(screen.getByTestId('citizen-edit-form')).toBeInTheDocument();
  });

  it('mantém o atalho de edição do endereço ligado ao mesmo modal de edição', () => {
    render(<CitizenDetailPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Editar endereço' }));
    expect(screen.getByRole('dialog', { name: 'Editar cidadão' })).toBeInTheDocument();
    expect(screen.getByTestId('citizen-edit-form')).toBeInTheDocument();
  });

  it('mantém contraste adequado nos botões de ação do cabeçalho da Ficha 360°', () => {
    render(<CitizenDetailPage />);

    const linkAgendar = screen.getByRole('link', { name: /Agendar Visita \/ Atendimento/ });
    expect(linkAgendar.parentElement).toHaveClass('text-white');

    const exportar = screen.getByRole('button', { name: 'Exportar PDF' });
    expect(exportar).toHaveClass('border-brand-300', 'text-brand-700');
  });

  it('exibe modo somente leitura e oculta controles de edição sem permissão municipal', () => {
    mocks.canWrite = false;
    render(<CitizenDetailPage />);

    expect(screen.getByText('Modo somente leitura · Edição permitida apenas para operadores municipais')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar dados pessoais' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar endereço' })).not.toBeInTheDocument();
  });
});
