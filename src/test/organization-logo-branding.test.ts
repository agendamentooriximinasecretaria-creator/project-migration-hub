import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  client: null as unknown,
  pdf: null as { save: ReturnType<typeof vi.fn>; addImage: ReturnType<typeof vi.fn> } | null,
  autoTable: vi.fn(),
}));

vi.mock('@/cad/lib/supabase', () => ({
  modoDemo: false,
  exigirSupabase: () => mocks.client,
}));

vi.mock('jspdf', () => ({
  default: class MockJsPDF {
    setFontSize = vi.fn();
    setTextColor = vi.fn();
    setFont = vi.fn();
    text = vi.fn();
    addImage = vi.fn();
    save = vi.fn();
    splitTextToSize = vi.fn((value: string) => value);
    internal = { pages: [null, {}], pageSize: { getHeight: () => 297, getWidth: () => 210 } };
    constructor() { mocks.pdf = this; }
    setPage = vi.fn();
    setDrawColor = vi.fn();
    line = vi.fn();
    rect = vi.fn();
    setFillColor = vi.fn();
  },
}));

vi.mock('jspdf-autotable', () => ({
  default: (...args: unknown[]) => mocks.autoTable(...args),
}));

import { updateOrganizationLogo } from '@/cad/features/api';
import { cadOrganizationSchema, cadOrganizationUpdateSchema } from '@/lib/cad-organization-schema';
import { carregarLogoParaPdf, exportarPdf } from '@/cad/lib/export';
import { isSafeOrganizationLogoUrl } from '@/cad/lib/organization-logo';

const ORGANIZATION_ID = '11111111-1111-4111-8111-111111111111';
const PNG_DATA_URL = 'data:image/png;base64,aGVsbG8=';

function criarEntradaCadastro(logo_url: string | null) {
  return {
    name: 'Prefeitura de Teste',
    slug: 'prefeitura-de-teste',
    state: 'PA',
    idempotency_key: '22222222-2222-4222-8222-222222222222',
    admin_full_name: 'Administrador Municipal',
    admin_email: 'admin@example.test',
    admin_password: 'SenhaForte123456',
    logo_url,
  };
}

function criarEntradaEdicao(logo_url: string | null) {
  return {
    id: ORGANIZATION_ID,
    name: 'Prefeitura de Teste',
    acronym: null,
    city: 'Oriximiná',
    state: 'PA',
    organization_type: 'public' as const,
    plan_id: null,
    plan_name: 'Plano Municipal',
    monthly_fee: 0,
    billing_cycle: 'monthly' as const,
    due_day: 10,
    max_users: 10,
    contract_notes: null,
    logo_url,
  };
}

describe('brasão oficial por organização', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.client = null;
    mocks.pdf = null;
    vi.stubGlobal('Image', class MockImage {
      naturalWidth = 1200;
      naturalHeight = 600;
      width = 1200;
      height = 600;
      crossOrigin: string | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        queueMicrotask(() => {
          if (value.includes('imagem-inexistente')) this.onerror?.();
          else this.onload?.();
        });
      }
    });
    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string, options?: ElementCreationOptions) => {
      if (tagName.toLowerCase() === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ({ clearRect: vi.fn(), drawImage: vi.fn() }),
          toDataURL: () => 'data:image/png;base64,aGVsbG8=',
        } as unknown as HTMLCanvasElement;
      }
      return document.createElementNS('http://www.w3.org/1999/xhtml', tagName, options) as HTMLElement;
    }) as typeof document.createElement);
  });

  it('grava logo_url somente na organização resolvida pela sessão autenticada', async () => {
    const eq = vi.fn(async () => ({ error: null }));
    const update = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ update }));
    const rpc = vi.fn(async () => ({ data: ORGANIZATION_ID, error: null }));
    mocks.client = { rpc, from };
    await updateOrganizationLogo('https://prefeitura.example.test/brasao.png');
    expect(rpc).toHaveBeenCalledWith('fn_current_org');
    expect(from).toHaveBeenCalledWith('organizations');
    expect(update).toHaveBeenCalledWith({ logo_url: 'https://prefeitura.example.test/brasao.png' });
    expect(eq).toHaveBeenCalledWith('id', ORGANIZATION_ID);
  });

  it('aceita somente HTTPS e imagem raster Data URL até 150 KB', () => {
    expect(isSafeOrganizationLogoUrl('https://prefeitura.example.test/brasao.svg')).toBe(true);
    expect(isSafeOrganizationLogoUrl(PNG_DATA_URL)).toBe(true);
    expect(isSafeOrganizationLogoUrl('http://prefeitura.example.test/brasao.png')).toBe(false);
    expect(isSafeOrganizationLogoUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeOrganizationLogoUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeOrganizationLogoUrl('https://usuario:senha@prefeitura.example.test/brasao.png')).toBe(false);
  });

  it('valida URLs seguras nos esquemas de criação e edição do Master', () => {
    expect(cadOrganizationSchema.safeParse(criarEntradaCadastro('https://prefeitura.example.test/brasao.png')).success).toBe(true);
    expect(cadOrganizationSchema.safeParse(criarEntradaCadastro(PNG_DATA_URL)).success).toBe(true);
    expect(cadOrganizationSchema.safeParse(criarEntradaCadastro('http://prefeitura.example.test/brasao.png')).success).toBe(false);
    expect(cadOrganizationSchema.safeParse(criarEntradaCadastro('javascript:alert(1)')).success).toBe(false);
    expect(cadOrganizationUpdateSchema.safeParse(criarEntradaEdicao('https://prefeitura.example.test/brasao.webp')).success).toBe(true);
    expect(cadOrganizationUpdateSchema.safeParse(criarEntradaEdicao('http://prefeitura.example.test/brasao.webp')).success).toBe(false);
  });

  it('carrega imagem CORS e mantém o PDF funcionando quando o endereço está quebrado', async () => {
    const logo = await carregarLogoParaPdf('https://prefeitura.example.test/brasao.png');
    expect(logo).toBe('data:image/png;base64,aGVsbG8=');
    await exportarPdf('relatorio.pdf', 'Relatório municipal', 'Emitido pelo CADvisita', ['Campo'], [['Valor']], 'portrait', 'https://prefeitura.example.test/imagem-inexistente.png');
    expect(mocks.pdf!.save).toHaveBeenCalledWith('relatorio.pdf');
    expect(mocks.pdf!.addImage).not.toHaveBeenCalled();
  });

  it('inclui o brasão carregado no PDF quando a imagem remota está disponível', async () => {
    await exportarPdf('relatorio.pdf', 'Relatório municipal', 'Emitido pelo CADvisita', ['Campo'], [['Valor']], 'portrait', 'https://prefeitura.example.test/brasao.png');
    expect(mocks.pdf!.addImage).toHaveBeenCalledWith('data:image/png;base64,aGVsbG8=', 'PNG', 14, 7, 18, 18);
    expect(mocks.pdf!.save).toHaveBeenCalledOnce();
  });
});
