import { useEffect, useMemo, useState } from 'react';
import { Building2, Check, Download, MessageCircle, Moon, Plus, RefreshCw, Settings2, Sun, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  ListaSkeleton,
  Select,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import { criarBackupMunicipalZip } from '@/cad/lib/organization-backup-zip';
import { toast } from 'sonner';
import {
  useCreateLookup,
  useCreateReferenceYear,
  useLookups,
  useNeighborhoods,
  useOrganization,
  useReferenceYears,
  useSaveOrganizationSettings,
  useSetLookupOptionActive,
  useUpdateLookup,
  useUpdateOrganization,
  useUpdateOrganizationLogo,
  useUpdateReferenceYear,
  useExportOrganizationBackup,
} from '@/cad/features/hooks';
import { useAuth } from '@/cad/features/auth/AuthProvider';
import { LOOKUP_CATEGORIES } from '@/cad/lib/constants';
import { modoDemo } from '@/cad/lib/supabase';
import { resetarBancoDemo } from '@/cad/demo/localDb';
import { EncerrarTurnoButton } from '@/cad/components/EncerrarTurnoButton';
import { definirTema, obterTema, type Tema } from '@/cad/lib/theme';
import { gerarMensagemWhatsAppAgendamento, hojeISO, MODELO_WHATSAPP_PADRAO } from '@/cad/lib/utils';
import { OrganizationLogoField } from '@/cad/components/OrganizationLogoField';
import { isSafeOrganizationLogoUrl } from '@/cad/lib/organization-logo';

function numeroConfig(itens: { label: string; value: string; active: boolean }[] | undefined, chave: string, padrao: number): number {
  const valor = Number(itens?.find((item) => item.label === chave && item.active)?.value);
  return Number.isInteger(valor) && valor >= 1 && valor <= 365 ? valor : padrao;
}

export function SettingsPage() {
  const { isAdmin, canManage, canWrite } = useAuth();
  const podeGerenciar = isAdmin || canManage;
  const { data: org, isLoading: carregandoOrg } = useOrganization();
  const { data: anos } = useReferenceYears();
  const { data: bairrosAtivos = [] } = useNeighborhoods();
  const criarAno = useCreateReferenceYear();
  const atualizarAno = useUpdateReferenceYear();
  const [categoria, setCategoria] = useState('result');
  const { data: lookups } = useLookups(categoria, false);
  const { data: configuracaoWhatsApp } = useLookups('config_whatsapp', false);
  const { data: configuracaoPrazos } = useLookups('config_prazos', false);
  const criarLookup = useCreateLookup();
  const atualizarLookup = useUpdateLookup();
  const salvarWhatsApp = useSaveOrganizationSettings();
  const salvarPrazos = useSaveOrganizationSettings();
  const alterarBairro = useSetLookupOptionActive();
  const [novoAno, setNovoAno] = useState('');
  const [novoLookup, setNovoLookup] = useState('');
  const [tema, setTema] = useState<Tema>(obterTema());
  const [instalacao, setInstalacao] = useState<Event | null>(null);
  const [modeloWhatsApp, setModeloWhatsApp] = useState(MODELO_WHATSAPP_PADRAO);
  const [diasAtencao, setDiasAtencao] = useState('7');
  const [diasCritico, setDiasCritico] = useState('15');
  const [previaAberta, setPreviaAberta] = useState(false);
  const [compactandoBackup, setCompactandoBackup] = useState(false);
  const [nomeOrganizacao, setNomeOrganizacao] = useState('');
  const [siglaOrganizacao, setSiglaOrganizacao] = useState('');
  const [cnpjPrefeitura, setCnpjPrefeitura] = useState('');
  const [nomeFundo, setNomeFundo] = useState('');
  const [totalFamilias, setTotalFamilias] = useState('');
  const [gestorCad, setGestorCad] = useState('');
  const [secretarioAssistencia, setSecretarioAssistencia] = useState('');
  const atualizarOrganizacao = useUpdateOrganization();
  const salvarBrasao = useUpdateOrganizationLogo();
  const [logoUrl, setLogoUrl] = useState('');
  const exportarBackup = useExportOrganizationBackup();

  useEffect(() => {
    if (!org) return;
    setNomeOrganizacao(org.name ?? '');
    setSiglaOrganizacao(org.acronym ?? '');
    setCnpjPrefeitura(org.prefeitura_cnpj ?? '');
    setNomeFundo(org.social_assistance_fund_name ?? '');
    setTotalFamilias(org.cadunico_total_families == null ? '' : String(org.cadunico_total_families));
    setGestorCad(org.cadunico_manager_name ?? '');
    setSecretarioAssistencia(org.social_assistance_secretary_name ?? '');
    setLogoUrl(org.logo_url ?? '');
  }, [org?.id, org?.name, org?.acronym, org?.logo_url]);

  useEffect(() => {
    const salvo = configuracaoWhatsApp?.find((item) => item.label === 'modelo_padrao' && item.active)?.value;
    setModeloWhatsApp(salvo || MODELO_WHATSAPP_PADRAO);
  }, [configuracaoWhatsApp]);

  useEffect(() => {
    setDiasAtencao(String(numeroConfig(configuracaoPrazos, 'dias_atencao', 7)));
    setDiasCritico(String(numeroConfig(configuracaoPrazos, 'dias_critico', 15)));
  }, [configuracaoPrazos]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstalacao(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    const handler = () => setTema(obterTema());
    window.addEventListener('cad-tema-alterado', handler);
    return () => window.removeEventListener('cad-tema-alterado', handler);
  }, []);

  const bairrosCatalogo = useMemo(() => {
    const mapa = new Map<string, { label: string; active: boolean }>();
    bairrosAtivos.forEach((bairro) => {
      const chave = bairro.trim().toLocaleUpperCase('pt-BR');
      if (chave) mapa.set(chave, { label: bairro, active: true });
    });
    (lookups ?? []).filter((item) => item.category === 'neighborhood').forEach((item) => {
      const chave = item.label.trim().toLocaleUpperCase('pt-BR');
      if (chave) mapa.set(chave, { label: item.label, active: item.active });
    });
    return Array.from(mapa.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [bairrosAtivos, lookups]);

  const prazosValidos = Number.isInteger(Number(diasAtencao)) &&
    Number(diasAtencao) >= 1 && Number(diasAtencao) <= 365 &&
    Number.isInteger(Number(diasCritico)) && Number(diasCritico) >= 2 &&
    Number(diasCritico) <= 365 && Number(diasCritico) > Number(diasAtencao);
  const mensagemPreview = gerarMensagemWhatsAppAgendamento({
    nome: 'Maria da Silva',
    protocolo: 'CAD-2026-0001',
    data: hojeISO(),
    horario: '09:00',
    orgao: org?.name ?? 'Secretaria Municipal',
    modelo: modeloWhatsApp,
  });

  return (
    <>
      <PageHeader titulo="Configurações" descricao="Gerencie as opções dos campos, comunicação, prazos, identificação institucional e aparência do CADvisita.app." />

      <Tabs defaultValue="opcoes">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="opcoes"><Settings2 className="mr-1 h-4 w-4" /> Opções dos campos</TabsTrigger>
          <TabsTrigger value="anos"><RefreshCw className="mr-1 h-4 w-4" /> Anos de referência</TabsTrigger>
          <TabsTrigger value="instituicao"><Building2 className="mr-1 h-4 w-4" /> Instituição</TabsTrigger>
          <TabsTrigger value="seguranca"><Download className="mr-1 h-4 w-4" /> Segurança / Backup</TabsTrigger>
          <TabsTrigger value="comunicacao"><MessageCircle className="mr-1 h-4 w-4" /> Comunicação e WhatsApp</TabsTrigger>
          <TabsTrigger value="prazos"><RefreshCw className="mr-1 h-4 w-4" /> Prazos e alertas</TabsTrigger>
          <TabsTrigger value="aparencia"><Sun className="mr-1 h-4 w-4" /> Aparência e PWA</TabsTrigger>
        </TabsList>

        <TabsContent value="opcoes">
          <Card>
            <CardHeader>
              <CardTitle>Opções configuráveis dos campos de seleção</CardTitle>
              <p className="text-sm text-muted-foreground">Adicione, renomeie ou desative opções sem alterar o código. Categorias de situação e status usam valores fixos no banco; para estas, altere rótulo/ordem.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="max-w-md">
                <Label>Categoria</Label>
                <Select value={categoria} onValueChange={setCategoria} options={LOOKUP_CATEGORIES} />
              </div>
              {categoria === 'neighborhood' ? (
                <>
                  <form
                    className="flex flex-wrap gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const bairro = novoLookup.trim().toUpperCase();
                      if (!bairro) return;
                      criarLookup.mutate(
                        { category: 'neighborhood', label: bairro, value: bairro },
                        { onSuccess: () => setNovoLookup('') },
                      );
                    }}
                  >
                    <Input value={novoLookup} onChange={(e) => setNovoLookup(e.target.value)} placeholder="Cadastrar bairro…" className="max-w-sm" aria-label="Novo bairro" />
                    <Button type="submit" carregando={criarLookup.isPending} disabled={!novoLookup.trim() || !podeGerenciar}>
                      <Plus className="h-4 w-4" /> Adicionar bairro
                    </Button>
                  </form>
                  <p className="text-xs text-muted-foreground">Os bairros usados nos endereços aparecem automaticamente. Desativar um bairro impede novas seleções e filtros, mas preserva os endereços históricos.</p>
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {bairrosCatalogo.map((bairro) => (
                      <div key={bairro.label} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{bairro.label}</p>
                          <p className="text-xs text-muted-foreground">{bairro.active ? 'Disponível para novas seleções' : 'Desativado (mantido no histórico)'}</p>
                        </div>
                        {!bairro.active ? <Badge>Inativo</Badge> : null}
                        <Switch
                          aria-label={`Ativar/desativar bairro ${bairro.label}`}
                          checked={bairro.active}
                          disabled={!podeGerenciar || alterarBairro.isPending}
                          onCheckedChange={(active) => alterarBairro.mutate({ category: 'neighborhood', label: bairro.label, active })}
                        />
                      </div>
                    ))}
                    {bairrosCatalogo.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nenhum bairro encontrado. Cadastre o primeiro bairro acima.</p> : null}
                  </div>
                </>
              ) : (
                <>
                  <form
                    className="flex flex-wrap gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!novoLookup.trim()) return;
                      criarLookup.mutate(
                        { category: categoria, label: novoLookup.trim() },
                        { onSuccess: () => setNovoLookup('') },
                      );
                    }}
                  >
                    <Input value={novoLookup} onChange={(e) => setNovoLookup(e.target.value)} placeholder="Novo item…" className="max-w-sm" aria-label="Nova opção" />
                    <Button type="submit" carregando={criarLookup.isPending} disabled={!novoLookup.trim() || !podeGerenciar}>
                      <Plus className="h-4 w-4" /> Adicionar
                    </Button>
                  </form>
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {(lookups ?? []).map((item) => (
                      <div key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{item.label}</p>
                          <p className="text-xs text-muted-foreground">{item.value}</p>
                        </div>
                        {!item.active ? <Badge>Inativo</Badge> : null}
                        <Switch
                          aria-label={`Ativar/desativar ${item.label}`}
                          checked={item.active}
                          disabled={!podeGerenciar}
                          onCheckedChange={(active) => atualizarLookup.mutate({ id: item.id, dados: { active } })}
                        />
                      </div>
                    ))}
                    {(lookups ?? []).length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nenhuma opção nesta categoria.</p> : null}
                  </div>
                </>
              )}
              {!podeGerenciar ? <p className="text-xs text-muted-foreground">Somente administrador municipal ou coordenador pode alterar o catálogo.</p> : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="anos">
          <Card>
            <CardHeader><CardTitle>Anos de referência</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const ano = Number(novoAno);
                  if (!ano || ano < 2000 || ano > 2100) return;
                  criarAno.mutate({ year: ano }, { onSuccess: () => setNovoAno('') });
                }}
              >
                <Input type="number" value={novoAno} onChange={(e) => setNovoAno(e.target.value)} placeholder="2028" className="w-32" aria-label="Novo ano" />
                <Button type="submit" carregando={criarAno.isPending} disabled={!novoAno}>
                  <Plus className="h-4 w-4" /> Adicionar ano
                </Button>
              </form>
              <div className="divide-y divide-border rounded-xl border border-border">
                {(anos ?? []).map((ano) => (
                  <div key={ano.id} className="flex items-center gap-3 px-3 py-3">
                    <div className="flex-1">
                      <p className="font-semibold">{ano.label || ano.year}</p>
                      <p className="text-xs text-muted-foreground">Ano {ano.year}</p>
                    </div>
                    <Switch
                      aria-label={`Ativar ano ${ano.year}`}
                      checked={ano.active}
                      onCheckedChange={(active) => atualizarAno.mutate({ id: ano.id, dados: { active } })}
                    />
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Ao iniciar um novo exercício, cadastre o novo ano; os registros anteriores permanecem disponíveis no histórico.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="instituicao">
          <Card>
            <CardHeader>
              <CardTitle>Dados da organização</CardTitle>
              <p className="text-sm text-muted-foreground">Município, UF, slug, nome, sigla e brasão da organização vinculada ao seu acesso.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {carregandoOrg ? (
                <ListaSkeleton linhas={4} />
              ) : org ? (
                <>
                  <form
                    className="space-y-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!isAdmin) return;
                      const total = totalFamilias.trim() ? Number(totalFamilias) : null;
                      if (total !== null && (!Number.isInteger(total) || total < 0)) return;
                      atualizarOrganizacao.mutate({
                        name: nomeOrganizacao.trim(), acronym: siglaOrganizacao.trim() || null,
                        prefeitura_cnpj: cnpjPrefeitura, social_assistance_fund_name: nomeFundo,
                        cadunico_total_families: total, cadunico_manager_name: gestorCad,
                        social_assistance_secretary_name: secretarioAssistencia,
                      });
                    }}
                  >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="organizacao-nome">Nome do órgão / secretaria</Label>
                        <Input
                          id="organizacao-nome"
                          value={nomeOrganizacao}
                          onChange={(event) => setNomeOrganizacao(event.target.value)}
                          disabled={!isAdmin || !canWrite}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="organizacao-sigla">Sigla institucional</Label>
                        <Input
                          id="organizacao-sigla"
                          value={siglaOrganizacao}
                          onChange={(event) => setSiglaOrganizacao(event.target.value)}
                          disabled={!isAdmin || !canWrite}
                        />
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <Label>Brasão / logotipo oficial</Label>
                        <OrganizationLogoField idPrefix="organizacao-brasao" value={logoUrl} onChange={setLogoUrl} readOnly={!isAdmin || !canWrite} />
                        {isAdmin && canWrite ? (
                          <div className="flex flex-wrap gap-2">
                            <Button type="button" disabled={salvarBrasao.isPending || (logoUrl.trim() !== '' && !isSafeOrganizationLogoUrl(logoUrl))} onClick={() => salvarBrasao.mutate(logoUrl.trim() || null)}>
                              {salvarBrasao.isPending ? 'Salvando…' : 'Salvar brasão'}
                            </Button>
                            <Button type="button" variant="outline" disabled={salvarBrasao.isPending || !org.logo_url} onClick={() => { setLogoUrl(''); salvarBrasao.mutate(null); }}>Remover brasão</Button>
                          </div>
                        ) : null}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Label htmlFor="organizacao-municipio">Município / UF</Label>
                          <Badge>Definido no cadastro do município</Badge>
                        </div>
                        <Input
                          id="organizacao-municipio"
                          value={[org.city, org.state].filter(Boolean).join(' / ')}
                          readOnly
                          disabled
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="prefeitura-cnpj">CNPJ da Prefeitura</Label>
                        <Input id="prefeitura-cnpj" value={cnpjPrefeitura} onChange={(event) => setCnpjPrefeitura(event.target.value)} disabled={!isAdmin || !canWrite} maxLength={18} placeholder="00.000.000/0001-00" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="fundo-assistencia">Fundo Municipal de Assistência Social</Label>
                        <Input id="fundo-assistencia" value={nomeFundo} onChange={(event) => setNomeFundo(event.target.value)} disabled={!isAdmin || !canWrite} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="total-familias-cadunico">Total de famílias de referência no CadÚnico</Label>
                        <Input id="total-familias-cadunico" type="number" min={0} value={totalFamilias} onChange={(event) => setTotalFamilias(event.target.value)} disabled={!isAdmin || !canWrite} />
                        <p className="text-xs text-muted-foreground">Usado como denominador de referência no relatório municipal, não como consulta federal automática.</p>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="gestor-cadunico">Gestor Municipal do CadÚnico</Label>
                        <Input id="gestor-cadunico" value={gestorCad} onChange={(event) => setGestorCad(event.target.value)} disabled={!isAdmin || !canWrite} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="secretario-assistencia">Secretário(a) de Assistência Social</Label>
                        <Input id="secretario-assistencia" value={secretarioAssistencia} onChange={(event) => setSecretarioAssistencia(event.target.value)} disabled={!isAdmin || !canWrite} />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Label htmlFor="organizacao-slug">Identificador (slug)</Label>
                          <Badge>Protegido</Badge>
                        </div>
                        <Input id="organizacao-slug" value={org.slug || ''} readOnly disabled />
                      </div>
                    </div>
                    {isAdmin ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <Button
                          type="submit"
                          disabled={
                            !nomeOrganizacao.trim() ||
                            atualizarOrganizacao.isPending ||
                            (nomeOrganizacao.trim() === org.name &&
                              (siglaOrganizacao.trim() || null) === org.acronym && cnpjPrefeitura === (org.prefeitura_cnpj ?? '') &&
                              nomeFundo === (org.social_assistance_fund_name ?? '') && totalFamilias === (org.cadunico_total_families == null ? '' : String(org.cadunico_total_families)) &&
                              gestorCad === (org.cadunico_manager_name ?? '') && secretarioAssistencia === (org.social_assistance_secretary_name ?? ''))
                          }
                          carregando={atualizarOrganizacao.isPending}
                        >
                          Salvar dados institucionais
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          O administrador municipal pode editar somente os dados da organização vinculada ao próprio acesso.
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Somente o administrador municipal pode editar os dados institucionais.
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Município/UF, identificador (slug), status e classificação de modelo permanecem protegidos.
                    </p>
                  </form>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Não foi possível carregar a identificação da organização.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="comunicacao">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><MessageCircle className="h-4 w-4" /> Modelo padrão de WhatsApp</CardTitle>
              <p className="text-sm text-muted-foreground">Este texto será usado no botão “Avisar Agendamento” das visitas agendadas ou reagendadas.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="modelo-whatsapp">Mensagem padrão</Label>
                <Textarea id="modelo-whatsapp" value={modeloWhatsApp} onChange={(event) => setModeloWhatsApp(event.target.value)} rows={8} maxLength={4000} />
                <p className="text-xs text-muted-foreground">Variáveis disponíveis: <code>{'{cidadao}'}</code> responsável familiar, <code>{'{protocolo}'}</code> protocolo, <code>{'{data}'}</code> data e horário agendado, <code>{'{orgao}'}</code> secretaria / CRAS.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setPreviaAberta((atual) => !atual)}>
                  <MessageCircle className="h-4 w-4" /> {previaAberta ? 'Ocultar prévia' : 'Testar prévia'}
                </Button>
                <Button
                  onClick={() => salvarWhatsApp.mutate({
                    category: 'config_whatsapp',
                    settings: [{ key: 'modelo_padrao', value: modeloWhatsApp.trim() }],
                  })}
                  disabled={!podeGerenciar || !modeloWhatsApp.trim() || salvarWhatsApp.isPending}
                  carregando={salvarWhatsApp.isPending}
                >
                  Salvar modelo
                </Button>
                <Button type="button" variant="ghost" onClick={() => setModeloWhatsApp(MODELO_WHATSAPP_PADRAO)}>Restaurar padrão</Button>
              </div>
              {!podeGerenciar ? <p className="text-xs text-muted-foreground">Somente administrador municipal ou coordenador pode alterar o modelo.</p> : null}
              {previaAberta ? (
                <div className="rounded-xl border border-border bg-muted/40 p-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prévia gerada</p>
                  <p className="whitespace-pre-wrap text-sm">{mensagemPreview}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="prazos">
          <Card>
            <CardHeader>
              <CardTitle>Parâmetros de prazos e alertas</CardTitle>
              <p className="text-sm text-muted-foreground">Defina quando os indicadores de tempo passam de recente para atenção e de atenção para crítico.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="dias-atencao">Dias para alerta de Atenção</Label>
                  <Input id="dias-atencao" type="number" min={1} max={365} value={diasAtencao} onChange={(event) => setDiasAtencao(event.target.value)} />
                  <p className="text-xs text-muted-foreground">Padrão: 7 dias sem visita.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dias-critico">Dias para alerta Crítico / Fora do Prazo</Label>
                  <Input id="dias-critico" type="number" min={2} max={365} value={diasCritico} onChange={(event) => setDiasCritico(event.target.value)} />
                  <p className="text-xs text-muted-foreground">Padrão: 15 dias. Deve ser maior que o prazo de Atenção.</p>
                </div>
              </div>
              {!prazosValidos ? <p role="alert" className="text-sm text-destructive">Informe dias inteiros entre 1 e 365 e mantenha o prazo crítico acima do prazo de atenção.</p> : null}
              <Button
                onClick={() => salvarPrazos.mutate({
                  category: 'config_prazos',
                  settings: [
                    { key: 'dias_atencao', value: String(Number(diasAtencao)) },
                    { key: 'dias_critico', value: String(Number(diasCritico)) },
                  ],
                })}
                disabled={!podeGerenciar || !prazosValidos || salvarPrazos.isPending}
                carregando={salvarPrazos.isPending}
              >
                Salvar parâmetros
              </Button>
              {!podeGerenciar ? <p className="text-xs text-muted-foreground">Somente administrador municipal ou coordenador pode alterar os prazos.</p> : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="seguranca">
          <Card>
            <CardHeader><CardTitle>Backup completo dos dados municipais</CardTitle><p className="text-sm text-muted-foreground">Exportação limitada à organização autenticada, com registro de auditoria após a leitura completa de todos os lotes. Disponível em JSON e ZIP organizado por pastas.</p></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm">Inclui cidadãos, endereços, composição familiar, casos/atendimentos, agendamentos, visitas, resultados e histórico de auditoria. As consultas usam a sessão autenticada e a RLS do município.</p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={!isAdmin || modoDemo || exportarBackup.isPending || compactandoBackup} carregando={exportarBackup.isPending} onClick={() => exportarBackup.mutate(undefined, { onSuccess: ({ filename, backup }) => {
                  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
                  const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
                  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                } })}><Download className="h-4 w-4" /> Exportar backup (.JSON)</Button>
                <Button variant="outline" disabled={!isAdmin || modoDemo || exportarBackup.isPending || compactandoBackup} carregando={compactandoBackup} onClick={() => exportarBackup.mutate(undefined, { onSuccess: async ({ filename, backup }) => {
                  setCompactandoBackup(true);
                  try {
                    const arquivo = await criarBackupMunicipalZip(backup, filename);
                    const url = URL.createObjectURL(arquivo.blob); const link = document.createElement('a'); link.href = url; link.download = arquivo.filename; link.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível compactar o backup.'); }
                  finally { setCompactandoBackup(false); }
                } })}><Download className="h-4 w-4" /> Exportar backup (.ZIP)</Button>
              </div>
              {!isAdmin ? <p className="text-xs text-muted-foreground">Somente administrador municipal pode exportar o backup. O Master global não recebe leitura ampla de todos os municípios por esta tela.</p> : null}
              {modoDemo ? <p className="text-xs text-muted-foreground">Disponível somente na organização conectada; a demonstração usa dados locais e não possui backup remoto.</p> : null}
              <p className="text-xs text-muted-foreground">O arquivo contém dados pessoais e registros de campo. O ZIP separa os dados em pastas de cidadãos, casos, visitas e auditoria, além de incluir um manifesto com contagens. Armazene-o em local protegido e controle o compartilhamento conforme LGPD e normas locais.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="aparencia">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Sun className="h-4 w-4" /> Tema</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">Escolha entre o tema claro e o escuro. A preferência fica salva no navegador.</p>
                <div className="flex gap-2">
                  <Button
                    variant={tema === 'claro' ? 'default' : 'outline'}
                    onClick={() => {
                      definirTema('claro');
                      setTema('claro');
                    }}
                  >
                    <Sun className="h-4 w-4" /> Claro
                  </Button>
                  <Button
                    variant={tema === 'escuro' ? 'default' : 'outline'}
                    onClick={() => {
                      definirTema('escuro');
                      setTema('escuro');
                    }}
                  >
                    <Moon className="h-4 w-4" /> Escuro
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Download className="h-4 w-4" /> PWA (instalar no dispositivo)</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  O sistema é um PWA: pode ser instalado em computadores, tablets e celulares. Em produção, abra pelo HTTPS e use o menu
                  do navegador &ldquo;Instalar app&rdquo; ou &ldquo;Adicionar à tela inicial&rdquo;.
                </p>
                {instalacao ? (
                  <Button
                    onClick={async () => {
                      const prompt = instalacao as Event & { prompt?: () => Promise<void> };
                      await prompt.prompt?.();
                      setInstalacao(null);
                    }}
                  >
                    Instalar agora
                  </Button>
                ) : (
                  <Badge>Instalação disponível pelo navegador</Badge>
                )}
              </CardContent>
            </Card>

            {modoDemo ? (
              <Card className="lg:col-span-2 border-amber-200 dark:border-amber-900">
                <CardHeader><CardTitle className="flex items-center gap-2 text-amber-800 dark:text-amber-300"><Trash2 className="h-4 w-4" /> Dados do modo demonstração</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    O modo demonstração armazena os dados no <strong>localStorage do navegador</strong> (sem conexão externa). Use
                    para testar. Para voltar aos 713 registros originais da planilha, limpe os dados locais.
                  </p>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      if (window.confirm('Apagar todas as alterações locais e recarregar os dados originais?')) {
                        resetarBancoDemo();
                        window.location.reload();
                      }
                    }}
                  >
                    Limpar dados locais e restaurar demonstração
                  </Button>
                </CardContent>
              </Card>
            ) : null}

            {!modoDemo ? (
              <Card className="lg:col-span-2">
                <CardHeader><CardTitle className="flex items-center gap-2"><Trash2 className="h-4 w-4" /> Dispositivo compartilhado</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Ao terminar o turno, sincronize ou descarte explicitamente as operações pendentes e remova o cache local deste dispositivo antes de entregá-lo a outro agente.</p>
                  <EncerrarTurnoButton />
                </CardContent>
              </Card>
            ) : null}

            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="flex items-center gap-2"><Check className="h-4 w-4" /> Conexão atual</CardTitle></CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {modoDemo
                  ? 'Modo demonstração local ativo (localStorage). Nenhuma conexão com Supabase externo.'
                  : 'Conectado ao Lovable Cloud. As permissões são verificadas no servidor.'}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}
