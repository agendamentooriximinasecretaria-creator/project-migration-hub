import { useCallback, useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Plus, Save, Search } from 'lucide-react';
import { Button, Input, Label, Select, Textarea } from '@/cad/components/ui';
import { citizenFormSchema, type CitizenFormInput } from '@/cad/lib/schemas';
import { STREET_TYPES } from '@/cad/lib/constants';

const BENEFICIOS_SOCIAIS = [
  { value: 'BOLSA_FAMILIA', label: 'Bolsa Família' },
  { value: 'BPC_LOAS', label: 'BPC / LOAS' },
  { value: 'TARIFA_SOCIAL_ENERGIA', label: 'Tarifa Social de Energia' },
  { value: 'AUXILIO_GAS', label: 'Auxílio Gás' },
  { value: 'BENEFICIO_EVENTUAL', label: 'Benefício Eventual (Cesta Básica)' },
] as const;
import { mascaraCpf, mascaraTelefone } from '@/cad/lib/utils';
import { useCadFormDraft } from '@/cad/features/useCadFormDraft';
import { hasMeaningfulCitizenDraft, type CitizenFormDraftPayload } from '@/cad/lib/form-drafts';
import { toast } from 'sonner';
import type { DraftCleanup } from '@/cad/features/offline';
import { useNeighborhoods } from '@/cad/features/hooks';
import type { Citizen, CitizenAddress, CitizenFormValues } from '@/cad/lib/types';
import { modoDemo } from '@/cad/lib/supabase';
import { uppercaseCitizenText } from '@/cad/lib/citizen-text';
import { consultarEnderecoViaCep } from '@/cad/lib/public-data';

