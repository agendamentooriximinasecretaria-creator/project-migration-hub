import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams, useSearchParams } from '@/lib/cad-navigation';
import {
  AlertTriangle,
  Check,
  ClipboardList,
  MapPin,
  Plus,
  RefreshCw,
  UserRound,
  UserSearch,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  Textarea,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import * as api from '@/cad/features/api';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { modoDemo } from '@/cad/lib/supabase';
import {
  useCase,
  useCitizens,
  useNeighborhoods,
  useCreateCase,
  useFindDuplicates,
  useLookups,
  useReferenceYears,
  useTeam,
  useUpdateCase,
} from '@/cad/features/hooks';
import { caseFormSchema, type CaseFormInput } from '@/cad/lib/schemas';
import { caseCreateDraftKey, hasMeaningfulCaseDraft, type CaseFormDraftPayload } from '@/cad/lib/form-drafts';
import { useCadFormDraft } from '@/cad/features/useCadFormDraft';
import {
  CASE_TYPES,
  CASE_TYPE_LABEL,
  RESULTS,
  SITUATIONS,
  STREET_TYPES,
  VISIT_STATUSES,
} from '@/cad/lib/constants';
import { cn, formatarCpf, hojeISO, idade, mascaraCpf, mascaraTelefone, somenteDigitos } from '@/cad/lib/utils';
import type { CaseFormValues, CaseType, Citizen, DuplicateMatch, ServiceCase, Situation, VisitStatus } from '@/cad/lib/types';

export function paraFormValues(registro: ServiceCase, tipoPadrao: CaseType = 'inclusao'): CaseFormValues {
  return {
    case_type: registro.case_type ?? tipoPadrao,
    reference_year_id: registro.reference_year_id ?? undefined,
    full_name: registro.citizen?.full_name ?? '',
    cpf: registro.citizen?.cpf ? mascaraCpf(registro.citizen.cpf) : '',
    nis: registro.citizen?.nis ?? '',
    birth_date: registro.citizen?.birth_date ?? '',
    mobile: registro.citizen?.mobile ? mascaraTelefone(registro.citizen.mobile) : '',
    phone: registro.citizen?.phone ?? '',
    street_type: registro.address?.street_type ?? '',
    street: registro.address?.street ?? '',
    number: registro.address?.number ?? '',
    complement: registro.address?.complement ?? '',
    neighborhood: registro.address?.neighborhood ?? '',
    appointment_date: registro.appointment_date ?? '',
    appointment_time: registro.appointment_time ?? '',
    situation: registro.situation ?? '',
    visit_status: registro.visit_status,
    observation: registro.observation ?? '',
    result: registro.result ?? '',
    result_detail: registro.result_detail ?? '',
    assigned_to: registro.assigned_to ?? '',
    reception_id: registro.reception_id ?? '',
  };
}

function paraInput(values: CaseFormValues): CaseFormInput {
  return {
    ...values,
    reference_year_id: values.reference_year_id || '',
    situation: values.situation || '',
    cpf: values.cpf || '',
    nis: values.nis || '',
    birth_date: values.birth_date || '',
    mobile: values.mobile || '',
    phone: values.phone || '',
    street_type: values.street_type || '',
    street: values.street || '',
    number: values.number || '',
    complement: values.complement || '',
    neighborhood: values.neighborhood || '',
    appointment_date: values.appointment_date || '',
    appointment_time: values.appointment_time || '',
    observation: values.observation || '',
    result: values.result || '',
    result_detail: values.result_detail || '',
    assigned_to: values.assigned_to || '',
    reception_id: values.reception_id || '',
  };
}

function paraValues(input: CaseFormInput): CaseFormValues {
  return {
    case_type: input.case_type,
    reference_year_id: input.reference_year_id || undefined,
    full_name: input.full_name,
    cpf: input.cpf || '',
    nis: input.nis || '',
    birth_date: input.birth_date || '',
    mobile: input.mobile || '',
    phone: input.phone || '',
    street_type: input.street_type || '',
    street: input.street || '',
    number: input.number || '',
    complement: input.complement || '',
    neighborhood: input.neighborhood || '',
    appointment_date: input.appointment_date || '',
    appointment_time: input.appointment_time || '',
    situation: (input.situation || '') as Situation | '',
    visit_status: input.visit_status as VisitStatus,
    observation: input.observation || '',
    result: input.result || '',
    result_detail: input.result_detail || '',
    assigned_to: input.assigned_to || '',
    reception_id: input.reception_id || '',
  };
}

function opcoesIguais(valorAtual: string | undefined, opcoes: { value: string; label: string }[]) {
  if (!valorAtual) return opcoes;
  if (opcoes.some((o) => o.value === valorAtual)) return opcoes;
  return [...opcoes, { value: valorAtual, label: valorAtual }];
}

export function CaseFormPage() {
  const { id } = useParams();
  const { role, canManage, carregando: carregandoAuth } = useAuth();
  const podeCriarCaso = canManage || role === 'recepcao';
  const editando = Boolean(id);
  const [params] = useSearchParams();
  const navegar = useNavigate();
  const tipoQuery = (params.get('tipo') as CaseType | null) ?? 'inclusao';
  const cidadaoIdQuery = params.get('cidadaoId');

  const { data: existente, isLoading: carregando } = useCase(id);
  const { data: equipe } = useTeam();
  const { data: anos } = useReferenceYears();
  const { data: lookupSituacao } = useLookups('situation');
  const { data: lookupStatus } = useLookups('visit_status');
  const { data: lookupResultado } = useLookups('result');
  const { data: lookupLogradouro } = useLookups('street_type');
  const { data: lookupHorario } = useLookups('appointment_time');

  const criar = useCreateCase({ silentSuccess: true });
  const atualizar = useUpdateCase();
  const duplicidade = useFindDuplicates();
  const [duplicatas, setDuplicatas] = useState<DuplicateMatch[]>([]);
  const [analisou, setAnalisou] = useState(false);
  const [enderecoCarregado, setEnderecoCarregado] = useState(false);
  const vinculacaoAtual = useRef(0);
  const { data: bairros = [] } = useNeighborhoods();
  const [bairroNovoConfirmado, setBairroNovoConfirmado] = useState<string | null>(null);

  /* busca de cidadão já cadastrado */
  const [buscaCidadao, setBuscaCidadao] = useState('');
  const buscaCidadaoRef = useRef<HTMLInputElement | null>(null);
  const [buscaCidadaoAplicada, setBuscaCidadaoAplicada] = useState('');
  const { data: cidadasEncontrados } = useCitizens(buscaCidadaoAplicada, 1, 8);
  const [cidadaoVinculado, setCidadaoVinculado] = useState<Citizen | null>(null);
  const dataPadraoRascunho = useRef(hojeISO()).current;

  useEffect(() => {
    const t = window.setTimeout(() => setBuscaCidadaoAplicada(buscaCidadao), 300);
    return () => window.clearTimeout(t);
  }, [buscaCidadao]);

  const valoresIniciais = useMemo<CaseFormInput>(() => ({
    case_type: tipoQuery,
    reference_year_id: '',
    full_name: '',
    cpf: '',
    nis: '',
    birth_date: '',
    mobile: '',
    phone: '',
    street_type: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    appointment_date: dataPadraoRascunho,
    appointment_time: '',
    situation: '',
    visit_status: 'agendado',
    observation: '',
    result: '',
    result_detail: '',
    assigned_to: '',
    reception_id: '',
  }), [dataPadraoRascunho, tipoQuery]);

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CaseFormInput>({
    resolver: zodResolver(caseFormSchema),
    defaultValues: valoresIniciais,
  });

  const tipoRascunho = tipoQuery === 'atualizacao' ? 'atualizacao' : 'inclusao';
  const chaveRascunho = useMemo(
    () => caseCreateDraftKey(tipoRascunho, cidadaoIdQuery),
    [tipoRascunho, cidadaoIdQuery],
  );
  const valoresParaRascunho = useWatch({ control });
  const payloadRascunho = useMemo<CaseFormDraftPayload>(
    () => ({
      values: valoresParaRascunho,
      linkedCitizenId: cidadaoVinculado?.id ?? null,
    }),
    [valoresParaRascunho, cidadaoVinculado?.id],
  );
  const restaurarRascunho = useCallback(async (payload: CaseFormDraftPayload): Promise<CaseFormDraftPayload> => {
    let cidadao: Citizen | null = null;
    if (payload.linkedCitizenId) {
      cidadao = await api.getCitizen(payload.linkedCitizenId);
    }
    const values: CaseFormInput = {
      ...valoresIniciais,
      ...payload.values,
      case_type: payload.values.case_type ?? valoresIniciais.case_type,
      full_name: payload.values.full_name ?? valoresIniciais.full_name,
      visit_status: payload.values.visit_status ?? valoresIniciais.visit_status,
    };
    reset(values);
    setCidadaoVinculado(cidadao);
    setEnderecoCarregado(Boolean(cidadao));
    setDuplicatas([]);
    setAnalisou(false);
    return { values, linkedCitizenId: payload.linkedCitizenId };
  }, [reset, valoresIniciais]);
  const rascunho = useCadFormDraft({
    enabled: !editando && !modoDemo && podeCriarCaso,
    formType: 'case-create',
    draftKey: chaveRascunho,
    payload: payloadRascunho,
    hasContent: (payload) => hasMeaningfulCaseDraft(payload.values, dataPadraoRascunho, tipoRascunho) || Boolean(payload.linkedCitizenId),
    onRestore: restaurarRascunho,
  });

  const bairroDigitado = (watch('neighborhood') ?? '').trim().toLocaleUpperCase('pt-BR');
  const bairroJaCadastrado = bairros.some((bairro) => bairro.trim().toLocaleUpperCase('pt-BR') === bairroDigitado);

  useEffect(() => {
    if (existente) {
      reset(paraInput(paraFormValues(existente, tipoQuery)));
      setCidadaoVinculado(existente.citizen ?? null);
      setEnderecoCarregado(Boolean(existente.address));
    }
  }, [existente, reset, tipoQuery]);

  const situacaoAtual = watch('situation') || '';
  const baseSituacao = lookupSituacao?.length
    ? lookupSituacao.map((l) => ({ value: l.value, label: l.label }))
    : SITUATIONS.map((s) => ({ value: s.value, label: s.label }));
  const opSituacao = situacaoAtual ? opcoesIguais(situacaoAtual, baseSituacao) : baseSituacao;
  const opStatus = lookupStatus?.length
    ? lookupStatus.map((l) => ({ value: l.value, label: l.label }))
    : VISIT_STATUSES.map((s) => ({ value: s.value, label: s.label }));
  const opResultado = lookupResultado?.length
    ? lookupResultado.map((l) => ({ value: l.value, label: l.label }))
    : RESULTS.map((r) => ({ value: r.value, label: r.label }));
  const opLogradouro = lookupLogradouro?.length
    ? lookupLogradouro.map((l) => ({ value: l.value, label: l.label }))
    : STREET_TYPES.map((s) => ({ value: s, label: s }));
  const opHorario = lookupHorario?.length
    ? lookupHorario.map((l) => ({ value: l.value, label: l.label }))
    : ['08:00', '09:00', '10:00', '14:00', '15:00'].map((h) => ({ value: h, label: h }));

  async function vincularCidadao(cidad: Citizen) {
    const token = ++vinculacaoAtual.current;
    setCidadaoVinculado(cidad);
    setEnderecoCarregado(false);
    setBuscaCidadao('');
    setBuscaCidadaoAplicada('');
    setValue('full_name', cidad.full_name, { shouldValidate: true });
    setValue('cpf', cidad.cpf ? mascaraCpf(cidad.cpf) : '');
    setValue('nis', cidad.nis ?? '');
    setValue('birth_date', cidad.birth_date ?? '');
    setValue('mobile', cidad.mobile ? mascaraTelefone(cidad.mobile) : '');
    setValue('phone', cidad.phone ? mascaraTelefone(cidad.phone) : '');
    setValue('street_type', '');
    setValue('street', '');
    setValue('number', '');
    setValue('complement', '');
    setValue('neighborhood', '');
    setDuplicatas([]);
    setAnalisou(false);
    try {
      const endereco = await api.getCitizenCurrentAddress(cidad.id);
      if (token !== vinculacaoAtual.current || !endereco) return;
      setValue('street_type', endereco.street_type ?? '');
      setValue('street', endereco.street ?? '');
      setValue('number', endereco.number ?? '');
      setValue('complement', endereco.complement ?? '');
      setValue('neighborhood', endereco.neighborhood ?? '');
      setEnderecoCarregado(true);
    } catch {
      if (token === vinculacaoAtual.current) toast.warning('Não foi possível carregar o endereço automaticamente. Confira o endereço antes de salvar.');
    }
  }

  useEffect(() => {
    if (!cidadaoIdQuery || editando || !podeCriarCaso || !rascunho.ready || rascunho.restored) return;
    let ativo = true;
    api.getCitizen(cidadaoIdQuery)
      .then((cidadao) => {
        if (ativo) void vincularCidadao(cidadao);
      })
      .catch(() => {
        if (ativo) toast.error('Não foi possível carregar o cidadão selecionado. Verifique seu acesso e tente novamente.');
      });
    return () => {
      ativo = false;
    };
  }, [cidadaoIdQuery, editando, podeCriarCaso, rascunho.ready, rascunho.restored]);

  function iniciarNovoCidadao() {
    vinculacaoAtual.current += 1;
    setCidadaoVinculado(null);
    setEnderecoCarregado(false);
    setValue('full_name', '');
    setValue('cpf', '');
    setValue('nis', '');
    setValue('birth_date', '');
    setValue('mobile', '');
    setValue('phone', '');
    setValue('street_type', '');
    setValue('street', '');
    setValue('number', '');
    setValue('complement', '');
    setValue('neighborhood', '');
  }

  async function verificarDuplicidade() {
    const cpf = watch('cpf') || '';
    const nome = watch('full_name') || '';
    const nascimento = watch('birth_date') || '';
    if (somenteDigitos(cpf).length === 11 || (nome.trim().length >= 3 && nascimento)) {
      const achados = await duplicidade.mutateAsync({ cpf, fullName: nome, birthDate: nascimento || null });
      const filtrados = editando && existente?.citizen?.id ? achados.filter((a) => a.id !== existente.citizen?.id) : achados;
      setDuplicatas(filtrados);
      setAnalisou(true);
    }
  }

  async function aoEnviar(input: CaseFormInput, continuarNaFila = false) {
    if (!editando && !podeCriarCaso) {
      toast.error('Somente gestão ou recepção pode criar novos atendimentos.');
      return;
    }
    const values = { ...paraValues(input), ...(cidadaoVinculado ? { citizen_id: cidadaoVinculado.id } : {}) };
    try {
      const salvo = editando && id
        ? await atualizar.mutateAsync({ id, values })
        : await criar.mutateAsync({
          values,
          draftToClear: {
            formType: 'case-create',
            draftKey: chaveRascunho,
            expectedRevision: rascunho.revision,
          },
        });

      if (salvo.id.startsWith('pendente-')) {
        toast.info('Sem conexão: atendimento salvo na fila e será sincronizado quando a internet voltar.');
        if (!continuarNaFila) {
          rascunho.suspend();
          navegar(tipoQuery === 'atualizacao' ? '/atualizacoes' : '/inclusoes');
        }
        return;
      }

      if (!editando) {
        toast.success(continuarNaFila
          ? `Atendimento registrado com sucesso! Protocolo: ${salvo.protocol}`
          : `Caso ${salvo.protocol} criado com sucesso.`);
        try {
          const removed = await rascunho.clear();
          if (!removed) toast.warning('O rascunho foi atualizado em outra aba e foi mantido por segurança.');
        } catch {
          toast.warning('O atendimento foi salvo, mas não foi possível remover o rascunho antigo.');
        }
      }

      if (continuarNaFila && !editando) {
        rascunho.resume();
        reset({
          case_type: input.case_type,
          reference_year_id: input.reference_year_id || '',
          full_name: '',
          cpf: '',
          nis: '',
          birth_date: '',
          mobile: '',
          phone: '',
          street_type: '',
          street: '',
          number: '',
          complement: '',
          neighborhood: '',
          appointment_date: input.appointment_date || hojeISO(),
          appointment_time: '',
          situation: '',
          visit_status: 'agendado',
          observation: '',
          result: '',
          result_detail: '',
          assigned_to: '',
          reception_id: '',
        });
        vinculacaoAtual.current += 1;
        setCidadaoVinculado(null);
        setEnderecoCarregado(false);
        setBuscaCidadao('');
        setBuscaCidadaoAplicada('');
        setDuplicatas([]);
        setAnalisou(false);
        setBairroNovoConfirmado(null);
        window.setTimeout(() => buscaCidadaoRef.current?.focus(), 0);
        return;
      }

      navegar(`/casos/${salvo.id}`);
    } catch {
      // A mensagem de erro é exibida pela mutation.
      if (!editando) void rascunho.flush();
    }
  }

  if (!editando && carregandoAuth) {
    return (
      <>
        <PageHeader titulo="Validando acesso…" voltarPara={tipoQuery === 'atualizacao' ? '/atualizacoes' : '/inclusoes'} />
        <Card><CardContent className="p-6 text-sm text-muted-foreground">Validando suas permissões…</CardContent></Card>
      </>
    );
  }

  if (!editando && !podeCriarCaso) {
    return (
      <>
        <PageHeader titulo="Acesso restrito" voltarPara={tipoQuery === 'atualizacao' ? '/atualizacoes' : '/inclusoes'} />
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            A criação de novos atendimentos é exclusiva da gestão e da recepção. Você continua podendo consultar e atualizar os atendimentos atribuídos ao seu usuário.
          </CardContent>
        </Card>
      </>
    );
  }

  if (editando && carregando) {
    return (
      <>
        <PageHeader titulo="Carregando atendimento…" voltarPara={tipoQuery === 'atualizacao' ? '/atualizacoes' : '/inclusoes'} />
        <Card><CardContent className="p-6 text-sm text-muted-foreground">Carregando…</CardContent></Card>
      </>
    );
  }

  const preparando = isSubmitting || criar.isPending || atualizar.isPending;
  const tipoAtual = watch('case_type');

  return (
    <>
      <PageHeader
        voltarPara={editando ? `/casos/${id}` : tipoQuery === 'atualizacao' ? '/atualizacoes' : '/inclusoes'}
        titulo={editando ? 'Editar atendimento' : 'Novo atendimento'}
        descricao={
          editando
            ? `Protocolo ${existente?.protocol ?? ''}`
            : 'Ordem de serviço: 1) cidadão, 2) endereço, 3) agendamento, 4) resultado.'
        }
      />

      {!editando ? (
        <div className="mb-3 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs" role="status" aria-live="polite">
          {rascunho.status === 'loading' ? 'Verificando rascunho salvo…' : null}
          {rascunho.status === 'idle' ? (modoDemo ? 'Modo demonstração: rascunhos não são sincronizados.' : 'O preenchimento será salvo automaticamente como rascunho.') : null}
          {rascunho.restored ? 'Rascunho recuperado. Você pode continuar de onde parou.' : null}
          {rascunho.status === 'pending' || rascunho.status === 'saving' ? 'Salvando rascunho…' : null}
          {rascunho.status === 'saved' && !rascunho.restored ? 'Rascunho salvo automaticamente.' : null}
          {rascunho.status === 'offline-saved' ? 'Rascunho salvo neste dispositivo. Será sincronizado quando a internet voltar.' : null}
          {rascunho.status === 'error' ? (
            <span className="flex flex-wrap items-center gap-2 text-rose-700">
              Não foi possível confirmar o salvamento automático.
              <button type="button" className="font-semibold underline" onClick={rascunho.retry}>Tentar novamente</button>
            </span>
          ) : null}
          {rascunho.status === 'conflict' ? 'Este rascunho foi alterado em outra aba. Seus dados nesta tela não serão sobrescritos; recarregue somente depois de decidir qual versão usar.' : null}
        </div>
      ) : null}
      <form onSubmit={handleSubmit((input) => aoEnviar(input, false))} className="space-y-4" noValidate>
        <fieldset disabled={!editando && !rascunho.ready} className="m-0 min-w-0 space-y-4 border-0 p-0">
        {/* ETAPA 0 — tipo */}
        <Card className="border-brand-200 dark:border-slate-700">
          <CardContent className="flex flex-wrap items-end gap-4 p-4">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label>Tipo de atendimento *</Label>
              <Controller
                control={control}
                name="case_type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} options={CASE_TYPES.map((t) => ({ value: t.value, label: t.label }))} />
                )}
              />
            </div>
            <div className="min-w-[200px] flex-1 space-y-1.5">
              <Label>Ano de referência</Label>
              <Controller
                control={control}
                name="reference_year_id"
                render={({ field }) => (
                  <Select
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                    options={(anos ?? []).map((y) => ({ value: y.id, label: y.label || String(y.year) }))}
                    placeholder="Automático"
                  />
                )}
              />
            </div>
            <p className="hidden text-xs text-muted-foreground lg:max-w-[220px] lg:block">
              {tipoAtual === 'inclusao'
                ? 'Inclusão técnica: primeiro cadastro da família no CAD.'
                : tipoAtual === 'atualizacao'
                  ? 'Atualização cadastral: revisar dados já existentes.'
                  : 'Escolha o tipo do atendimento.'}
            </p>
          </CardContent>
        </Card>

        {/* ETAPA 1 — cidadão */}
        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">1</span>
            <div>
              <CardTitle className="flex items-center gap-2"><UserRound className="h-4 w-4" /> Cidadão</CardTitle>
              <p className="text-xs text-muted-foreground">Busque quem já está cadastrado (evita duplicidade) ou preencha os dados abaixo.</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!editando ? (
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <div className="relative">
                  <UserSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={buscaCidadaoRef}
                    value={buscaCidadao}
                    onChange={(e) => setBuscaCidadao(e.target.value)}
                    placeholder="Buscar cidadão por nome, CPF ou NIS…"
                    className="pl-9"
                    aria-label="Buscar cidadão já cadastrado"
                  />
                </div>
                {buscaCidadaoAplicada.trim().length >= 2 ? (
                  <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-border bg-card">
                    {(cidadasEncontrados?.items ?? []).length === 0 ? (
                      <p className="px-3 py-2.5 text-sm text-muted-foreground">
                        Nenhum cidadão encontrado. Preencha abaixo para cadastrar um novo.
                      </p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {(cidadasEncontrados?.items ?? []).map((c) => (
                          <li key={c.id}>
                            <button
                              type="button"
                              onClick={() => vincularCidadao(c)}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-brand-50 dark:hover:bg-slate-800"
                            >
                              <Check className="h-4 w-4 text-emerald-600" />
                              <span className="min-w-0 flex-1 truncate">
                                <strong>{c.full_name}</strong> · {formatarCpf(c.cpf)}
                                {c.nis ? ` · NIS ${c.nis}` : ''}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

            {cidadaoVinculado ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                <Check className="h-4 w-4" />
                <span>
                  <strong>{cidadaoVinculado.full_name}</strong> · CPF {formatarCpf(cidadaoVinculado.cpf)}
                  {idade(cidadaoVinculado.birth_date) ? ` · ${idade(cidadaoVinculado.birth_date)} anos` : ''}
                </span>
                <Badge className="bg-emerald-100 text-emerald-800">Usando cadastro existente</Badge>
                <Button type="button" variant="outline" size="sm" asChild>
                  <Link to={`/cidadaos/${cidadaoVinculado.id}`} target="_blank" rel="noreferrer">
                    <UserRound className="h-3.5 w-3.5" /> Abrir Ficha 360°
                  </Link>
                </Button>
                {!editando ? (
                  <Button type="button" variant="ghost" size="sm" onClick={iniciarNovoCidadao}>
                    Não é esta pessoa
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3', cidadaoVinculado && !editando && 'opacity-70')}>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="full_name">Nome completo *</Label>
                <Input
                  id="full_name"
                  {...register('full_name')}
                  onBlur={(e) => {
                    void verificarDuplicidade();
                    void register('full_name').onBlur(e);
                  }}
                />
                {errors.full_name ? <p className="text-xs text-rose-600">{errors.full_name.message}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cpf">CPF</Label>
                <Input
                  id="cpf"
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  {...register('cpf')}
                  onChange={(e) => setValue('cpf', mascaraCpf(e.target.value), { shouldValidate: true })}
                  onBlur={(e) => {
                    void verificarDuplicidade();
                    void register('cpf').onBlur(e);
                  }}
                />
                {errors.cpf ? <p className="text-xs text-rose-600">{errors.cpf.message}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nis">NIS</Label>
                <Input id="nis" inputMode="numeric" maxLength={11} {...register('nis')} />
                {errors.nis ? <p className="text-xs text-rose-600">{errors.nis.message}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="birth_date">Data de nascimento</Label>
                <Input
                  id="birth_date"
                  type="date"
                  max={hojeISO()}
                  {...register('birth_date')}
                  onBlur={(e) => {
                    void verificarDuplicidade();
                    void register('birth_date').onBlur(e);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mobile">Celular / WhatsApp principal</Label>
                <Input
                  id="mobile"
                  inputMode="tel"
                  placeholder="(99) 99999-9999"
                  {...register('mobile')}
                  onChange={(e) => setValue('mobile', mascaraTelefone(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Telefone de recado / Parente / Vizinho</Label>
                <Input id="phone" inputMode="tel" placeholder="(99) 99999-9999" {...register('phone')} onChange={(e) => setValue('phone', mascaraTelefone(e.target.value))} />
                <p className="text-xs text-muted-foreground">Importante para localização caso o celular principal esteja desligado.</p>
              </div>
            </div>

            {analisou && duplicatas.length > 0 ? (
              <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4" /> Possível duplicidade
                </p>
                <p className="mt-1">
                  Já existe cidadão com esses dados. O atendimento será vinculado ao cadastro existente — se for outra pessoa, altere o CPF ou o nome.
                </p>
                <ul className="mt-1 space-y-1">
                  {duplicatas.slice(0, 3).map((d) => (
                    <li key={`${d.kind}-${d.id}`}>
                      <Link to={`/cidadaos/${d.id}`} className="font-medium underline">{d.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* ETAPA 2 — endereço */}
        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">2</span>
            <div>
              <CardTitle className="flex items-center gap-2"><MapPin className="h-4 w-4" /> Endereço da visita</CardTitle>
              <p className="text-xs text-muted-foreground">Onde a entrevista vai acontecer. Pode mudar de um atendimento para outro.</p>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="neighborhood">Bairro / comunidade / ramal</Label>
              <Input
                id="neighborhood"
                list="lista-bairros"
                {...register('neighborhood')}
                onChange={(e) => {
                  setValue('neighborhood', e.target.value.toLocaleUpperCase('pt-BR'), { shouldDirty: true });
                  setBairroNovoConfirmado(null);
                }}
              />
              <datalist id="lista-bairros">{bairros.map((bairro) => <option key={bairro} value={bairro} />)}</datalist>
              {bairroDigitado && !bairroJaCadastrado ? (
                <div className="flex flex-col gap-2 rounded-lg border border-dashed border-brand-300 bg-brand-50/60 p-2 dark:border-brand-800 dark:bg-brand-950/20 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-xs">
                    <p className="font-medium text-foreground">Novo bairro ou comunidade: {bairroDigitado}</p>
                    <p className="text-muted-foreground">Será compartilhado com a equipe deste município após salvar o endereço.</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={bairroNovoConfirmado === bairroDigitado ? 'secondary' : 'outline'}
                    className="w-full shrink-0 sm:w-auto"
                    onClick={() => {
                      setValue('neighborhood', bairroDigitado, { shouldDirty: true, shouldValidate: true });
                      setBairroNovoConfirmado(bairroDigitado);
                    }}
                  >
                    {bairroNovoConfirmado === bairroDigitado ? <><Check className="h-3.5 w-3.5" /> Bairro confirmado</> : <><Plus className="h-3.5 w-3.5" /> Adicionar “{bairroDigitado}”</>}
                  </Button>
                </div>
              ) : null}
              <p className="text-xs text-muted-foreground">Selecione uma sugestão existente ou digite um novo bairro, comunidade ou ramal.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Tipo de logradouro</Label>
              <Controller
                control={control}
                name="street_type"
                render={({ field }) => (
                  <Select value={field.value ?? ''} onValueChange={field.onChange} options={opLogradouro} placeholder="Selecione…" />
                )}
              />
            </div>
            <div className="space-y-1.5 lg:col-span-2">
              <Label htmlFor="street">Endereço</Label>
              <Input id="street" {...register('street')} onChange={(e) => setValue('street', e.target.value.toUpperCase())} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="number">Número</Label>
              <Input id="number" {...register('number')} placeholder="Nº ou S/N" />
            </div>
            <div className="space-y-1.5 lg:col-span-3">
              <Label htmlFor="complement">Complemento / Ponto de referência</Label>
               <Input id="complement" {...register('complement')} placeholder="Ex.: Casa amarela ao lado da igreja, Ramal do km 5, S/N" />
               <p className="text-xs text-muted-foreground">Informe uma referência que ajude o entrevistador a localizar a residência.</p>
               {enderecoCarregado ? <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200 sm:col-span-2 lg:col-span-4">Endereço anterior carregado automaticamente. Altere apenas se a família tiver mudado de casa.</p> : null}
            </div>
          </CardContent>
        </Card>

        {/* ETAPA 3 — agendamento */}
        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">3</span>
            <div>
              <CardTitle>Agendamento</CardTitle>
              <p className="text-xs text-muted-foreground">
                O entrevistador pode ficar <strong>em aberto</strong> — depois qualquer entrevistador pode registrar a visita.
              </p>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="appointment_date">Data do agendamento</Label>
              <Input id="appointment_date" type="date" {...register('appointment_date')} />
            </div>
            <div className="space-y-1.5">
              <Label>Horário</Label>
              <Controller
                control={control}
                name="appointment_time"
                render={({ field }) => (
                  <Select value={field.value ?? ''} onValueChange={field.onChange} options={opHorario} placeholder="Definir depois" />
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Situação / prioridade</Label>
              <Controller
                control={control}
                name="situation"
                render={({ field }) => (
                  <Select value={field.value ?? ''} onValueChange={field.onChange} options={opSituacao} placeholder="Sem classificação" />
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status da visita</Label>
              <Controller
                control={control}
                name="visit_status"
                render={({ field }) => <Select value={field.value} onValueChange={field.onChange} options={opStatus} />}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Recepção (quem agendou)</Label>
              <Controller
                control={control}
                name="reception_id"
                render={({ field }) => (
                  <Select
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                    options={(equipe ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: `${m.full_name}${m.role_title ? ` · ${m.role_title}` : ''}` }))}
                    placeholder="Selecione…"
                  />
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Entrevistador(a)</Label>
              <Controller
                control={control}
                name="assigned_to"
                render={({ field }) => (
                  <Select
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                    options={(equipe ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: `${m.full_name}${m.role_title ? ` · ${m.role_title}` : ''}` }))}
                    placeholder="Em aberto (definir depois)"
                  />
                )}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
              <Label htmlFor="observation">Observações</Label>
              <Textarea id="observation" {...register('observation')} placeholder="Ex.: próximo ao bar do Beleco, casa de alvenaria amarela com cercado de madeira." />
            </div>
          </CardContent>
        </Card>

        {/* ETAPA 4 — resultado */}
        <Card>
          <CardHeader className="flex-row items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">4</span>
            <div>
              <CardTitle>Resultado da visita</CardTitle>
              <p className="text-xs text-muted-foreground">Deixe em aberto se a visita ainda não aconteceu. Preencha depois na tela de Visitas.</p>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Resultado</Label>
              <Controller
                control={control}
                name="result"
                render={({ field }) => (
                  <Select value={field.value ?? ''} onValueChange={field.onChange} options={opResultado} placeholder="Em aberto" />
                )}
              />
            </div>
            <div className="space-y-1.5 lg:col-span-2">
              <Label htmlFor="result_detail">Detalhe do resultado</Label>
              <Textarea id="result_detail" {...register('result_detail')} placeholder="Descreva o que aconteceu na visita, se necessário." />
            </div>
          </CardContent>
        </Card>

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card/95 p-3 shadow-card backdrop-blur">
          <p className="hidden text-xs text-muted-foreground sm:block">
            <ClipboardList className="mr-1 inline h-3.5 w-3.5" />
            {tipoAtual === 'inclusao' ? 'Inclusão técnica' : tipoAtual === 'atualizacao' ? CASE_TYPE_LABEL.atualizacao : ''} · Salvar cria protocolo automático
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => navegar(editando ? `/casos/${id}` : tipoQuery === 'atualizacao' ? '/atualizacoes' : '/inclusoes')}>
              Cancelar
            </Button>
            {!editando ? (
              <Button
                type="button"
                variant="outline"
                carregando={preparando}
                disabled={preparando || (!editando && !rascunho.ready)}
                onClick={() => void handleSubmit((input) => aoEnviar(input, true))()}
              >
                <ClipboardList className="h-4 w-4" /> Salvar e Agendar Próximo
              </Button>
            ) : null}
            <Button type="submit" carregando={preparando} disabled={preparando || (!editando && !rascunho.ready)}>
              <RefreshCw className="h-4 w-4" /> {editando ? 'Salvar alterações' : 'Salvar atendimento'}
            </Button>
          </div>
        </div>
        </fieldset>
      </form>
    </>
  );
}
