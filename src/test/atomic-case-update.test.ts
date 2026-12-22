import { describe, expect, it } from 'vitest';
import { executarEtapasComRollback, type EtapaAtualizacao } from '@/cad/features/case-update-transaction';

type Estado = {
  caseDate: string;
  appointments: { id: string; date: string; status: 'agendado' | 'reagendado' | 'cancelado' }[];
  visits: { id: string; appointmentId: string; date: string; status: 'agendado' | 'reagendado' | 'cancelado' }[];
};

function criarEtapas(estado: Estado, falharAoCriarVisita = false): EtapaAtualizacao[] {
  let novoAgendamentoId: string | null = null;
  let novaVisitaId: string | null = null;
  const estadoAnterior = {
    caseDate: estado.caseDate,
    appointments: estado.appointments.map((item) => ({ ...item })),
    visits: estado.visits.map((item) => ({ ...item })),
  };

  return [
    {
      nome: 'atendimento',
      executar: async () => { estado.caseDate = '2026-12-23'; },
      reverter: async () => { estado.caseDate = estadoAnterior.caseDate; },
    },
    {
      nome: 'agendamentos anteriores',
      executar: async () => {
        estado.appointments.forEach((item) => {
          if (item.status === 'agendado') item.status = 'reagendado';
        });
      },
      reverter: async () => {
        for (const anterior of estadoAnterior.appointments) {
          const atual = estado.appointments.find((item) => item.id === anterior.id);
          if (atual) Object.assign(atual, anterior);
          else estado.appointments.push({ ...anterior });
        }
      },
    },
    {
      nome: 'visitas anteriores',
      executar: async () => {
        estado.visits.forEach((item) => {
          if (item.status === 'agendado') item.status = 'reagendado';
        });
      },
      reverter: async () => {
        for (const anterior of estadoAnterior.visits) {
          const atual = estado.visits.find((item) => item.id === anterior.id);
          if (atual) Object.assign(atual, anterior);
          else estado.visits.push({ ...anterior });
        }
      },
    },
    {
      nome: 'novo agendamento',
      executar: async () => {
        novoAgendamentoId = 'appointment-new';
        estado.appointments.push({ id: novoAgendamentoId, date: '2026-12-23', status: 'agendado' });
      },
      reverter: async () => {
        if (novoAgendamentoId) {
          const novo = estado.appointments.find((item) => item.id === novoAgendamentoId);
          if (novo) novo.status = 'cancelado';
        }
      },
    },
    {
      nome: 'nova visita',
      executar: async () => {
        novaVisitaId = 'visit-new';
        estado.visits.push({
          id: novaVisitaId,
          appointmentId: novoAgendamentoId ?? '',
          date: '2026-12-23',
          status: 'agendado',
        });
        if (falharAoCriarVisita) throw new Error('falha simulada após a gravação');
      },
      reverter: async () => {
        if (novaVisitaId) {
          const nova = estado.visits.find((item) => item.id === novaVisitaId);
          if (nova) nova.status = 'cancelado';
        }
      },
    },
  ];
}

describe('integridade da edição de atendimento com reagendamento', () => {
  it('mantém atendimento, novo agendamento e visita vinculados na gravação concluída', async () => {
    const estado: Estado = {
      caseDate: '2026-12-22',
      appointments: [{ id: 'appointment-old', date: '2026-12-22', status: 'agendado' }],
      visits: [{ id: 'visit-old', appointmentId: 'appointment-old', date: '2026-12-22', status: 'agendado' }],
    };

    await executarEtapasComRollback(criarEtapas(estado));

    expect(estado.caseDate).toBe('2026-12-23');
    expect(estado.appointments.find((item) => item.id === 'appointment-old')?.status).toBe('reagendado');
    expect(estado.visits.find((item) => item.id === 'visit-old')?.status).toBe('reagendado');
    expect(estado.appointments.find((item) => item.id === 'appointment-new')).toMatchObject({
      date: '2026-12-23',
      status: 'agendado',
    });
    expect(estado.visits.find((item) => item.id === 'visit-new')).toMatchObject({
      appointmentId: 'appointment-new',
      date: '2026-12-23',
      status: 'agendado',
    });
  });

  it('reverte o atendimento e a agenda se a criação da visita falhar após a gravação', async () => {
    const estado: Estado = {
      caseDate: '2026-12-22',
      appointments: [{ id: 'appointment-old', date: '2026-12-22', status: 'agendado' }],
      visits: [{ id: 'visit-old', appointmentId: 'appointment-old', date: '2026-12-22', status: 'agendado' }],
    };

    await expect(executarEtapasComRollback(criarEtapas(estado, true))).rejects.toThrow(
      'As etapas anteriores foram revertidas',
    );

    expect(estado.caseDate).toBe('2026-12-22');
    expect(estado.appointments.find((item) => item.id === 'appointment-old')?.status).toBe('agendado');
    expect(estado.appointments.find((item) => item.id === 'appointment-new')?.status).toBe('cancelado');
    expect(estado.visits.find((item) => item.id === 'visit-new')?.status).toBe('cancelado');
    expect(estado.appointments.filter((item) => item.status === 'agendado')).toEqual([
      { id: 'appointment-old', date: '2026-12-22', status: 'agendado' },
    ]);
  });
});
