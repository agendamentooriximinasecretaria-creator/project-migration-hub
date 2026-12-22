import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  ListaSkeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { useCases, useImportBatches, useImportRows } from '@/cad/features/hooks';
import { CASE_TYPE_LABEL, RESULTS } from '@/cad/lib/constants';
import { formatarDataHora, somenteDigitos } from '@/cad/lib/utils';
import type { CaseType, ImportPreviewRow, VisitStatus } from '@/cad/lib/types';
import { inferirTipoPlanilha } from './inferirTipoPlanilha';
import { cpfValido, normalizarDataPlanilha } from './validacaoImportacao';

function normalizar(v: unknown): string {
  return String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function dataIso(v: unknown): string {
  return normalizarDataPlanilha(v);
}

function dataHoraIso(v: unknown): string {
  const iso = dataIso(v);
  return iso ? iso + 'T12:00:00.000Z' : '';
}

function statusNormalizado(v: unknown): VisitStatus {
  const n = normalizar(v);
  if (n.startsWith('FEITO')) return 'realizado';
  if (n.startsWith('AGENDAD')) return 'agendado';
  if (n.startsWith('REAGEND')) return 'reagendado';
  if (n.includes('NAO REALIZ')) return 'nao_realizado';
  if (n.includes('CANCEL')) return 'cancelado';
  return 'pendente';
}

function situacaoNormalizada(v: unknown): string {
  const n = normalizar(v);
  if (n.includes('URGENTE')) return 'urgente';
  if (n.includes('PRIORIDADE')) return 'prioridade';
  if (n.includes('REAGEND')) return 'reagendado';
  if (!n) return '';
  return 'normal';
}

const MAP_RESULTADO: Record<string, string> = {
  'AGENDADO AO CAD': 'AGENDADO_AO_CAD',
  'CADASTRO JA FEITO': 'CADASTRO_JA_FEITO',
  'CADASTRO FEITO NA VISITA': 'CADASTRO_FEITO_NA_VISITA',
  'CADASTRO REALIZADO NO CAD': 'CADASTRO_REALIZADO_NO_CAD',
  'ATUALIZACAO FEITA NA VISITA': 'ATUALIZACAO_FEITA_NA_VISITA',
  'ATUALIZACAO REALIZADA NO CAD': 'ATUALIZACAO_REALIZADA_NO_CAD',
  'CASA FECHADA': 'CASA_FECHADA',
  'ENDERECO NAO ENCONTRADO': 'ENDERECO_NAO_ENCONTRADO',
  'VIAJANDO': 'VIAJANDO',
  'MUDOU DE ENDERECO': 'MUDOU_DE_ENDERECO',
  'NAO SE ENQUADRA': 'NAO_SE_ENQUADRA',
  'NAO SE ENQUADRA NOS REQUISITOS': 'NAO_SE_ENQUADRA',
  'INCLUSAO FEITA NA VISITA': 'CADASTRO_FEITO_NA_VISITA',
};

function resultadoNormalizado(v: unknown): { result: string; detail: string } {
  const texto = String(v ?? '').trim();
  const n = normalizar(texto);
  if (!n) return { result: '', detail: '' };
  const direto = MAP_RESULTADO[n];
  if (direto) return { result: direto, detail: '' };
  const conhecido = RESULTS.find((r) => normalizar(r.label) === n);
  if (conhecido) return { result: conhecido.value, detail: '' };
  return { result: 'OUTRO', detail: texto };
}

function acharCabecalho(linhas: unknown[][]): number {
  for (let i = 0; i < Math.min(10, linhas.length); i += 1) {
    const linha = linhas[i] ?? [];
    if (linha.some((c) => normalizar(c) === 'NOME')) return i;
  }
  return 2;
}

function mapearLinhas(workbook: XLSX.WorkBook, nomeArquivo = ''): ImportPreviewRow[] {
  const saida: ImportPreviewRow[] = [];
  let numeroLinha = 0;
  workbook.SheetNames.forEach((nomeAba) => {
    const tipo: CaseType | null = inferirTipoPlanilha(nomeAba, nomeArquivo);
    if (!tipo) return;
    const ws = workbook.Sheets[nomeAba];
    if (!ws) return;
    const linhas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }) as unknown[][];
    const cabecalhoIndex = acharCabecalho(linhas);
    const cabecalho = (linhas[cabecalhoIndex] ?? []).map((c) => normalizar(c));
    const achar = (parcial: string) => cabecalho.findIndex((h) => h.includes(parcial));
    const idx = {
      nome: achar('NOME'),
      nis: achar('NIS'),
      bairro: achar('BAIRRO'),
      logradouro: achar('TIPO LOGRADOURO'),
      endereco: achar('ENDERECO'),
      numero: achar('NUMERO'),
      celular: achar('CELULAR'),
      cpf: achar('CPF'),
      nascimento: achar('NASCIMENTO'),
      dataAgendamento: achar('DATA DO AGENDAMENTO'),
      observacao: achar('OBSERVACAO'),
      situacao: achar('SITUACAO'),
      recepcao: achar('RECEPCAO'),
      status: achar('STATUS'),
      dataVisita: achar('DATA DA VISITA'),
      resultados: achar('RESULTADO'),
      entrevistador: achar('ENTREVISTADOR'),
      id: achar('ID_INCLUSAO') >= 0 ? achar('ID_INCLUSAO') : achar('ID_ATUALIZACAO'),
    };
    const valor = (linha: unknown[], chaveIdx: number): unknown => (chaveIdx >= 0 ? linha[chaveIdx] : null);

    for (let i = cabecalhoIndex + 1; i < linhas.length; i += 1) {
      const linha = linhas[i] ?? [];
      if (!linha.some((v) => v !== null && v !== '')) continue;
      numeroLinha += 1;
      const nome = String(valor(linha, idx.nome) ?? '').trim();
      const cpfBruto = valor(linha, idx.cpf);
      const cpf = cpfBruto ? String(cpfBruto).replace(/\.0$/, '') : '';
      const cpfDigitos = somenteDigitos(cpf);
      const cpfNormalizado = cpfValido(cpfDigitos)
        ? cpfDigitos
        : cpfDigitos.length === 10 && cpfValido(`0${cpfDigitos}`)
          ? `0${cpfDigitos}`
          : '';
      const nis = somenteDigitos(String(valor(linha, idx.nis) ?? '').replace(/\.0$/, ''));
      const bairro = normalizar(valor(linha, idx.bairro));
      const endereco = String(valor(linha, idx.endereco) ?? '').trim();
      const res = resultadoNormalizado(valor(linha, idx.resultados));
      const situacaoBruta = String(valor(linha, idx.situacao) ?? '').trim();
      const situacao = situacaoNormalizada(situacaoBruta);
      const agendaBruta = valor(linha, idx.dataAgendamento);
      const nascimentoBruto = valor(linha, idx.nascimento);
      const visitaBruta = valor(linha, idx.dataVisita);
      const hoje = new Date().toISOString().slice(0, 10);
      const agenda = dataIso(agendaBruta);
      const nascimentoOrigem = dataIso(nascimentoBruto);
      const nascimento = nascimentoOrigem && nascimentoOrigem <= hoje ? nascimentoOrigem : '';
      const visitaOrigem = dataIso(visitaBruta);
      const visita = visitaOrigem && visitaOrigem <= hoje ? visitaOrigem : '';
      const legado = String(valor(linha, idx.id) ?? '').trim();
      const problemas: string[] = [];
      const alertas: string[] = [];
      const resultado = statusNormalizado(valor(linha, idx.status));
      if (!nome) problemas.push('Nome obrigatório vazio');
      if (!legado) problemas.push('Sem ID legado');
      if (cpf && !cpfNormalizado) alertas.push(`CPF de origem inválido ou ambíguo; cadastro seguirá sem CPF: ${cpf}`);
      if (cpfNormalizado && cpfNormalizado !== cpfDigitos) alertas.push('Zero inicial do CPF recuperado e validado.');
      if (nascimentoBruto !== null && nascimentoBruto !== undefined && nascimentoBruto !== '' && !nascimento) {
        alertas.push(`Nascimento não aproveitado por estar inválido ou no futuro: ${dataIso(nascimentoBruto) || String(nascimentoBruto)}`);
      }
      if (agendaBruta !== null && agendaBruta !== undefined && agendaBruta !== '' && !agenda) {
        alertas.push(`Data de agendamento original inválida; mantida em observação: ${String(agendaBruta)}`);
      }
      if (visitaBruta !== null && visitaBruta !== undefined && visitaBruta !== '' && !visita) {
        alertas.push(`Data efetiva da visita não aproveitada por ser inválida ou futura: ${visitaOrigem || String(visitaBruta)}`);
      }
      if (resultado === 'realizado' && !visita) {
        alertas.push('Origem indica visita realizada, mas não informa uma data efetiva válida; conferir o histórico.');
      }
      if (!agenda && (resultado === 'agendado' || resultado === 'reagendado')) {
        alertas.push('Agendamento sem data válida; ficará na lista de pendências até a equipe completar a data.');
      } else if (!agenda && resultado === 'pendente') {
        alertas.push('Sem data e sem status conclusivo na origem; importado como pendência sem horário.');
      }
      if (situacaoBruta && !['URGENTE', 'PRIORIDADE', 'NORMAL', 'REAGENDADO'].includes(normalizar(situacaoBruta))) {
        alertas.push(`Classificação original preservada: ${situacaoBruta}`);
      }
      if (res.result && resultado !== 'realizado') {
        alertas.push(`Resultado da planilha preservado para conferência, sem concluir a visita: ${res.detail || res.result}`);
      }
      const observacaoOriginal = String(valor(linha, idx.observacao) ?? '').trim();
      const observacao = [observacaoOriginal, ...alertas].filter(Boolean).join('\n');
      saida.push({
        row: numeroLinha,
        case_type: tipo,
        full_name: nome,
        cpf: cpfNormalizado,
        nis,
        birth_date: nascimento,
        mobile: somenteDigitos(String(valor(linha, idx.celular) ?? '').replace(/\.0$/, '')),
        neighborhood: bairro,
        street_type: normalizar(valor(linha, idx.logradouro)),
        street: endereco,
        number: String(valor(linha, idx.numero) ?? '').trim(),
        appointment_date: agenda,
        appointment_time: '',
        visit_date: visita ? dataHoraIso(visitaBruta) : '',
        situation: situacao,
        visit_status: resultado,
        observation: observacao,
        result: resultado === 'realizado' ? res.result : '',
        result_detail: resultado === 'realizado' ? res.detail : '',
        interviewer_name: String(valor(linha, idx.entrevistador) ?? '').trim(),
        reception_name: String(valor(linha, idx.recepcao) ?? '').trim(),
        legacy_id: legado,
        issue: [...problemas, ...alertas].length ? [...problemas, ...alertas].join('; ') : null,
        duplicate: false,
        valid: problemas.length === 0,
      });
    }
  });
  return saida;
}

