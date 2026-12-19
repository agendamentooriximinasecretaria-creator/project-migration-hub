import { useState } from 'react';
import { Calculator, Copy, Info } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select } from '@/cad/components/ui';
import {
  calcularPropostaComercialIgd,
  type PorteMunicipal,
} from '@/cad/lib/master-commercial';

const PORTE_OPTIONS = [
  { value: 'small-i', label: 'Pequeno I · até 20 mil habitantes' },
  { value: 'small-ii', label: 'Pequeno II · 20 mil a 50 mil habitantes' },
  { value: 'medium', label: 'Médio · 50 mil a 100 mil habitantes' },
  { value: 'large', label: 'Grande · acima de 100 mil habitantes' },
];

const REPASSE_REFERENCIA: Record<PorteMunicipal, number> = {
  'small-i': 8000,
  'small-ii': 15000,
  medium: 25000,
  large: 45000,
};

function moeda(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

export function MasterCommercialSimulator() {
  const [porte, setPorte] = useState<PorteMunicipal>('small-i');
  const [repasse, setRepasse] = useState(String(REPASSE_REFERENCIA['small-i']));
  const [municipio, setMunicipio] = useState('');
  const proposta = calcularPropostaComercialIgd(porte, Number(repasse));

  function alterarPorte(value: string) {
    const next = PORTE_OPTIONS.some((option) => option.value === value)
      ? value as PorteMunicipal
      : 'small-i';
    setPorte(next);
    setRepasse(String(REPASSE_REFERENCIA[next]));
  }

  async function copiarProposta() {
    const message = [
      `PROPOSTA COMERCIAL INDICATIVA — CADvisita.app`,
      municipio.trim() ? `Município: ${municipio.trim()}` : 'Município: a definir',
      `Porte populacional: ${PORTE_OPTIONS.find((option) => option.value === porte)?.label ?? porte}`,
      '',
      `Repasse mensal do IGD-PBF informado para simulação: ${moeda(proposta.repasseMensalInformado)}`,
      `Faixa indicativa da licença: ${moeda(proposta.valorMinimoMensal)} a ${moeda(proposta.valorMaximoMensal)} por mês`,
      `Valor de referência sugerido: ${moeda(proposta.valorRecomendadoMensal)} por mês`,
      `Capacidade inicial sugerida: até ${proposta.limiteRecomendadoOperadores} operadores`,
      '',
      'Esta é uma simulação comercial interna do CADvisita.app. A faixa de repasse digitada é uma estimativa do município, não um valor oficial sugerido pelo MDS. O IGD-PBF é apurado mensalmente pelo MDS conforme indicadores e metodologia vigente. A simulação não garante repasse, pontuação, elegibilidade ou autorização para usar recursos do IGD na contratação.',
      'A proposta final depende de análise das necessidades do município, do instrumento contratual e das regras oficiais de execução dos recursos.',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(message);
      toast.success('Proposta comercial copiada para a área de transferência.');
    } catch {
      toast.error('Não foi possível copiar a proposta. Verifique a permissão de área de transferência do navegador.');
    }
  }

  return (
    <Card className="mb-5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="h-4 w-4" /> Simulador de Proposta Comercial (IGD-PBF)
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Monte uma estimativa inicial de licença a partir do valor mensal informado pelo município.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="commercial-proposal-municipality">Município (opcional)</Label>
            <Input
              id="commercial-proposal-municipality"
              value={municipio}
              onChange={(event) => setMunicipio(event.target.value)}
              placeholder="Ex.: Prefeitura de Oriximiná"
              maxLength={120}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="commercial-proposal-size">Porte do município</Label>
            <Select
              value={porte}
              onValueChange={alterarPorte}
              options={PORTE_OPTIONS}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="commercial-proposal-igd">Repasse mensal estimado (R$)</Label>
            <Input
              id="commercial-proposal-igd"
              type="number"
              inputMode="decimal"
              min={0}
              max={99999999.99}
              step="100"
              value={repasse}
              onChange={(event) => setRepasse(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">Informe uma estimativa própria ou um valor observado no demonstrativo oficial.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border p-4">
            <p className="text-xs text-muted-foreground">Referência mínima · 10%</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{moeda(proposta.valorMinimoMensal)}</p>
          </div>
          <div className="rounded-xl border border-brand-300 bg-brand-50/60 p-4 dark:border-brand-800 dark:bg-brand-950/30">
            <p className="text-xs font-medium text-brand-800 dark:text-brand-200">Referência sugerida · 12,5%</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-brand-900 dark:text-brand-100">{moeda(proposta.valorRecomendadoMensal)}</p>
          </div>
          <div className="rounded-xl border border-border p-4">
            <p className="text-xs text-muted-foreground">Referência máxima · 15%</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{moeda(proposta.valorMaximoMensal)}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 p-3">
          <div>
            <p className="text-xs text-muted-foreground">Limite inicial sugerido para a proposta</p>
            <p className="text-lg font-semibold">{proposta.limiteRecomendadoOperadores} operadores</p>
          </div>
          <Badge className="border border-border bg-card text-muted-foreground">Simulação editável · não oficial</Badge>
          <Button type="button" onClick={() => void copiarProposta()}>
            <Copy className="mr-1 h-4 w-4" /> Copiar Proposta Comercial Formatada para WhatsApp
          </Button>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Atenção: os cenários de R$ 8 mil a R$ 45 mil são apenas referências iniciais editáveis, não uma faixa oficial do MDS. Os percentuais de 10% a 15% são uma regra interna de simulação comercial CADvisita, não uma recomendação do MDS nem uma garantia de que o recurso pode ser usado para contratar software. O IGD-PBF é calculado mensalmente conforme indicadores oficiais e a metodologia vigente.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Consulte as regras vigentes no{' '}
          <a
            className="font-medium text-brand-700 underline underline-offset-2 dark:text-brand-300"
            href="https://www.gov.br/mds/pt-br/acoes-e-programas/bolsa-familia/paginas/para-voce-gestor/indice-de-gestao-descentralizada/igd/"
            target="_blank"
            rel="noreferrer"
          >
            portal oficial do MDS
          </a>
          {' '}antes de apresentar a proposta ou considerar qualquer despesa com recursos do IGD.
        </p>
      </CardContent>
    </Card>
  );
}
