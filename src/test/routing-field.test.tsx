import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Visit } from '@/cad/lib/types';
import { groupVisitsByNeighborhood, sortVisitsForRoute } from '@/cad/features/routing/routing-utils';

const mocks = vi.hoisted(() => ({
  canWrite: true,
  moduleEnabled: false,
  visits: [] as any[],
  team: [] as any[],
  sessionUserId: 'profile-1',
  registerVisit: vi.fn(),
  useVisits: vi.fn(),
}));

vi.mock('@/cad/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    canWrite: mocks.canWrite,
    sessao: { user: { id: mocks.sessionUserId } },
    perfil: { organization: { id: 'org-1', name: 'Prefeitura Municipal', city: 'Oriximiná', state: 'PA' } },
  }),
}));

vi.mock('@/cad/features/hooks', () => ({
  useVisits: (...args: unknown[]) => {
    mocks.useVisits(...args);
    return { data: mocks.visits, isLoading: false, isError: false, error: null };
  },
  useTeam: () => ({ data: mocks.team }),
  useOrganization: () => ({ data: { id: 'org-1', name: 'Prefeitura Municipal', city: 'Oriximiná', state: 'PA' } }),
  useLookups: () => ({ data: [] }),
  useRegisterVisitResult: () => ({ mutateAsync: mocks.registerVisit, isPending: false }),
}));

vi.mock('@/cad/components/ui', () => ({
  Badge: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <span {...props}>{children}</span>,
  Button: ({ children, onClick, disabled, type = 'button', ...props }: { children?: ReactNode; onClick?: () => void; disabled?: boolean; type?: 'button' | 'submit'; [key: string]: unknown }) => (
    <button type={type} onClick={onClick} disabled={disabled} {...props}>{children}</button>
  ),
  Card: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <section {...props}>{children}</section>,
  CardContent: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <div {...props}>{children}</div>,
  EmptyState: ({ titulo, descricao }: { titulo: string; descricao?: string }) => <div><strong>{titulo}</strong><p>{descricao}</p></div>,
  Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
  Label: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <label {...props}>{children}</label>,
  ListaSkeleton: () => <p>Carregando…</p>,
  Modal: ({ open, title, children }: { open: boolean; title: string; children?: ReactNode }) => open ? <div role="dialog" aria-label={title}>{children}</div> : null,
  Select: ({ value, onValueChange, options, ...props }: { value: string; onValueChange: (value: string) => void; options: Array<{ value: string; label: string }>; [key: string]: unknown }) => (
    <select value={value} onChange={(event) => onValueChange(event.target.value)} {...props}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  ),
  Textarea: (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...props} />,
}));

vi.mock('@/cad/components/PageHeader', () => ({
  PageHeader: ({ titulo, acoes }: { titulo: string; acoes?: ReactNode }) => <header><h1>{titulo}</h1>{acoes}</header>,
}));

vi.mock('@/cad/components/SignaturePad', () => ({
  SignaturePad: () => <div data-testid="signature-pad" />,
}));

import { RoutingPage } from '@/cad/features/routing/RoutingPage';
import { ModuleAccessGate } from '@/cad/components/ModuleAccessGate';
import { hojeISO } from '@/cad/lib/utils';

