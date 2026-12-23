import { useEffect, useRef } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { createCadUser } from '@/lib/cad-users.functions';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
  AppRole,
  CaseFilters,
  CaseFormValues,
  CitizenFormValues,
  DashboardFilters,
  LookupOption,
  Organization,
  VisitStatus,
} from '@/cad/lib/types';
import * as api from './api';
import type { CadUnicoStatusFilter } from '@/cad/features/goals/goals-utils';
import { novoIdempotencyKey } from '@/cad/lib/idempotency';
import { supabase } from '@/cad/lib/supabase';
import {
  agendamentoPendente,
  casoPendente,
  cidadaoPendente,
  equipePendente,
  estaOnline,
  executarOffline,
  falhaDeRede,
  resultadoPendente,
  type DraftCleanup,
} from './offline';

function useInvalidar() {
  const cliente = useQueryClient();
  return (extra: string[] = []) => {
    const chaves = [
      'dashboard', 'cases', 'case', 'case-events', 'citizens', 'citizen', 'citizen-current-address', 'team',
      'appointments', 'visits', 'pending', 'history', 'audit', 'search',
      'lookups', 'years', 'organization', 'organization-license', 'cadunico-validity', 'team-operational-summary', 'import-batches', 'users', 'notifications', 'relatorio', 'neighborhoods',
      ...extra,
    ];
    chaves.forEach((chave) => void cliente.invalidateQueries({ queryKey: [chave] }));
  };
}

function erroToast(erro: unknown) {
  const msg = erro instanceof Error ? erro.message : 'Erro inesperado.';
  toast.error(msg);
}

/* ------------------------------------------------------------- dashboard --- */

