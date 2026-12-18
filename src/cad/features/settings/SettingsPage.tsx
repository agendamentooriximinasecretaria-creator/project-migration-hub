import { useEffect, useState } from 'react';
import { Building2, Check, Download, Moon, Plus, RefreshCw, Settings2, Sun, Trash2 } from 'lucide-react';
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
} from '@/cad/components/ui';
import { PageHeader } from '@/cad/components/PageHeader';
import {
  useCreateLookup,
  useCreateReferenceYear,
  useLookups,
  useOrganization,
  useReferenceYears,
  useUpdateLookup,
  useUpdateReferenceYear,
  useUpdateOrganizationLogo,
} from '@/cad/features/hooks';
import { LOOKUP_CATEGORIES } from '@/cad/lib/constants';
import { modoDemo } from '@/cad/lib/supabase';
import { resetarBancoDemo } from '@/cad/demo/localDb';
import { EncerrarTurnoButton } from '@/cad/components/EncerrarTurnoButton';
import { definirTema, obterTema, type Tema } from '@/cad/lib/theme';

export function SettingsPage() {
  const { data: org, isLoading: carregandoOrg } = useOrganization();
  const { data: anos } = useReferenceYears();
  const criarAno = useCreateReferenceYear();
  const atualizarAno = useUpdateReferenceYear();
  const [categoria, setCategoria] = useState('result');
  const { data: lookups } = useLookups(categoria, false);
  const criarLookup = useCreateLookup();
  const atualizarLookup = useUpdateLookup();
  const [novoAno, setNovoAno] = useState('');
  const [novoLookup, setNovoLookup] = useState('');
  const [tema, setTema] = useState<Tema>(obterTema());
  const [instalacao, setInstalacao] = useState<Event | null>(null);
  const [logoUrl, setLogoUrl] = useState('');
  const atualizarLogo = useUpdateOrganizationLogo();

  useEffect(() => {
    setLogoUrl(org?.logo_url ?? '');
  }, [org?.logo_url]);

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

  return (
    <>
      <PageHeader titulo="Configurações" descricao="Opções configuráveis, anos de referência, identificação da organização, tema e PWA." />

      <Tabs defaultValue="opcoes">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="opcoes"><Settings2 className="mr-1 h-4 w-4" /> Opções dos campos</TabsTrigger>
          <TabsTrigger value="anos"><RefreshCw className="mr-1 h-4 w-4" /> Anos de referência</TabsTrigger>
          <TabsTrigger value="instituicao"><Building2 className="mr-1 h-4 w-4" /> Instituição</TabsTrigger>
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
                <Button type="submit" carregando={criarLookup.isPending} disabled={!novoLookup.trim()}>
                  <Plus className="h-4 w-4" /> Adicionar
                </Button>
              </form>
              <div className="divide-y divide-border rounded-xl border border-border">
                {(lookups ?? []).map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{l.label}</p>
                      <p className="text-xs text-muted-foreground">{l.value}</p>
                    </div>
                    {!l.active ? <Badge>Inativo</Badge> : null}
                    <Switch
                      aria-label={`Ativar/desativar ${l.label}`}
                      checked={l.active}
                      onCheckedChange={(v) => atualizarLookup.mutate({ id: l.id, dados: { active: v } })}
                    />
                  </div>
                ))}
                {(lookups ?? []).length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nenhuma opção nesta categoria.</p> : null}
              </div>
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
                {(anos ?? []).map((y) => (
                  <div key={y.id} className="flex items-center gap-3 px-3 py-3">
                    <div className="flex-1">
                      <p className="font-semibold">{y.label || y.year}</p>
                      <p className="text-xs text-muted-foreground">Ano {y.year}</p>
                    </div>
                    <Switch
                      aria-label={`Ativar ano ${y.year}`}
                      checked={y.active}
                      onCheckedChange={(v) => atualizarAno.mutate({ id: y.id, dados: { active: v } })}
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
              <p className="text-sm text-muted-foreground">
                A identificação institucional é administrada pelo painel global CADvisita.app.
              </p>
            </CardHeader>
            <CardContent>
              {carregandoOrg ? (
                <ListaSkeleton linhas={3} />
              ) : org ? (
                <>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-border p-3 sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">Nome</dt>
                    <dd className="font-medium">{org.name}</dd>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <dt className="text-xs text-muted-foreground">Sigla</dt>
                    <dd className="font-medium">{org.acronym || '—'}</dd>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <dt className="text-xs text-muted-foreground">Município</dt>
                    <dd className="font-medium">{org.city || '—'}{org.state ? ` / ${org.state}` : ''}</dd>
                  </div>
                </dl>
                <form
                  className="mt-5 space-y-3 border-t border-border pt-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    atualizarLogo.mutate(logoUrl.trim() || null);
                  }}
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="organization-logo-url">Brasão ou logotipo oficial (URL HTTPS)</Label>
                    <Input id="organization-logo-url" type="url" inputMode="url" placeholder="https://prefeitura.gov.br/brasao.png" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} maxLength={2048} aria-describedby="organization-logo-help" />
                    <p id="organization-logo-help" className="text-xs text-muted-foreground">Use um endereço HTTPS público para uma imagem PNG, JPG ou SVG. O brasão será mostrado no cabeçalho e nos relatórios PDF.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {logoUrl.trim() ? (
                      <img src={logoUrl.trim()} alt="Pré-visualização do brasão municipal" className="h-16 w-16 rounded-lg border border-border bg-card object-contain p-1" loading="lazy" />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground"><Building2 className="h-7 w-7" /></div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" disabled={modoDemo || atualizarLogo.isPending || (logoUrl.trim() === (org.logo_url ?? ''))} carregando={atualizarLogo.isPending}>Salvar brasão</Button>
                      <Button type="button" variant="outline" disabled={modoDemo || atualizarLogo.isPending || !org.logo_url} onClick={() => { setLogoUrl(''); atualizarLogo.mutate(null); }}>Remover</Button>
                    </div>
                  </div>
                  {atualizarLogo.isError ? <p role="alert" className="text-sm text-destructive">{atualizarLogo.error instanceof Error ? atualizarLogo.error.message : 'Não foi possível atualizar o brasão.'}</p> : null}
                  {modoDemo ? <p className="text-xs text-muted-foreground">A personalização institucional é habilitada quando a organização está conectada ao banco.</p> : null}
                </form>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Não foi possível carregar a identificação da organização.</p>
              )}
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