function makeVisit(input: {
  id: string;
  neighborhood: string;
  street: string;
  number: string;
  status?: Visit['status'];
  latitude?: number | null;
  longitude?: number | null;
}): Visit {
  const today = hojeISO();
  return {
    id: input.id,
    organization_id: 'org-1',
    case_id: `case-${input.id}`,
    appointment_id: null,
    interviewer_id: 'team-1',
    scheduled_date: today,
    scheduled_time: '09:00',
    actual_date: null,
    status: input.status ?? 'agendado',
    notes: null,
    created_by: null,
    created_at: `${today}T08:00:00.000Z`,
    updated_at: `${today}T08:00:00.000Z`,
    case_item: {
      id: `case-${input.id}`,
      protocol: `PROTO-${input.id}`,
      case_type: 'atualizacao',
      citizen_id: `citizen-${input.id}`,
      result: null,
      visit_status: input.status ?? 'agendado',
      citizen: {
        id: `citizen-${input.id}`,
        full_name: `Família ${input.id}`,
        cpf: '12345678901',
        nis: '12345678901',
        phone: '93999990000',
        mobile: '93999990000',
        birth_date: '1980-01-01',
      },
      address: {
        id: `address-${input.id}`,
        citizen_id: `citizen-${input.id}`,
        neighborhood: input.neighborhood,
        street_type: 'Rua',
        street: input.street,
        number: input.number,
        complement: 'Próximo à escola',
        city: 'Oriximiná',
        state: 'PA',
        is_current: true,
        created_at: `${today}T08:00:00.000Z`,
        created_by: null,
      },
    },
    member: { id: 'team-1', full_name: 'Entrevistadora Maria' },
    result_item: input.status === 'realizado'
      ? {
          id: `result-${input.id}`,
          visit_id: input.id,
          result: 'realizada',
          notes: null,
          created_by: null,
          created_by_name: null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          created_at: `${today}T10:00:00.000Z`,
        }
      : null,
  };
}

describe('Roteirização e operação de campo', () => {
  beforeEach(() => {
    mocks.canWrite = true;
    mocks.moduleEnabled = false;
    mocks.visits = [
      makeVisit({ id: 'centro-10', neighborhood: 'Centro', street: 'Rua das Flores', number: '10' }),
      makeVisit({ id: 'centro-2', neighborhood: 'Centro', street: 'Rua das Flores', number: '2' }),
      makeVisit({ id: 'alto-1', neighborhood: 'Alto Alegre', street: 'Avenida Central', number: '1' }),
      makeVisit({ id: 'centro-done', neighborhood: 'Centro', street: 'Rua do Comércio', number: '5', status: 'realizado', latitude: -1.76, longitude: -55.86 }),
    ];
    mocks.team = [{ id: 'team-1', profile_id: 'profile-1', full_name: 'Entrevistadora Maria', role_title: 'Visitadora', active: true }];
    mocks.registerVisit.mockReset().mockResolvedValue({ id: 'result-new' });
    mocks.useVisits.mockClear();
  });

  it('agrupa por bairro e ordena bairros pela concentração pendente e paradas por logradouro/número', () => {
    const clusters = groupVisitsByNeighborhood(mocks.visits as Visit[]);
    expect(clusters.map((cluster) => [cluster.neighborhood, cluster.pendingCount])).toEqual([
      ['Centro', 2],
      ['Alto Alegre', 1],
    ]);

    const centro = clusters[0]!;
    expect(sortVisitsForRoute(centro.visits).map((visit) => visit.id)).toEqual([
      'centro-2',
      'centro-10',
      'centro-done',
    ]);
  });

  it('renderiza navegação do Google Maps com o endereço completo codificado', () => {
    render(<RoutingPage />);
    const link = screen.getAllByRole('link', { name: /Navegar no Mapa/i })[0]!;
    expect(link).toHaveAttribute('href', expect.stringContaining('google.com/maps/search/?api=1&query='));
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain('Rua Rua das Flores');
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain('Próximo à escola');
  });

  it('bloqueia o recurso quando o módulo GPS não está habilitado', () => {
    render(
      <ModuleAccessGate module="module_field_gps" label="Roteirização e GPS em campo">
        <RoutingPage />
      </ModuleAccessGate>,
    );
    expect(screen.getByText('Roteirização e GPS em campo não está habilitado')).toBeInTheDocument();
    expect(screen.queryByText('Sequência das paradas')).not.toBeInTheDocument();
  });

  it('exibe métricas de visitas concluídas e pendentes', () => {
    render(<RoutingPage />);
    expect(screen.getByText('Concluídas / pendentes')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText(/2s*/s*3/)).toBeInTheDocument();
    expect(screen.getByText('Conclusões com GPS')).toBeInTheDocument();
  });
});