export function useDashboard(filters: DashboardFilters) {
  return useQuery({
    queryKey: ['dashboard', filters],
    queryFn: () => api.getDashboard(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/* ----------------------------------------------------------------- casos --- */

export function useCases(filters: CaseFilters, enabled = true) {
  return useQuery({
    queryKey: ['cases', filters],
    queryFn: () => api.listCases(filters),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useCase(id: string | undefined) {
  return useQuery({ queryKey: ['case', id], queryFn: () => api.getCase(id as string), enabled: Boolean(id) });
}

export function useCaseEvents(id: string | undefined) {
  return useQuery({ queryKey: ['case-events', id], queryFn: () => api.getCaseEvents(id as string), enabled: Boolean(id) });
}

export function useCreateCase(options: { silentSuccess?: boolean } = {}) {
  const invalidar = useInvalidar();
  const envioEmAndamento = useRef<Promise<Awaited<ReturnType<typeof api.createCase>>> | null>(null);
  return useMutation({
    mutationFn: async (input: CaseFormValues | { values: CaseFormValues; draftToClear?: DraftCleanup }) => {
      const values = 'values' in input ? input.values : input;
      const draftToClear = 'values' in input ? input.draftToClear : undefined;
      if (envioEmAndamento.current) return envioEmAndamento.current;
      const requestId = novoIdempotencyKey();
      const envio = executarOffline(
        'createCase',
        draftToClear ? { values, requestId, draftToClear } : { values, requestId },
        () => api.createCase(values, requestId),
        () => casoPendente(values, requestId),
        draftToClear,
      );
      envioEmAndamento.current = envio;
      try {
        return await envio;
      } finally {
        if (envioEmAndamento.current === envio) envioEmAndamento.current = null;
      }
    },
    onSuccess: (caso) => {
      if (!options.silentSuccess) {
        if (caso.id.startsWith('pendente-')) {
          toast.info('Sem conexão: atendimento salvo na fila e será sincronizado ao voltar a internet.');
        } else {
          toast.success(`Caso ${caso.protocol} criado com sucesso.`);
        }
      }
      invalidar();
    },
    onError: erroToast,
  });
}

export function useUpdateCase() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: CaseFormValues }) => {
      const ids = {
        appointmentId: novoIdempotencyKey(),
        visitId: novoIdempotencyKey(),
        resultId: novoIdempotencyKey(),
      };
      return executarOffline(
        'updateCase',
        { id, values, ids },
        () => api.updateCase(id, values, ids),
        () => casoPendente(values, id),
      );
    },
    onSuccess: (caso) => {
      if (caso.id.startsWith('pendente-')) {
        toast.info('Sem conexão: alteração salva na fila e será sincronizada ao voltar a internet.');
      } else {
        toast.success(`Caso ${caso.protocol} atualizado.`);
      }
      invalidar();
    },
    onError: erroToast,
  });
}

export function useDeleteCase() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string | null }) => {
      let enfileirado = false;
      await executarOffline(
        'deleteCase',
        { id, reason },
        async () => {
          await api.deleteCase(id, reason);
        },
        () => {
          enfileirado = true;
        },
      );
      return { enfileirado };
    },
    onSuccess: ({ enfileirado }) => {
      if (enfileirado) toast.info('Sem conexão: exclusão salva na fila para sincronização.');
      else toast.success('Caso excluído logicamente; histórico preservado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useRestoreCase() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (id: string) => {
      let enfileirado = false;
      await executarOffline(
        'restoreCase',
        id,
        async () => {
          await api.restoreCase(id);
        },
        () => {
          enfileirado = true;
        },
      );
      return { enfileirado };
    },
    onSuccess: ({ enfileirado }) => {
      if (enfileirado) toast.info('Sem conexão: restauração salva na fila para sincronização.');
      else toast.success('Caso restaurado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useFindDuplicates() {
  return useMutation({
    mutationFn: async (dados: { cpf: string; fullName: string; birthDate: string | null }) => {
      if (!estaOnline()) return [];
      try {
        return await api.findDuplicates(dados.cpf, dados.fullName, dados.birthDate);
      } catch (erro) {
        if (falhaDeRede(erro)) return [];
        throw erro;
      }
    },
  });
}

/* -------------------------------------------------------------- cidadãos --- */

export function useCitizens(search: string, page: number, pageSize = 20, dueSoon60 = false, includeDeleted = false, cadunicoStatus?: CadUnicoStatusFilter) {
  return useQuery({
    queryKey: ['citizens', search, page, pageSize, dueSoon60, includeDeleted, cadunicoStatus],
    queryFn: () => api.listCitizens(search, page, pageSize, dueSoon60, includeDeleted, cadunicoStatus),
    placeholderData: keepPreviousData,
  });
}

export function useCadUnicoValidityCounts() {
  return useQuery({
    queryKey: ['cadunico-validity'],
    queryFn: api.getCadUnicoValidityCounts,
    staleTime: 60_000,
  });
}

export function useNeighborhoods() {
  return useQuery({ queryKey: ['neighborhoods'], queryFn: api.listNeighborhoods, staleTime: 60_000 });
}

export function useCitizen(id: string | undefined) {
  return useQuery({ queryKey: ['citizen', id], queryFn: () => api.getCitizen(id as string), enabled: Boolean(id) });
}

export function useCitizenCurrentAddress(id: string | undefined) {
  return useQuery({
    queryKey: ['citizen-current-address', id],
    queryFn: () => api.getCitizenCurrentAddress(id as string),
    enabled: Boolean(id),
  });
}

export function useCitizen360(id: string | undefined) {
  return useQuery({ queryKey: ['citizen', '360', id], queryFn: () => api.getCitizen360(id as string), enabled: Boolean(id) });
}

export function useCreateCitizen() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (input: CitizenFormValues | { values: CitizenFormValues; draftToClear?: DraftCleanup }) => {
      const values = 'values' in input ? input.values : input;
      const draftToClear = 'values' in input ? input.draftToClear : undefined;
      return executarOffline(
        'createCitizen',
        draftToClear ? { values, draftToClear } : values,
        () => api.createCitizen(values),
        () => cidadaoPendente(values),
        draftToClear,
      );
    },
    onSuccess: (cidad) => {
      if (cidad.id.startsWith('pendente-')) toast.info('Sem conexão: cidadão salvo na fila de sincronização.');
      else toast.success('Cidadão cadastrado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useDeleteCitizen() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.deleteCitizen(id, reason),
    onSuccess: () => { toast.success('Cidadão enviado para a lixeira. Histórico preservado.'); invalidar(); },
    onError: erroToast,
  });
}

export function useRestoreCitizen() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: api.restoreCitizen,
    onSuccess: () => { toast.success('Cidadão restaurado.'); invalidar(); },
    onError: erroToast,
  });
}

export function useSaveCitizenDependent() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (input: { citizenId: string; values: Pick<import('@/cad/lib/types').CitizenDependent, 'full_name' | 'kinship' | 'cpf' | 'nis' | 'birth_date' | 'is_pcd' | 'is_pregnant'>; dependentId?: string }) => api.saveCitizenDependent(input.citizenId, input.values, input.dependentId),
    onSuccess: () => { toast.success('Membro da família salvo.'); invalidar(); }, onError: erroToast,
  });
}
export function useDeleteCitizenDependent() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: api.deleteCitizenDependent, onSuccess: () => { toast.success('Membro removido.'); invalidar(); }, onError: erroToast });
}
export function useUpdateMonthlyVisitGoal() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (input: { profileId: string; goal: number }) => api.updateMonthlyVisitGoal(input.profileId, input.goal), onSuccess: () => { toast.success('Meta mensal atualizada.'); invalidar(); }, onError: erroToast });
}