export function ImportPage() {
  const { perfil } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [nomeArquivo, setNomeArquivo] = useState('');
  const [linhas, setLinhas] = useState<ImportPreviewRow[]>([]);
  const [analisando, setAnalisando] = useState(false);
  const [erroLeitura, setErroLeitura] = useState<string | null>(null);
  const [filtroAba, setFiltroAba] = useState<'todos' | 'prontos' | 'duplicados' | 'problemas'>('todos');
  const [ignorarDuplicados, setIgnorarDuplicados] = useState(true);
  const [paginaPreview, setPaginaPreview] = useState(1);
  const importar = useImportRows();
  const { data: lotes, isLoading } = useImportBatches();
  const { data: existentes } = useCases({ include_deleted: true, page_size: 1000, case_type: 'todos' });

  const chavesExistentes = useMemo(() => {
    const s = new Set<string>();
    (existentes?.items ?? []).forEach((c) => {
      if (c.legacy_id) s.add(`${c.case_type}|${c.legacy_id.toUpperCase()}`);
    });
    return s;
  }, [existentes]);

  async function aoSelecionar(arquivo: File) {
    setErroLeitura(null);
    setLinhas([]);
    setPaginaPreview(1);
    setNomeArquivo(arquivo.name);
    setAnalisando(true);
    try {
      const buffer = await arquivo.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
      const cru = mapearLinhas(wb, arquivo.name);
      if (cru.length === 0) {
        setErroLeitura('Não encontrei dados válidos. Em CSV, use INCLUSAO.csv ou ATUALIZACAO.csv; em Excel, use abas Inclusao e/ou Atualizacao com a coluna NOME.');
        return;
      }
      const vistos = new Set<string>();
      const processado = cru.map((linha) => {
        const chave = `${linha.case_type}|${linha.legacy_id.toUpperCase()}`;
        const dupExistente = Boolean(linha.legacy_id) && chavesExistentes.has(chave);
        const dupLote = Boolean(linha.legacy_id) && vistos.has(chave);
        if (linha.legacy_id) vistos.add(chave);
        const duplicate = dupExistente || dupLote;
        return {
          ...linha,
          duplicate,
          issue: linha.issue || (duplicate ? (dupExistente ? 'Já importado no banco' : 'Duplicado no arquivo') : null),
        };
      });
      setLinhas(processado);
    } catch (e) {
      setErroLeitura(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.');
    } finally {
      setAnalisando(false);
    }
  }

  const tendencias = useMemo(() => {
    const validos = linhas.filter((l) => l.valid && (!ignorarDuplicados || !l.duplicate));
    return {
      total: linhas.length,
      inclusoes: linhas.filter((l) => l.case_type === 'inclusao').length,
      atualizacoes: linhas.filter((l) => l.case_type === 'atualizacao').length,
      duplicados: linhas.filter((l) => l.duplicate).length,
      problemas: linhas.filter((l) => !l.valid).length,
      validas: linhas.filter((l) => l.valid).length,
      prontos: validos.length,
    };
  }, [linhas, ignorarDuplicados]);

  const exibidas = useMemo(() => {
    if (filtroAba === 'prontos') return linhas.filter((l) => l.valid && !l.duplicate);
    if (filtroAba === 'duplicados') return linhas.filter((l) => l.duplicate);
    if (filtroAba === 'problemas') return linhas.filter((l) => !l.valid);
    return linhas;
  }, [linhas, filtroAba]);
  const totalPaginasPreview = Math.max(1, Math.ceil(exibidas.length / 50));
  const paginaEfetiva = Math.min(paginaPreview, totalPaginasPreview);
  const linhasDaPagina = exibidas.slice((paginaEfetiva - 1) * 50, paginaEfetiva * 50);

  const podeImportar = linhas.length > 0 && tendencias.prontos > 0 && !importar.isPending;

  async function confirmar() {
    const enviar = linhas.filter((l) => l.valid && (!ignorarDuplicados || !l.duplicate));
    await importar.mutateAsync({ linhas: enviar, filename: nomeArquivo, importedBy: perfil?.full_name ?? 'Sistema' });
    setLinhas([]);
    setPaginaPreview(1);
    setNomeArquivo('');
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <>
      <PageHeader
        titulo="Importação de dados"
        descricao="Importa planilhas antigas de inclusão e atualização com conferência prévia, sem alterar a planilha original."
      />

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Upload className="h-4 w-4" /> Selecionar planilha (.xlsx, .xls ou .csv)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              aria-label="Arquivo da planilha"
              onChange={(e) => {
                const arquivo = e.target.files?.[0];
                if (arquivo) void aoSelecionar(arquivo);
              }}
              className="max-w-md"
            />
            {analisando ? <span className="text-sm text-muted-foreground">Analisando planilha…</span> : null}
          </div>
          <p className="text-xs text-muted-foreground">
            O sistema lê as abas Inclusao e Atualizacao (cabeçalho na linha 1–10). Para CSV, envie um arquivo por vez
            com nome INCLUSAO.csv ou ATUALIZACAO.csv. Campos cadastrais incompletos não impedem a continuidade da operação;
            somente nome e identificador legado são obrigatórios. Visitas sem data/status conclusivo entram como pendências,
            e datas/status de agendamento e reagendamento são preservados. Entrevistadores e recepção podem ser cadastrados
            como equipe operacional, sem criação de login. Alertas ficam disponíveis para conferência; a planilha original não é modificada.
          </p>
          {erroLeitura ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/30">{erroLeitura}</p> : null}
        </CardContent>
      </Card>

      {linhas.length > 0 ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Card className="p-3"><p className="text-xs text-muted-foreground">Linhas lidas</p><p className="text-xl font-bold">{tendencias.total}</p></Card>
            <Card className="p-3"><p className="text-xs text-muted-foreground">Inclusões</p><p className="text-xl font-bold">{tendencias.inclusoes}</p></Card>
            <Card className="p-3"><p className="text-xs text-muted-foreground">Atualizações</p><p className="text-xl font-bold">{tendencias.atualizacoes}</p></Card>
            <Card className="p-3"><p className="text-xs text-muted-foreground">Duplicados</p><p className="text-xl font-bold text-amber-700 dark:text-amber-400">{tendencias.duplicados}</p></Card>
            <Card className="p-3"><p className="text-xs text-muted-foreground">Linhas válidas</p><p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{tendencias.validas}</p></Card>
            <Card className="p-3"><p className="text-xs text-muted-foreground">Com problemas</p><p className="text-xl font-bold text-destructive">{tendencias.problemas}</p></Card>
            <Card className="p-3"><p className="text-xs text-muted-foreground">Prontos p/ importar</p><p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{tendencias.prontos}</p></Card>
          </div>

          <Card className="mb-4">
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={ignorarDuplicados} onChange={(e) => setIgnorarDuplicados(e.target.checked)} className="h-4 w-4 accent-brand-600" />
                  Ignorar duplicados já existentes no banco ao importar
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" onClick={() => { setLinhas([]); setNomeArquivo(''); setPaginaPreview(1); if (inputRef.current) inputRef.current.value = ''; }}>Cancelar e corrigir planilha</Button>
                  <Button variant="outline" onClick={() => inputRef.current?.click()}>Trocar arquivo</Button>
                  <Button carregando={importar.isPending} disabled={!podeImportar} onClick={() => void confirmar()}>
                    <CheckCircle2 className="h-4 w-4" /> Importar apenas {tendencias.prontos} linhas válidas
                  </Button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Arquivo: <strong>{nomeArquivo}</strong>. Linhas com problemas não são importadas; duplicados são ignorados quando a opção está marcada.
              </p>
            </CardContent>
          </Card>

          <Tabs value={filtroAba} onValueChange={(v) => { setFiltroAba(v as typeof filtroAba); setPaginaPreview(1); }}>
            <TabsList className="h-auto flex-wrap">
              <TabsTrigger value="todos">Todos ({linhas.length})</TabsTrigger>
              <TabsTrigger value="prontos">Prontos ({linhas.filter((l) => l.valid && !l.duplicate).length})</TabsTrigger>
              <TabsTrigger value="duplicados">Duplicados ({tendencias.duplicados})</TabsTrigger>
              <TabsTrigger value="problemas">Problemas ({tendencias.problemas})</TabsTrigger>
            </TabsList>
            <TabsContent value={filtroAba}>
              <Card className="overflow-hidden">
                <div className="scroll-thin max-h-[520px] overflow-auto">
                  <table className="w-full min-w-[1100px]">
                    <thead className="sticky top-0 border-b border-border bg-muted">
                      <tr>
                        <th className="table-head">#</th>
                        <th className="table-head">Tipo</th>
                        <th className="table-head">Nome</th>
                        <th className="table-head">CPF</th>
                        <th className="table-head">NIS</th>
                        <th className="table-head">Agendamento</th>
                        <th className="table-head">Status</th>
                        <th className="table-head">Situação</th>
                        <th className="table-head">Entrevistador</th>
                        <th className="table-head">ID legado</th>
                        <th className="table-head">Conferência</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {linhasDaPagina.map((l) => (
                        <tr key={`${l.row}-${l.legacy_id}`} className={!l.valid ? 'bg-rose-50/40 dark:bg-rose-950/20' : l.duplicate ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''}>
                          <td className="table-cell text-xs">{l.row}</td>
                          <td className="table-cell text-xs">{CASE_TYPE_LABEL[l.case_type]}</td>
                          <td className="table-cell max-w-[220px] truncate text-xs">{l.full_name}</td>
                          <td className="table-cell text-xs">{l.cpf || '—'}</td>
                          <td className="table-cell text-xs">{l.nis || '—'}</td>
                          <td className="table-cell whitespace-nowrap text-xs">{l.appointment_date || '—'}</td>
                          <td className="table-cell text-xs">{l.visit_status}</td>
                          <td className="table-cell text-xs">{l.situation || '—'}</td>
                          <td className="table-cell max-w-[140px] truncate text-xs">{l.interviewer_name || '—'}</td>
                          <td className="table-cell font-mono text-[10px]">{l.legacy_id || '—'}</td>
                          <td className="table-cell text-xs">
                            {l.issue ? (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                                <AlertTriangle className="h-3.5 w-3.5" /> {l.issue}
                              </span>
                            ) : (
                              <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">OK</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-3">
                  <p className="text-xs text-muted-foreground">Exibindo {exibidas.length === 0 ? 0 : (paginaEfetiva - 1) * 50 + 1}–{Math.min(paginaEfetiva * 50, exibidas.length)} de {exibidas.length} linhas nesta pré-visualização.</p>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" disabled={paginaEfetiva <= 1} onClick={() => setPaginaPreview((p) => Math.max(1, p - 1))}>Anterior</Button>
                    <span className="text-xs tabular-nums text-muted-foreground">Página {paginaEfetiva} de {totalPaginasPreview}</span>
                    <Button size="sm" variant="outline" disabled={paginaEfetiva >= totalPaginasPreview} onClick={() => setPaginaPreview((p) => Math.min(totalPaginasPreview, p + 1))}>Próxima</Button>
                  </div>
                </div>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      ) : (
        <Card className="mb-4">
          <EmptyState icone={<FileSpreadsheet className="h-5 w-5" />} titulo="Pré-visualização da importação" descricao="Selecione uma planilha para analisar inconsistências e duplicidades antes de confirmar." />
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>Lotes de importação</CardTitle></CardHeader>
        {isLoading ? (
          <ListaSkeleton linhas={4} />
        ) : (lotes ?? []).length === 0 ? (
          <EmptyState titulo="Nenhuma importação realizada" />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-y border-border bg-muted/50">
                <tr>
                  <th className="table-head">Arquivo</th>
                  <th className="table-head">Status</th>
                  <th className="table-head">Lidas</th>
                  <th className="table-head">Importadas</th>
                  <th className="table-head">Duplicadas</th>
                  <th className="table-head">Erros</th>
                  <th className="table-head">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(lotes ?? []).map((l) => (
                  <tr key={l.id}>
                    <td className="table-cell max-w-[260px] truncate text-sm font-medium">{l.filename}</td>
                    <td className="table-cell"><Badge>{l.status}</Badge></td>
                    <td className="table-cell tabular-nums">{l.total_rows}</td>
                    <td className="table-cell tabular-nums">{l.imported_rows}</td>
                    <td className="table-cell tabular-nums">{l.duplicate_rows}</td>
                    <td className="table-cell tabular-nums">{l.error_rows}</td>
                    <td className="table-cell text-xs text-muted-foreground">{formatarDataHora(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
