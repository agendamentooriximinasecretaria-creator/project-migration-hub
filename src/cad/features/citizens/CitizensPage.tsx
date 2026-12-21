import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from '@/lib/cad-navigation';
import { Edit3, Plus, Search, UsersRound } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  ListaSkeleton,
  Modal,
  Paginacao,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useCitizenCurrentAddress, useCitizens, useCreateCitizen, useUpdateCitizen } from '@/cad/features/hooks';
import { formatarCpf, formatarData, formatarTelefone, idade, iniciais } from '@/cad/lib/utils';
import { Badge } from '@/cad/components/ui';
import { cadUnicoValidityStatus, cadUnicoDueWithinDays } from '@/cad/lib/cadunico-validity';
import { CitizenForm } from './CitizenForm';
import type { Citizen } from '@/cad/lib/types';

export function CitizensPage() {
  const { canWrite } = useAuth();
  const navegar = useNavigate();
  const createdCitizenIdRef = useRef<string | null>(null);
  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [pagina, setPagina] = useState(1);
  const [novoAberto, setNovoAberto] = useState(false);
  const [cidadaoParaEditar, setCidadaoParaEditar] = useState<Citizen | null>(null);
  const [vencendoEm60Dias, setVencendoEm60Dias] = useState(false);
  const criar = useCreateCitizen();
  const atualizar = useUpdateCitizen();
  const {
    data: enderecoAtualEdicao,
    isLoading: carregandoEnderecoEdicao,
    isError: erroEnderecoEdicao,
  } = useCitizenCurrentAddress(cidadaoParaEditar?.id);
  const { data, isLoading, isError, error } = useCitizens(buscaAplicada, pagina, 20, vencendoEm60Dias);
  const totalPaginas = Math.max(1, Math.ceil((data?.total ?? 0) / 20));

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
          canWrite ? (
            <Button onClick={() => { createdCitizenIdRef.current = null; setNovoAberto(true); }}>
              <Plus className="h-4 w-4" /> Novo cidadão
            </Button>
          ) : null
        }
      />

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
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={vencendoEm60Dias} onChange={(event) => { setVencendoEm60Dias(event.target.checked); setPagina(1); }} />
            Exibir famílias com cadastro vencendo em 60 dias
          </label>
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
            descricao="Os cidadãos são criados automaticamente ao registrar atendimentos com CPF, ou manualmente pelo botão Novo cidadão."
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
                        <Button variant="link" size="sm" asChild>
                          <Link to={`/cidadaos/${c.id}`}>Ficha 360°</Link>
                        </Button>
                        {canWrite ? (
                          <Button variant="ghost" size="sm" onClick={() => setCidadaoParaEditar(c)}>
                            <Edit3 className="mr-1 h-3.5 w-3.5" /> Editar
                          </Button>
                        ) : null}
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
                    <Link to={`/cidadaos/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 dark:bg-slate-800 dark:text-brand-300">
                        {iniciais(c.full_name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{c.full_name}</span>
                        <span className="mt-1 block text-[11px] text-muted-foreground">{c.cadunico_last_updated_at ? (cadUnicoValidityStatus(c.cadunico_last_updated_at) === 'updated' ? 'Atualizado' : cadUnicoValidityStatus(c.cadunico_last_updated_at) === 'review' ? 'Alerta de revisão' : 'Cadastro vencido') : 'Sem data confirmada'}{cadUnicoDueWithinDays(c.cadunico_last_updated_at) ? ' · Vence em até 60 dias' : ''}</span>
                        <span className="block text-xs text-muted-foreground">
                          {formatarCpf(c.cpf)} {c.nis ? `· NIS ${c.nis}` : ''}
                        </span>
                      </span>
                    </Link>
                    {canWrite ? (
                      <Button variant="ghost" size="sm" onClick={() => setCidadaoParaEditar(c)}>
                        <Edit3 className="mr-1 h-3.5 w-3.5" /> Editar
                      </Button>
                    ) : null}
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
    </>
  );
}