export function useUpdateCitizen() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: CitizenFormValues }) =>
      executarOffline('updateCitizen', { id, values }, () => api.updateCitizen(id, values), () => cidadaoPendente(values, id)),
    onSuccess: (cidad) => {
      if (cidad.id.startsWith('pendente-')) toast.info('Sem conexão: alteração do cidadão salva na fila.');
      else toast.success('Cidadão atualizado.');
      invalidar();
    },
    onError: erroToast,
  });
}

/* ----------------------------------------------------------------- equipe -- */

export function useTeam() {
  return useQuery({ queryKey: ['team'], queryFn: api.listTeam, staleTime: 60_000 });
}

export function useTeamOperationalSummary(dateFrom: string, dateTo: string) {
  return useQuery({
    queryKey: ['team-operational-summary', dateFrom, dateTo],
    queryFn: () => api.getTeamOperationalSummary(dateFrom, dateTo),
    enabled: Boolean(dateFrom && dateTo),
    staleTime: 30_000,
  });
}

export function useCreateTeamMember() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (dados: { full_name: string; role_title?: string  | undefined}) =>
      executarOffline('createTeamMember', dados, () => api.createTeamMember(dados), () => equipePendente(dados)),
    onSuccess: (membro) => {
      if (membro.id.startsWith('pendente-')) toast.info('Sem conexão: servidor salvo na fila de sincronização.');
      else toast.success('Servidor cadastrado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useUpdateTeamMember() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, dados }: { id: string; dados: Partial<{ full_name: string; role_title: string | null; active: boolean; profile_id: string | null }> }) => {
      let enfileirado = false;
      await executarOffline(
        'updateTeamMember',
        { id, dados },
        async () => {
          await api.updateTeamMember(id, dados);
        },
        () => {
          enfileirado = true;
        },
      );
      return { enfileirado };
    },
    onSuccess: ({ enfileirado }) => {
      if (enfileirado) toast.info('Sem conexão: alteração do servidor salva na fila.');
      else toast.success('Servidor atualizado.');
      invalidar();
    },
    onError: erroToast,
  });
}

/* ------------------------------------------------------------ agendamentos - */

export function useAppointments(filters: { date?: string | undefined; interviewer_id?: string | undefined; search?: string | undefined; neighborhood?: string | undefined }) {
  return useQuery({
    queryKey: ['appointments', filters],
    queryFn: () => api.listAppointments(filters),
  });
}

