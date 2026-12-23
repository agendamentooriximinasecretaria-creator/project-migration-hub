import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from '@/lib/cad-navigation';
import { Edit3, Plus, RotateCcw, Search, Trash2, UsersRound } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Textarea,
  ListaSkeleton,
  Modal,
  Paginacao,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useCitizenCurrentAddress, useCitizens, useCreateCitizen, useDeleteCitizen, useRestoreCitizen, useUpdateCitizen } from '@/cad/features/hooks';
import { formatarCpf, formatarData, formatarTelefone, idade, iniciais } from '@/cad/lib/utils';
import { Badge } from '@/cad/components/ui';
import { cadUnicoValidityStatus, cadUnicoDueWithinDays } from '@/cad/lib/cadunico-validity';
import { CitizenForm } from './CitizenForm';
import type { Citizen } from '@/cad/lib/types';
import type { CadUnicoStatusFilter } from '@/cad/features/goals/goals-utils';

export function CitizensPage({ initialCadunicoFilter = null }: { initialCadunicoFilter?: CadUnicoStatusFilter | null }) {
  const { canWrite, canManage, role } = useAuth();
  const navegar = useNavigate();
  const createdCitizenIdRef = useRef<string | null>(null);
  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [pagina, setPagina] = useState(1);
  const [novoAberto, setNovoAberto] = useState(false);
  const [cidadaoParaEditar, setCidadaoParaEditar] = useState<Citizen | null>(null);
  const [cidadaoParaExcluir, setCidadaoParaExcluir] = useState<Citizen | null>(null);
  const [motivoExclusao, setMotivoExclusao] = useState('');
  const [lixeira, setLixeira] = useState(false);
  const [vencendoEm60Dias, setVencendoEm60Dias] = useState(false);
  const [cadunicoStatus, setCadunicoStatus] = useState<CadUnicoStatusFilter | null>(initialCadunicoFilter);
  const criar = useCreateCitizen();
  const atualizar = useUpdateCitizen();
  const excluir = useDeleteCitizen();
  const restaurar = useRestoreCitizen();
  const {
    data: enderecoAtualEdicao,
    isLoading: carregandoEnderecoEdicao,
    isError: erroEnderecoEdicao,
  } = useCitizenCurrentAddress(cidadaoParaEditar?.id);
  const { data, isLoading, isError, error } = useCitizens(buscaAplicada, pagina, 20, vencendoEm60Dias, lixeira, cadunicoStatus ?? undefined);
  const totalPaginas = Math.max(1, Math.ceil((data?.total ?? 0) / 20));

  useEffect(() => {
    setCadunicoStatus(initialCadunicoFilter);
    setVencendoEm60Dias(false);
    setLixeira(false);
    setPagina(1);
  }, [initialCadunicoFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [busca]);

  return (
    <>
      <PageHeader
        titulo="Cadastro de cidadãos"
        descricao="Cadastro único permanente. Cada cidadão concentra todos os atendimentos e endereços."
        acoes={
          canWrite && (canManage || role === 'recepcao') ? (
            <Button onClick={() => { createdCitizenIdRef.current = null; setNovoAberto(true); }}>
              <Plus className="h-4 w-4" /> Novo cidadão
            </Button>
          ) : null
        }
      />

      {cadunicoStatus ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <span>
            Busca ativa: exibindo cadastros {cadunicoStatus === 'expired' ? 'vencidos (24 meses ou mais)' : 'em alerta de revisão (18 a 24 meses)'}.
          </span>
          <Button size="sm" variant="outline" onClick={() => { setCadunicoStatus(null); setPagina(1); }}>
            Limpar filtro
          </Button>
        </div>
      ) : null}

      {canManage ? (
        <div className="mb-3 flex flex-wrap gap-2" aria-label="Filtro de cidadãos">
          <Button variant={!lixeira ? 'secondary' : 'outline'} onClick={() => { setLixeira(false); setPagina(1); }}>
            Cidadãos ativos
          </Button>
          <Button variant={lixeira ? 'secondary' : 'outline'} onClick={() => { setLixeira(true); setVencendoEm60Dias(false); setPagina(1); }}>
            <Trash2 className="h-4 w-4" /> Lixeira
          </Button>
        </div>
      ) : null}

      <Card className="mb-4">
        <CardContent className="space-y-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome, CPF, NIS ou celular…"
              className="pl-9"
              aria-label="Buscar cidadão"
            />
          </div>
          {!lixeira ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={vencendoEm60Dias} onChange={(event) => { setVencendoEm60Dias(event.target.checked); setPagina(1); }} />
              Exibir famílias com cadastro vencendo em 60 dias
            </label>
          ) : (
            <p className="text-xs text-muted-foreground">Registros excluídos logicamente. O histórico permanece preservado até a restauração.</p>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        {isError ? (
          <p className="p-6 text-sm text-rose-700">Erro: {(error as Error).message}</p>
        ) : isLoading ? (
          <ListaSkeleton linhas={7} />
        ) : (data?.items ?? []).length === 0 ? (
          <EmptyState
            icone={<UsersRound className="h-5 w-5" />}
            titulo="Nenhum cidadão encontrado"
            descricao={lixeira ? 'Nenhum cidadão na lixeira.' : 'Os cidadãos são criados automaticamente ao registrar atendimentos com CPF, ou manualmente pelo botão Novo cidadão.'}
          />
        ) : (
          <>
            <div className="scroll-thin hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px]">
                <thead className="border-b border-border bg-muted/50">
                  <tr>
                    <th className="table-head">Pessoa</th>
                    <th className="table-head">CPF</th>
                    <th className="table-head">NIS</th>
                    <th className="table-head">Nascimento</th>
                    <th className="table-head">Celular</th>
                    <th className="table-head text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.items ?? []).map((c) => (
                    <tr key={c.id} className="hover:bg-muted/40">
                      <td className="table-cell">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 dark:bg-slate-800 dark:text-brand-300">
                            {iniciais(c.full_name)}
                          </span>
                          <Link to={`/cidadaos/${c.id}`} className="font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">{c.full_name}</Link>
                          {c.cadunico_last_updated_at ? <Badge className={`ml-2 ${cadUnicoValidityStatus(c.cadunico_last_updated_at) === 'expired' ? 'border-red-300 bg-red-50 text-red-800' : cadUnicoValidityStatus(c.cadunico_last_updated_at) === 'review' ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}>{cadUnicoValidityStatus(c.cadunico_last_updated_at) === 'updated' ? 'Atualizado' : cadUnicoValidityStatus(c.cadunico_last_updated_at) === 'review' ? 'Alerta de revisão' : 'Vencido'}</Badge> : <Badge className="ml-2 border border-border text-muted-foreground">Sem data confirmada</Badge>}
                          {cadUnicoDueWithinDays(c.cadunico_last_updated_at) ? <Badge className="ml-1">Vence em até 60 dias</Badge> : null}
                        </div>
                      </td>
                      <td className="table-cell tabular-nums">{formatarCpf(c.cpf)}</td>
                      <td className="table-cell tabular-nums">{c.nis ?? '—'}</td>
                      <td className="table-cell">
                        {formatarData(c.birth_date)}
                        {idade(c.birth_date) ? <span className="ml-1 text-xs text-muted-foreground">({idade(c.birth_date)} anos)</span> : null}
                      </td>
                      <td className="table-cell">{formatarTelefone(c.mobile)}</td>
                      <td className="table-cell text-right">
                        {lixeira ? (
                          <Button variant="outline" size="sm" disabled={restaurar.isPending} onClick={() => restaurar.mutate(c.id)}>
                            <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restaurar
                          </Button>
                        ) : (
                          <>
                            <Button variant="link" size="sm" asChild>
                              <Link to={`/cidadaos/${c.id}`}>Ficha 360°</Link>
                            </Button>
                            {canWrite ? (
                              <Button variant="ghost" size="sm" onClick={() => setCidadaoParaEditar(c)}>
                                <Edit3 className="mr-1 h-3.5 w-3.5" /> Editar
                              </Button>
                            ) : null}
                            {canManage ? (
                              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => { setCidadaoParaExcluir(c); setMotivoExclusao(''); }}>
                                <Trash2 className="mr-1 h-3.5 w-3.5" /> Excluir
                              </Button>
                            ) : null}
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-border md:hidden">
              {(data?.items ?? []).map((c) => (
                <li key={c.id}>
                  <div className="flex items-center gap-2 p-4">
                    {lixeira ? (
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{c.full_name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">Excluído em {formatarData(c.deleted_at ?? null)}</p>
                        {c.deleted_reason ? <p className="mt-1 text-xs text-muted-foreground">Motivo: {c.deleted_reason}</p> : null}
                      </div>
                    ) : (
                      <Link to={`/cidadaos/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 dark:bg-slate-800 dark:text-brand-300">
                          {iniciais(c.full_name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{c.full_name}</span>
                          <span className="mt-1 block text-[11px] text-muted-foreground">{c.cadunico_last_updated_at ? (cadUnicoValidityStatus(c.cadunico_last_updated_at) === 'updated' ? 'Atualizado' : cadUnicoValidityStatus(c.cadunico_last_updated_at) === 'review' ? 'Alerta de revisão' : 'Cadastro vencido') : 'Sem data confirmada'}{cadUnicoDueWithinDays(c.cadunico_last_updated_at) ? ' · Vence em até 60 dias' : ''}</span>
                          <span className="block text-xs text-muted-foreground">{formatarCpf(c.cpf)} {c.nis ? `· NIS ${c.nis}` : ''}</span>
                        </span>
                      </Link>
                    )}
                    {lixeira ? (
                      <Button variant="outline" size="sm" disabled={restaurar.isPending} onClick={() => restaurar.mutate(c.id)}>
                        <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restaurar
                      </Button>
                    ) : (
                      <>
                        {canWrite ? <Button variant="ghost" size="sm" onClick={() => setCidadaoParaEditar(c)}><Edit3 className="mr-1 h-3.5 w-3.5" /> Editar</Button> : null}
                        {canManage ? <Button variant="ghost" size="sm" className="text-destructive" onClick={() => { setCidadaoParaExcluir(c); setMotivoExclusao(''); }}><Trash2 className="mr-1 h-3.5 w-3.5" /> Excluir</Button> : null}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <Paginacao pagina={pagina} totalPaginas={totalPaginas} total={data?.total ?? 0} aoMudar={setPagina} />
          </>
        )}
      </Card>

      <Modal open={novoAberto} onOpenChange={setNovoAberto} title="Novo cidadão" description="Criação manual do cadastro permanente.">
        <CitizenForm
          carregando={criar.isPending}
          onCancel={() => setNovoAberto(false)}
          onSaved={() => {
            const createdId = createdCitizenIdRef.current;
            createdCitizenIdRef.current = null;
            setNovoAberto(false);
            if (createdId && !createdId.startsWith('pendente-')) {
              navegar(`/cidadaos/${createdId}`);
            }
          }}
          onSubmit={async (values, draftToClear) => {
            const created = await criar.mutateAsync(
              draftToClear ? { values, draftToClear } : values,
            );
            createdCitizenIdRef.current = created.id;
            return !created.id.startsWith('pendente-');
          }}
        />
      </Modal>

      <Modal
        open={Boolean(cidadaoParaEditar)}
        onOpenChange={(open) => { if (!open) setCidadaoParaEditar(null); }}
        title="Editar cidadão"
        description="Atualize os dados cadastrais e o endereço do cidadão."
      >
        {cidadaoParaEditar ? (
          carregandoEnderecoEdicao ? (
            <p className="text-sm text-muted-foreground">Carregando endereço atual…</p>
          ) : erroEnderecoEdicao ? (
            <p className="text-sm text-rose-700" role="alert">
              Não foi possível carregar o endereço atual. Feche e tente novamente antes de editar este cidadão.
            </p>
          ) : (
            <CitizenForm
              citizen={cidadaoParaEditar}
              address={enderecoAtualEdicao}
              carregando={atualizar.isPending}
              onCancel={() => setCidadaoParaEditar(null)}
              onSubmit={async (values) => {
                await atualizar.mutateAsync({ id: cidadaoParaEditar.id, values });
                setCidadaoParaEditar(null);
              }}
            />
          )
        ) : null}
      </Modal>

      <Modal
        open={Boolean(cidadaoParaExcluir)}
        onOpenChange={(open) => { if (!open) { setCidadaoParaExcluir(null); setMotivoExclusao(''); } }}
        title="Enviar cidadão para a lixeira"
        description={cidadaoParaExcluir ? `${cidadaoParaExcluir.full_name} · Os atendimentos e o histórico serão preservados.` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setCidadaoParaExcluir(null)}>Cancelar</Button>
            <Button
              variant="destructive"
              disabled={!motivoExclusao.trim() || excluir.isPending}
              carregando={excluir.isPending}
              onClick={() => {
                if (!cidadaoParaExcluir || !motivoExclusao.trim()) return;
                excluir.mutate(
                  { id: cidadaoParaExcluir.id, reason: motivoExclusao.trim() },
                  { onSuccess: () => { setCidadaoParaExcluir(null); setMotivoExclusao(''); } },
                );
              }}
            >
              Confirmar exclusão
            </Button>
          </>
        }
      >
        <label className="field-label" htmlFor="motivo-exclusao-cidadao">Motivo da exclusão</label>
        <Textarea
          id="motivo-exclusao-cidadao"
          value={motivoExclusao}
          onChange={(event) => setMotivoExclusao(event.target.value)}
          rows={3}
          maxLength={1000}
          placeholder="Informe por que este cadastro está sendo excluído…"
        />
      </Modal>
    </>
  );
}
