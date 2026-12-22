import { useMemo, useState } from 'react';
import { Link } from '@/lib/cad-navigation';
import { AlertTriangle, Clock, Flame, ListChecks } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ListaSkeleton,
  StatCard,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { CadUnicoValidityBadge } from '@/cad/components/CadUnicoValidityBadge';
import { SituationBadge, TempoEsperaBadge, VisitStatusBadge } from '@/cad/components/StatusBadges';
import { usePending } from '@/cad/features/hooks';
import { CASE_TYPE_LABEL, RESULT_LABEL } from '@/cad/lib/constants';
import { formatarCpf, formatarData, hojeISO } from '@/cad/lib/utils';
import type { ServiceCase } from '@/cad/lib/types';

export function PendingPage() {
  const { data: pendentes, isLoading, isError } = usePending();
  const [limites, setLimites] = useState({ atrasados: 100, urgentes: 100, outros: 100 });

  const agrupado = useMemo(() => {
    const hoje = hojeISO();
    const atrasados: ServiceCase[] = [];
    const urgentes: ServiceCase[] = [];
    const outros: ServiceCase[] = [];
    (pendentes ?? []).forEach((c) => {
      if (c.appointment_date && c.appointment_date < hoje && c.visit_status !== 'realizado') atrasados.push(c);
      else if (c.situation === 'urgente') urgentes.push(c);
      else outros.push(c);
    });
    return { atrasados, urgentes, outros };
  }, [pendentes]);

  const total = pendentes?.length ?? 0;

  const secoes = [
    { chave: 'atrasados' as const, titulo: 'Em atraso', descricao: 'Data do agendamento já passou e a visita não foi concluída.', itens: agrupado.atrasados, tom: 'border-rose-200' },
    { chave: 'urgentes' as const, titulo: 'Urgentes', descricao: 'Casos abertos classificados como urgentes.', itens: agrupado.urgentes, tom: 'border-orange-200' },
    { chave: 'outros' as const, titulo: 'Pendências gerais', descricao: 'Agendados, pendentes, reagendados e prioridades.', itens: agrupado.outros, tom: 'border-border' },
  ];

  return (
    <>
      <PageHeader
        titulo="Central de pendências"
        descricao="Fila de trabalho: atrasos, urgências e prioridades agrupados para ação rápida."
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard rotulo="Total de pendências" valor={total} icone={<ListChecks className="h-5 w-5" />} />
        <StatCard rotulo="Em atraso" valor={agrupado.atrasados.length} icone={<Clock className="h-5 w-5" />} />
        <StatCard rotulo="Urgentes" valor={agrupado.urgentes.length} icone={<Flame className="h-5 w-5" />} />
      </div>

      {isError ? (
        <Card className="p-6 text-sm text-rose-700">Erro ao carregar pendências.</Card>
      ) : isLoading ? (
        <Card><ListaSkeleton linhas={7} /></Card>
      ) : total === 0 ? (
        <Card>
          <EmptyState icone={<AlertTriangle className="h-5 w-5" />} titulo="Nenhuma pendência" descricao="Todos os atendimentos do momento estão concluídos." />
        </Card>
      ) : (
        <div className="space-y-4">
          {secoes.map((secao) =>
            secao.itens.length === 0 ? null : (
              <Card key={secao.titulo} className={secao.tom}>
                <CardContent className="divide-y divide-border p-0">
                  <div className="flex items-center justify-between p-4">
                    <div>
                      <h2 className="text-base font-semibold">{secao.titulo}</h2>
                      <p className="text-xs text-muted-foreground">{secao.descricao}</p>
                    </div>
                    <Badge>{secao.itens.length}</Badge>
                  </div>
                  {secao.itens.slice(0, limites[secao.chave]).map((c) => (
                    <div key={c.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/casos/${c.id}`} className="font-semibold hover:underline">
                            {c.citizen?.full_name ?? 'Cidadão'}
                          </Link>
                          <VisitStatusBadge status={c.visit_status} />
                          <CadUnicoValidityBadge lastUpdatedAt={c.citizen?.cadunico_last_updated_at} />
                          {c.situation ? <SituationBadge situation={c.situation} /> : null}
                          <TempoEsperaBadge
                            data={c.visit_status === 'reagendado' ? c.updated_at : c.created_at}
                            visitStatus={c.visit_status}
                            situation={c.situation}
                            dataAgendamento={c.appointment_date ? c.appointment_date + 'T' + (c.appointment_time || '00:00') + ':00' : null}
                            horarioAgendamento={c.appointment_time}
                          />
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {c.protocol} · {CASE_TYPE_LABEL[c.case_type]} · CPF {formatarCpf(c.citizen?.cpf)} · {c.address?.neighborhood ?? 'Sem bairro'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Agendado: {formatarData(c.appointment_date)} · Responsável: {c.assigned_member?.full_name ?? 'não atribuído'}
                          {c.result ? ` · ${RESULT_LABEL[c.result] ?? c.result}` : ''}
                        </p>
                      </div>
                      <Button variant="outline" size="sm" asChild>
                        <Link to={`/casos/${c.id}`}>Abrir caso</Link>
                      </Button>
                    </div>
                  ))}
                  {secao.itens.length > limites[secao.chave] ? (
                    <div className="p-4">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setLimites((atual) => ({
                          ...atual,
                          [secao.chave]: Math.min(atual[secao.chave] + 100, secao.itens.length),
                        }))}
                      >
                        Mostrar mais {Math.min(100, secao.itens.length - limites[secao.chave])} registro(s)
                        {' '}({limites[secao.chave]} de {secao.itens.length} exibidos)
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ),
          )}
        </div>
      )}
    </>
  );
}