export function useAssignCase() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, memberId }: { id: string; memberId: string | null }) => {
      let enfileirado = false;
      await executarOffline(
        'assignCase',
        { id, memberId },
        async () => {
          await api.assignCase(id, memberId);
        },
        () => {
          enfileirado = true;
        },
      );
      return { enfileirado };
    },
    onSuccess: ({ enfileirado }) => {
      if (enfileirado) toast.info('Sem conexão: atribuição salva na fila.');
      else toast.success('Responsável atualizado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useCreateAppointment() {
  const invalidar = useInvalidar();
  const envioEmAndamento = useRef<Promise<Awaited<ReturnType<typeof api.createAppointment>>> | null>(null);
  return useMutation({
    mutationFn: async (dados: { case_id: string; scheduled_date: string; scheduled_time?: string | undefined; assigned_to?: string | undefined; notes?: string | undefined }) => {
      if (envioEmAndamento.current) return envioEmAndamento.current;
      const requestId = novoIdempotencyKey();
      const envio = executarOffline(
        'createAppointment',
        { dados, requestId },
        () => api.createAppointment(dados, requestId),
        () => agendamentoPendente(dados, requestId),
      );
      envioEmAndamento.current = envio;
      try {
        return await envio;
      } finally {
        if (envioEmAndamento.current === envio) envioEmAndamento.current = null;
      }
    },
    onSuccess: (appt) => {
      if (appt.id.startsWith('pendente-')) toast.info('Sem conexão: agendamento salvo na fila.');
      else toast.success('Agendamento criado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useUpdateAppointment() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, dados }: { id: string; dados: Parameters<typeof api.updateAppointment>[1] }) => {
      let enfileirado = false;
      await executarOffline(
        'updateAppointment',
        { id, dados },
        async () => {
          await api.updateAppointment(id, dados);
        },
        () => {
          enfileirado = true;
        },
      );
      return { enfileirado };
    },
    onSuccess: ({ enfileirado }) => {
      if (enfileirado) toast.info('Sem conexão: alteração do agendamento salva na fila.');
      else toast.success('Agendamento atualizado.');
      invalidar();
    },
    onError: erroToast,
  });
}

/* ---------------------------------------------------------------- visitas -- */

export function useVisits(filters: {
  status?: VisitStatus | 'todos' | undefined;
  interviewer_id?: string | undefined;
  date?: string | undefined;
  date_from?: string | undefined;
  date_to?: string | undefined;
  neighborhood?: string | undefined;
  search?: string | undefined;
}, enabled = true) {
  // Contrato legado: metas, roteirização e equipe continuam recebendo o array completo.
  return useQuery({ queryKey: ['visits', filters], queryFn: () => api.listVisits(filters), enabled });
}

export function usePaginatedVisits(
  filters: api.VisitListFilters & { page: number; pageSize: number },
  enabled = true,
) {
  return useQuery({
    queryKey: ['visits', filters],
    queryFn: () => api.listVisits(filters),
    enabled,
  });
}

export function useVisitsExport(filters: Omit<api.VisitListFilters, 'page' | 'pageSize'>) {
  return useQuery({
    queryKey: ['visits-export', filters],
    queryFn: () => api.listVisits(filters),
    enabled: false,
  });
}

export function useVisitsByIds(
  ids: string[],
  filters: Omit<api.VisitListFilters, 'page' | 'pageSize'> = {},
) {
  const idsOrdenados = [...ids].sort();
  return useQuery({
    queryKey: ['visits-selected', idsOrdenados, filters],
    queryFn: () => api.listVisitsByIds(idsOrdenados, filters),
    enabled: idsOrdenados.length > 0,
  });
}

export function useUpdateVisit() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, dados }: { id: string; dados: Parameters<typeof api.updateVisit>[1] }) => {
      let enfileirado = false;
      await executarOffline(
        'updateVisit',
        { id, dados },
        async () => {
          await api.updateVisit(id, dados);
        },
        () => {
          enfileirado = true;
        },
      );
      return { enfileirado };
    },
    onSuccess: ({ enfileirado }) => {
      if (enfileirado) toast.info('Sem conexão: alteração da visita salva na fila.');
      else toast.success('Visita atualizada.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useRegisterVisitResult() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ visitId, result, notes, capture }: { visitId: string; result: string; notes: string | null; capture?: Parameters<typeof api.completeVisitWithResult>[4] }) => {
      const requestId = novoIdempotencyKey();
      return executarOffline(
        'completeVisitWithResult',
        { visitId, status: 'realizado', result, notes, capture, requestId },
        () => api.completeVisitWithResult(visitId, 'realizado', result, notes, capture, requestId),
        () => resultadoPendente(),
      );
    },
    onSuccess: (resultado) => {
      if (resultado.id.startsWith('pendente-')) toast.info('Sem conexão: desfecho, GPS e assinatura da visita salvos juntos na fila criptografada.');
      else toast.success('Desfecho da visita registrado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function usePending() {
  return useQuery({ queryKey: ['pending'], queryFn: api.listPending });
}

/* -------------------------------------------------------------- histórico -- */

export function useCaseEventsList(filters: { search?: string | undefined; page?: number | undefined; page_size?: number  | undefined}) {
  return useQuery({ queryKey: ['history', filters], queryFn: () => api.listCaseEvents(filters), placeholderData: keepPreviousData });
}

export function useAuditLogs() {
  return useQuery({ queryKey: ['audit'], queryFn: api.listAuditLogs });
}

/* ---------------------------------------------------------------- buscas --- */

export function useGlobalSearch(term: string) {
  return useQuery({
    queryKey: ['search', term],
    queryFn: () => api.globalSearch(term),
    enabled: term.trim().length >= 2,
  });
}

/* --------------------------------------------------------- configurações --- */

export function useLookups(category?: string | undefined, onlyActive = true) {
  return useQuery({
    queryKey: ['lookups', category ?? 'all', onlyActive],
    queryFn: () => api.listLookups(category, onlyActive),
    staleTime: 60_000,
  });
}

export function useCreateLookup() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (dados: { category: string; label: string; value?: string | undefined; sort_order?: number  | undefined}) => api.createLookup(dados),
    onSuccess: () => {
      toast.success('Opção cadastrada.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useUpdateLookup() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, dados }: { id: string; dados: Partial<Pick<LookupOption, 'label' | 'value' | 'sort_order' | 'active'>> }) =>
      api.updateLookup(id, dados),
    onSuccess: () => {
      toast.success('Opção atualizada.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useSaveOrganizationSettings() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ category, settings }: {
      category: string;
      settings: { key: string; value: string }[];
    }) => api.saveOrganizationSettings(category, settings),
    onSuccess: () => {
      toast.success('Configuração salva com sucesso.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useSetLookupOptionActive() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ category, label, active }: { category: string; label: string; active: boolean }) =>
      api.setLookupOptionActive(category, label, active),
    onSuccess: () => {
      toast.success('Bairro atualizado no catálogo.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useReferenceYears() {
  return useQuery({ queryKey: ['years'], queryFn: api.listReferenceYears, staleTime: 60_000 });
}

export function useCreateReferenceYear() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ year, label }: { year: number; label?: string  | undefined}) => api.createReferenceYear(year, label),
    onSuccess: () => {
      toast.success('Ano de referência criado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useUpdateReferenceYear() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, dados }: { id: string; dados: Partial<{ label: string | null; active: boolean }> }) =>
      api.updateReferenceYear(id, dados),
    onSuccess: () => {
      toast.success('Ano atualizado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useOrganizationLicenseSummary(enabled = true) {
  return useQuery({
    queryKey: ['organization-license'],
    queryFn: api.getMyOrganizationLicenseSummary,
    enabled,
    staleTime: 30_000,
  });
}

export function useOrganization(enabled = true) {
  return useQuery({ queryKey: ['organization'], queryFn: api.getOrganization, enabled });
}

export function useUpdateOrganization() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (dados: Pick<Organization, 'name' | 'acronym'> & Partial<Pick<Organization, 'prefeitura_cnpj' | 'social_assistance_fund_name' | 'cadunico_total_families' | 'cadunico_manager_name' | 'social_assistance_secretary_name'>>) =>
      api.updateOrganization(dados),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ['organization'] });
      toast.success('Dados institucionais atualizados.');
    },
    onError: erroToast,
  });
}

export function useExportOrganizationBackup() {
  return useMutation({ mutationFn: api.exportOrganizationBackup, onError: erroToast });
}

export function useUpdateOrganizationLogo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (logoUrl: string | null) => api.updateOrganizationLogo(logoUrl),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ['organization'] });
      toast.success('Brasão municipal atualizado.');
    },
    onError: erroToast,
  });
}