export function CitizenForm({
  citizen,
  address,
  onSubmit,
  onCancel,
  onSaved,
  carregando,
}: {
  citizen?: Citizen | undefined;
  address?: CitizenAddress | null | undefined;
  onSubmit: (values: CitizenFormValues, draftToClear?: DraftCleanup) => Promise<boolean | void> | boolean | void;
  onCancel?: () => void;
  onSaved?: () => void;
  carregando?: boolean | undefined;
}) {
  const { data: bairros = [] } = useNeighborhoods();
  const [bairroNovoConfirmado, setBairroNovoConfirmado] = useState<string | null>(null);
  const [cepConsulta, setCepConsulta] = useState('');
  const [consultandoCep, setConsultandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState('');
  const valoresIniciais = useMemo<CitizenFormInput>(() => ({
    full_name: '',
    cpf: '',
    nis: '',
    birth_date: '',
    phone: '',
    mobile: '',
    notes: '',
    street_type: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    social_benefits: [],
    cadunico_last_updated_at: '',
  }), []);
  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CitizenFormInput>({
    resolver: zodResolver(citizenFormSchema),
    defaultValues: valoresIniciais,
  });

  const valoresParaRascunho = useWatch({ control });
  const payloadRascunho = useMemo<CitizenFormDraftPayload>(
    () => ({ values: valoresParaRascunho }),
    [valoresParaRascunho],
  );
  const restaurarRascunho = useCallback((payload: CitizenFormDraftPayload): CitizenFormDraftPayload => {
    const values: CitizenFormInput = {
      ...valoresIniciais,
      ...payload.values,
      full_name: uppercaseCitizenText(payload.values.full_name ?? valoresIniciais.full_name),
      phone: uppercaseCitizenText(payload.values.phone),
      mobile: uppercaseCitizenText(payload.values.mobile),
      notes: uppercaseCitizenText(payload.values.notes),
      street_type: uppercaseCitizenText(payload.values.street_type),
      street: uppercaseCitizenText(payload.values.street),
      number: uppercaseCitizenText(payload.values.number),
      complement: uppercaseCitizenText(payload.values.complement),
      neighborhood: uppercaseCitizenText(payload.values.neighborhood),
    };
    reset(values);
    return { values };
  }, [reset, valoresIniciais]);
  const rascunho = useCadFormDraft({
    enabled: !citizen && !modoDemo,
    formType: 'citizen-create',
    draftKey: 'citizen-create',
    payload: payloadRascunho,
    hasContent: (payload) => hasMeaningfulCitizenDraft(payload.values),
    onRestore: restaurarRascunho,
  });

  const bairroDigitado = (watch('neighborhood') ?? '').trim().toLocaleUpperCase('pt-BR');
  const beneficiosSelecionados = watch('social_benefits') ?? [];
  const bairroJaCadastrado = bairros.some((bairro) => bairro.trim().toLocaleUpperCase('pt-BR') === bairroDigitado);

  async function preencherEnderecoPorCep() {
    const cep = cepConsulta.replace(/\\D/g, '');
    if (cep.length !== 8) {
      setAvisoCep('Informe um CEP com 8 dígitos.');
      return;
    }

    setConsultandoCep(true);
    setAvisoCep('');
    try {
      const endereco = await consultarEnderecoViaCep(cep);
      const camposPreenchidos: string[] = [];

      if (endereco.logradouro && !(watch('street') ?? '').trim()) {
        setValue('street', uppercaseCitizenText(endereco.logradouro), { shouldDirty: true, shouldValidate: true });
        camposPreenchidos.push('logradouro');
      }
      if (endereco.bairro && !(watch('neighborhood') ?? '').trim()) {
        setValue('neighborhood', uppercaseCitizenText(endereco.bairro), { shouldDirty: true, shouldValidate: true });
        setBairroNovoConfirmado(null);
        camposPreenchidos.push('bairro');
      }

      const localidade = [endereco.localidade, endereco.uf].filter(Boolean).join('/');
      setAvisoCep(
        camposPreenchidos.length
          ? `ViaCEP: ${localidade}. Preenchido: ${camposPreenchidos.join(' e ')}. Campos que já tinham conteúdo foram preservados.`
          : `ViaCEP: ${localidade}. Nenhum campo foi alterado; preencha ou revise o endereço manualmente.`,
      );
      if (camposPreenchidos.length) toast.success('Endereço preenchido pelo ViaCEP. Confira antes de salvar.');
      else toast.info('Consulta concluída. Os campos existentes foram preservados.');
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Não foi possível consultar o CEP.';
      setAvisoCep(mensagem);
      toast.error(mensagem);
    } finally {
      setConsultandoCep(false);
    }
  }

  useEffect(() => {
    if (!citizen) return;
    reset({
      full_name: uppercaseCitizenText(citizen.full_name),
      cpf: citizen.cpf ? mascaraCpf(citizen.cpf) : '',
      nis: citizen.nis ?? '',
      birth_date: citizen.birth_date ?? '',
      phone: uppercaseCitizenText(citizen.phone),
      mobile: uppercaseCitizenText(citizen.mobile ? mascaraTelefone(citizen.mobile) : ''),
      notes: uppercaseCitizenText(citizen.notes),
      street_type: uppercaseCitizenText(address?.street_type),
      street: uppercaseCitizenText(address?.street),
      number: uppercaseCitizenText(address?.number),
      complement: uppercaseCitizenText(address?.complement),
      neighborhood: uppercaseCitizenText(address?.neighborhood),
      social_benefits: citizen.social_benefits ?? [],
      cadunico_last_updated_at: citizen.cadunico_last_updated_at ?? '',
    });
  }, [citizen, address, reset]);

  async function enviar(input: CitizenFormInput) {
    const values: CitizenFormValues = {
      full_name: uppercaseCitizenText(input.full_name).trim(),
      cpf: input.cpf || '',
      nis: input.nis || '',
      birth_date: input.birth_date || '',
      phone: uppercaseCitizenText(input.phone),
      mobile: uppercaseCitizenText(input.mobile),
      notes: uppercaseCitizenText(input.notes),
      street_type: uppercaseCitizenText(input.street_type),
      street: uppercaseCitizenText(input.street),
      number: uppercaseCitizenText(input.number),
      complement: uppercaseCitizenText(input.complement),
      neighborhood: uppercaseCitizenText(input.neighborhood),
      social_benefits: input.social_benefits ?? [],
      cadunico_last_updated_at: input.cadunico_last_updated_at || '',
    };
    const draftToClear = !citizen ? {
      formType: 'citizen-create' as const,
      draftKey: 'citizen-create',
      expectedRevision: rascunho.revision,
    } : undefined;
    const persisted = await onSubmit(values, draftToClear);
    if (!citizen && persisted === true) {
      try {
        const removed = await rascunho.clear();
        if (!removed) toast.warning('O rascunho foi atualizado em outra aba e foi mantido por segurança.');
      } catch {
        toast.warning('O cadastro foi concluído, mas não foi possível remover o rascunho antigo.');
      }
      onSaved?.();
    } else if (!citizen && persisted === false) {
      rascunho.suspend();
      onSaved?.();
    }
  }

  return (
    <form onSubmit={handleSubmit(enviar)} className="space-y-4" noValidate>
      {!citizen ? (
        <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs" role="status" aria-live="polite">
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
          {rascunho.status === 'conflict' ? 'Este rascunho foi alterado em outra aba. Os dados nesta tela serão preservados; recarregue somente depois de decidir qual versão usar.' : null}
        </div>
      ) : null}
      <fieldset disabled={!citizen && !rascunho.ready} className="m-0 min-w-0 space-y-4 border-0 p-0">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cid_nome">Nome completo *</Label>
          <Input
            id="cid_nome"
            className="uppercase"
            {...register('full_name')}
            onChange={(event) => setValue('full_name', uppercaseCitizenText(event.target.value), { shouldDirty: true, shouldValidate: true })}
          />
          {errors.full_name ? <p className="text-xs text-rose-600">{errors.full_name.message}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid_cpf">CPF</Label>
          <Input
            id="cid_cpf"
            inputMode="numeric"
            {...register('cpf')}
            onChange={(e) => setValue('cpf', mascaraCpf(e.target.value), { shouldValidate: true })}
          />
          {errors.cpf ? <p className="text-xs text-rose-600">{errors.cpf.message}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid_nis">NIS</Label>
          <Input id="cid_nis" inputMode="numeric" maxLength={11} {...register('nis')} />
          {errors.nis ? <p className="text-xs text-rose-600">{errors.nis.message}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid_nasc">Data de nascimento</Label>
          <Input id="cid_nasc" type="date" {...register('birth_date')} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid_mobile">Celular / WhatsApp principal</Label>
          <Input
            id="cid_mobile"
            inputMode="tel"
            placeholder="(99) 99999-9999"
            {...register('mobile')}
            onChange={(e) => setValue('mobile', uppercaseCitizenText(mascaraTelefone(e.target.value)), { shouldDirty: true })}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cid_phone">Telefone de recado / Parente / Vizinho</Label>
          <Input id="cid_phone" inputMode="tel" placeholder="(99) 99999-9999" {...register('phone')} onChange={(e) => setValue('phone', uppercaseCitizenText(mascaraTelefone(e.target.value)), { shouldDirty: true })} />
          <p className="text-xs text-muted-foreground">Importante para localização caso o celular principal esteja desligado.</p>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cid_cep">CEP para consulta de endereço</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="cid_cep"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={9}
              value={cepConsulta}
              onChange={(event) => {
                const numeros = event.target.value.replace(/\\D/g, '').slice(0, 8);
                setCepConsulta(numeros.length > 5 ? numeros.slice(0, 5) + '-' + numeros.slice(5) : numeros);
                setAvisoCep('');
              }}
              placeholder="00000-000"
              aria-describedby="cid_cep_help"
            />
            <Button type="button" variant="outline" onClick={() => void preencherEnderecoPorCep()} disabled={consultandoCep || !rascunho.ready && !citizen}>
              <Search className="h-4 w-4" /> {consultandoCep ? 'Consultando…' : 'Consultar CEP'}
            </Button>
          </div>
          <p id="cid_cep_help" className="text-xs text-muted-foreground">
            Ao consultar, somente o CEP digitado é enviado ao ViaCEP. O CEP não é gravado; a consulta preenche apenas logradouro e bairro que estiverem vazios.
          </p>
          {avisoCep ? <p className="text-xs text-muted-foreground" role="status" aria-live="polite">{avisoCep}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid_bairro">Bairro / comunidade / ramal</Label>
          <Input
            id="cid_bairro"
            className="uppercase"
            list="lista-bairros"
            {...register('neighborhood')}
            onChange={(e) => {
              setValue('neighborhood', uppercaseCitizenText(e.target.value), { shouldDirty: true });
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
          <p className="text-xs text-muted-foreground">Selecione um bairro existente ou digite um novo nome para incluí-lo ao salvar.</p>
        </div>
        <div className="space-y-1.5">
          <Label>Tipo de logradouro</Label>
          <Controller
            control={control}
            name="street_type"
            render={({ field }) => (
              <Select
                className="uppercase"
                value={field.value ?? ''}
                onValueChange={(value) => field.onChange(uppercaseCitizenText(value))}
                options={STREET_TYPES.map((s) => ({ value: s, label: s }))}
                placeholder="Selecione…"
              />
            )}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cid_rua">Endereço</Label>
          <Input id="cid_rua" className="uppercase" {...register('street')} onChange={(e) => setValue('street', uppercaseCitizenText(e.target.value), { shouldDirty: true })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid_num">Número</Label>
          <Input id="cid_num" className="uppercase" {...register('number')} onChange={(e) => setValue('number', uppercaseCitizenText(e.target.value), { shouldDirty: true })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid_comp">Complemento / Ponto de referência</Label>
          <Input id="cid_comp" className="uppercase" {...register('complement')} onChange={(e) => setValue('complement', uppercaseCitizenText(e.target.value), { shouldDirty: true })} placeholder="Ex.: CASA AMARELA AO LADO DA IGREJA, RAMAL DO KM 5, S/N" />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Benefícios sociais acessados</Label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {BENEFICIOS_SOCIAIS.map((beneficio) => (
              <label key={beneficio.value} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <input type="checkbox" checked={beneficiosSelecionados.includes(beneficio.value)} onChange={(event) => {
                  const next = event.target.checked ? [...beneficiosSelecionados, beneficio.value] : beneficiosSelecionados.filter((item) => item !== beneficio.value);
                  setValue('social_benefits', next, { shouldDirty: true });
                }} />
                {beneficio.label}
              </label>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid_cadunico_atualizado">Última atualização do CadÚnico</Label>
          <Input id="cid_cadunico_atualizado" type="date" {...register('cadunico_last_updated_at')} />
          <p className="text-xs text-muted-foreground">Informe a data da entrevista/atualização confirmada. Alterações feitas apenas no CADvisita não atualizam esta data.</p>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cid_obs">Observações</Label>
          <Textarea id="cid_obs" className="uppercase" {...register('notes')} onChange={(e) => setValue('notes', uppercaseCitizenText(e.target.value), { shouldDirty: true })} />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        {onCancel ? <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button> : null}
        <Button type="submit" carregando={carregando} disabled={carregando || (!citizen && !rascunho.ready)}>
          <Save className="h-4 w-4" /> Salvar
        </Button>
      </div>
      </fieldset>
    </form>
  );
}