/* ------------------------------------------------------------ importação --- */

export function useImportBatches() {
  return useQuery({ queryKey: ['import-batches'], queryFn: api.listImportBatches });
}

export function useImportRows() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ linhas, filename, importedBy }: { linhas: Parameters<typeof api.importRows>[0]; filename: string; importedBy: string }) =>
      api.importRows(linhas, filename, importedBy),
    onSuccess: (batch) => {
      toast.success(`Importação concluída: ${batch.imported_rows} importados, ${batch.duplicate_rows} duplicados, ${batch.error_rows} erros.`);
      invalidar();
    },
    onError: erroToast,
  });
}

/* -------------------------------------------------------------- usuários --- */

export function useUsers(enabled = true) {
  return useQuery({ queryKey: ['users'], queryFn: api.listUsers, enabled });
}

export function useUpdateUser() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, dados }: { id: string; dados: Parameters<typeof api.updateUser>[1] }) => api.updateUser(id, dados),
    onSuccess: () => {
      toast.success('Usuário atualizado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useUpdateUserRole() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: AppRole }) => api.updateUserRole(userId, role),
    onSuccess: () => {
      toast.success('Papel atualizado.');
      invalidar();
    },
    onError: erroToast,
  });
}

export function useCreateUser() {
  const createUser=useServerFn(createCadUser);
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (dados: { full_name: string; email: string; role: Exclude<AppRole, 'super_admin'>; password: string; phone?: string  | undefined}) =>
      createUser({data:{...dados,...(dados.phone ? {phone:dados.phone} : {})}}),
    onSuccess: () => {
      toast.success('Usuário criado.');
      invalidar();
    },
    onError: erroToast,
  });
}

/* ---------------------------------------------------------- notificações --- */

export function useNotifications(enabled = true) {
  const cliente = useQueryClient();
  useEffect(() => {
    if (!enabled || !supabase) return;
    const canal = supabase
      .channel('cad-notifications-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        void cliente.invalidateQueries({ queryKey: ['notifications'] });
      })
      .subscribe();
    return () => {
      if (supabase) void supabase.removeChannel(canal);
    };
  }, [enabled, cliente]);

  return useQuery({
    queryKey: ['notifications'],
    queryFn: api.listNotifications,
    enabled,
    refetchInterval: 30_000,
  });
}

export function useMarkNotificationRead() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => invalidar(),
  });
}
