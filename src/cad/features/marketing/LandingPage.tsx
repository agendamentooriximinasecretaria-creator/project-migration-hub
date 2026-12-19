import { useState, type ReactNode } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, BadgeCheck, BarChart3, Check, CheckCircle2,
  Clock3, CloudOff, Database, Download, ExternalLink, FileArchive, FileCheck2, Fingerprint,
  LockKeyhole, LogIn, MapPin, Navigation, ShieldCheck, Users, Wifi, Workflow,
} from 'lucide-react';

const WHATSAPP_MESSAGE = 'Olá! Gostaria de conhecer o CADvisita.app e receber uma apresentação para o meu município.';
const WHATSAPP_PHONE = '559384238790';
const WHATSAPP_URL = 'https://web.whatsapp.com/send?phone=' + WHATSAPP_PHONE + '&text=' + encodeURIComponent(WHATSAPP_MESSAGE);

const navigation = [
  { href: '#recursos', label: 'Recursos' },
  { href: '#campo', label: 'Operação de campo' },
  { href: '#cadunico', label: 'CadÚnico' },
  { href: '#gestao', label: 'Prestação de contas' },
  { href: '#seguranca', label: 'Segurança' },
];

function BrandMark() {
  return (
    <a href="#inicio" className="inline-flex shrink-0 items-center gap-2.5" aria-label="CADvisita.app — início">
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-card">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="leading-none">
        <span className="block text-[17px] font-extrabold tracking-tight text-foreground">CADvisita<span className="text-brand-700">.app</span></span>
        <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Gestão social municipal</span>
      </span>
    </a>
  );
}

function WhatsAppLink({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className={className}
      aria-label="Abrir conversa com o WhatsApp comercial do CADvisita.app">
      {children}
    </a>
  );
}

function SectionHeading({ eyebrow, title, description, centered = false }: {
  eyebrow: string; title: string; description: string; centered?: boolean;
}) {
  return (
    <div className={centered ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-700">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-[2.7rem] lg:leading-[1.12]">{title}</h2>
      <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">{description}</p>
    </div>
  );
}

function FieldTabletMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[700px]">
      <div className="absolute -left-12 top-8 -z-10 h-48 w-48 rounded-full bg-brand-500/15 blur-[70px]" />
      <div className="absolute -right-12 bottom-0 -z-10 h-52 w-52 rounded-full bg-accent-500/15 blur-[75px]" />
      <div className="relative rounded-[2rem] border border-white/80 bg-gradient-to-br from-card via-card to-brand-50/70 p-2 shadow-pop ring-1 ring-border/50 dark:from-card dark:to-brand-900/20 sm:rounded-[2.4rem] sm:p-3">
        <div className="overflow-hidden rounded-[1.5rem] border border-border/70 bg-background shadow-inner sm:rounded-[1.8rem]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-card/95 px-3.5 py-3 backdrop-blur sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-card"><ShieldCheck className="h-[18px] w-[18px]" /></span>
              <div><p className="text-xs font-extrabold text-foreground">CADvisita.app</p><p className="text-[10px] text-muted-foreground">Município demonstrativo · Operador de campo</p></div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1.5 rounded-full border border-accent-200 bg-accent-50 dark:bg-accent-950/50 px-2.5 py-1.5 text-[9px] font-bold text-accent-800 dark:text-accent-300 sm:inline-flex"><Wifi className="h-3 w-3" /> Conexão ativa</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-200 bg-accent-50 dark:bg-accent-950/50 px-2.5 py-1.5 text-[9px] font-bold text-accent-800 dark:text-accent-300"><CheckCircle2 className="h-3 w-3" /> Fila pronta · 0 pendências</span>
            </div>
          </div>
          <div className="grid gap-3 p-3 sm:gap-4 sm:p-5 lg:grid-cols-[1.08fr_.92fr]">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700 dark:text-brand-400">Visita domiciliar em campo</p><p className="mt-1 text-base font-extrabold tracking-tight text-foreground">Localização do atendimento</p></div>
                <span className="rounded-xl bg-brand-50 p-2 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"><MapPin className="h-4 w-4" /></span>
              </div>
              <div className="relative isolate overflow-hidden rounded-2xl border border-border/70 bg-muted/70 p-2.5 shadow-inner sm:p-3">
                <div className="relative h-[190px] overflow-hidden rounded-xl border border-border/60 bg-accent-50/70 dark:bg-accent-950/50 dark:bg-slate-900/70 sm:h-[215px]">
                  <div className="absolute inset-0 opacity-70 [background-image:linear-gradient(0deg,transparent_0%,transparent_47%,var(--color-border)_48%,var(--color-border)_50%,transparent_51%),linear-gradient(90deg,transparent_0%,transparent_47%,var(--color-border)_48%,var(--color-border)_50%,transparent_51%)] [background-size:76px_64px]" />
                  <div className="absolute -left-8 top-12 h-8 w-[120%] rotate-[-13deg] rounded-full border-y border-border/70 bg-card/90 shadow-sm" />
                  <div className="absolute -left-8 top-[62%] h-7 w-[120%] rotate-[11deg] rounded-full border-y border-border/70 bg-card/90 shadow-sm" />
                  <div className="absolute left-[24%] -top-8 h-[140%] w-7 rotate-[17deg] rounded-full border-x border-border/70 bg-card/90 shadow-sm" />
                  <div className="absolute right-[23%] -top-8 h-[140%] w-6 rotate-[-10deg] rounded-full border-x border-border/70 bg-card/90 shadow-sm" />
                  <div className="absolute left-[8%] top-[14%] h-9 w-16 rounded-md border border-accent-200/80 bg-accent-100/80 dark:bg-accent-900/30" />
                  <div className="absolute bottom-[14%] left-[10%] h-7 w-20 rounded-md border border-accent-200/80 bg-accent-100/80 dark:bg-accent-900/30" />
                  <div className="absolute right-[8%] top-[14%] h-12 w-14 rounded-md border border-brand-200/80 bg-brand-100/80 dark:bg-brand-900/30" />
                  <div className="absolute bottom-[12%] right-[8%] h-8 w-24 rounded-md border border-brand-200/80 bg-brand-100/80 dark:bg-brand-900/30" />
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                    <span className="absolute -inset-5 animate-ping rounded-full bg-brand-400/20" />
                    <span className="absolute -inset-3 rounded-full border border-brand-500/35 bg-brand-400/15" />
                    <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-card bg-brand-700 text-white shadow-pop"><MapPin className="h-4 w-4" /></span>
                  </div>
                  <div className="absolute left-3 top-3 rounded-lg border border-border/70 bg-card/90 px-2.5 py-1.5 text-[9px] font-semibold text-foreground shadow-card backdrop-blur">Área de atendimento</div>
                  <div className="absolute bottom-3 left-3 rounded-lg border border-border/70 bg-card/90 px-2.5 py-1.5 text-[9px] font-semibold text-foreground shadow-card backdrop-blur">-1.759° · -55.866° <span className="ml-1 text-muted-foreground">exemplo</span></div>
                  <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-accent-200 bg-accent-50/95 dark:bg-accent-950/50 px-2.5 py-1.5 text-[9px] font-bold text-accent-800 dark:text-accent-300 shadow-sm"><Navigation className="h-3 w-3" /> GPS disponível</div>
                  <div className="absolute bottom-3 right-3 rounded-lg border border-border/70 bg-card/90 px-2.5 py-1.5 text-[9px] font-bold text-foreground shadow-card backdrop-blur">Precisão exemplo: 3,8 m</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-border/70 bg-card/95 p-3 shadow-card"><p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Coordenada</p><p className="mt-1 text-xs font-bold tabular-nums text-foreground">-1.759 / -55.866</p></div>
                <div className="rounded-xl border border-border/70 bg-card/95 p-3 shadow-card"><p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Precisão informada</p><p className="mt-1 text-xs font-bold text-foreground">3,8 metros · exemplo</p></div>
              </div>
            </div>
            <div className="space-y-3">
              <div className="rounded-2xl border border-border/70 bg-card/95 p-3.5 shadow-card backdrop-blur-md">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-accent-100 to-brand-100 text-xs font-extrabold text-brand-800 dark:from-accent-900/30 dark:to-brand-900/40 dark:text-brand-200">FD</span>
                    <div><p className="text-xs font-extrabold text-foreground">Família demonstrativa</p><p className="mt-0.5 text-[10px] text-muted-foreground">Bairro Centro · CV-2026-0084</p></div>
                  </div>
                  <span className="rounded-full bg-brand-50 px-2 py-1 text-[9px] font-bold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">Ficha 360°</span>
                </div>
                <div className="mt-4 flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-muted-foreground"><span>Régua de acompanhamento</span><span>18 de 24 meses</span></div>
                <div className="mt-2 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[3px]" aria-label="Régua ilustrativa dos 24 meses">
                  {Array.from({ length: 24 }, (_, index) => <span key={index} className={'h-2.5 rounded-sm ' + (index < 18 ? 'bg-accent-500' : index < 23 ? 'bg-amber-400' : 'bg-rose-500')} />)}
                </div>
                <div className="mt-2 flex justify-between text-[9px] text-muted-foreground"><span>Atualizado</span><span>Alerta preventivo</span><span>Limite ilustrativo</span></div>
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-accent-50 px-2.5 py-2 text-[10px] font-bold text-accent-800 dark:bg-accent-950/60 dark:text-accent-300"><CheckCircle2 className="h-3.5 w-3.5" /> Acompanhamento cadastral · dados de exemplo</div>
              </div>
              <div className="rounded-xl border border-brand-200/70 bg-gradient-to-br from-brand-50/80 to-card p-3.5 dark:from-brand-900/20">
                <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2 text-brand-800 dark:text-brand-200"><FileCheck2 className="h-4 w-4" /><span className="text-[10px] font-extrabold">Registro de assinatura</span></div><span className="rounded-full bg-accent-100 px-2 py-0.5 text-[9px] font-bold text-accent-800 dark:bg-accent-900/40 dark:text-accent-200">Demonstrativo</span></div>
                <div className="mt-2 flex h-[66px] items-center justify-center rounded-lg border border-brand-200/60 bg-card/80">
                  <svg viewBox="0 0 280 68" className="h-14 w-full max-w-[280px] text-brand-800 dark:text-brand-200" role="img" aria-label="Traço ilustrativo de assinatura manuscrita">
                    <path d="M8 44 C18 7 30 16 27 42 S40 57 52 31 C57 21 62 17 65 39 S80 59 91 32 C101 8 108 25 104 43 S116 53 126 40 C139 22 142 17 145 33 C150 59 166 47 174 33 C185 13 195 18 189 42 C185 60 201 53 211 42 C224 27 229 17 235 29 C242 45 250 49 272 22" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" />
                  </svg>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-[9px] text-muted-foreground"><span>Coleta manuscrita opcional</span><span>Data/hora conforme registro</span></div>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-card/90 px-4 py-2.5 text-[9px] text-muted-foreground sm:px-5">
            <span className="inline-flex items-center gap-1.5"><CloudOff className="h-3.5 w-3.5 text-brand-700" /> Fila local para operações compatíveis</span><span>Interface conceitual · dados totalmente fictícios</span>
          </div>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-3 hidden items-center gap-3 rounded-2xl border border-border/70 bg-card/95 px-4 py-3 shadow-pop backdrop-blur-md sm:flex">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-50 text-accent-700 dark:bg-accent-950/60 dark:text-accent-300"><MapPin className="h-4 w-4" /></span>
        <span><span className="block text-xs font-extrabold text-foreground">Registro georreferenciado</span><span className="block text-[10px] text-muted-foreground">Conforme permissão e precisão do dispositivo</span></span>
      </div>
    </div>
  );
}

function CitizenRecordMockup() {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 dark:bg-brand-950/50 text-sm font-extrabold text-brand-700 dark:text-brand-300">FD</div><div><p className="text-sm font-bold text-foreground">Família demonstrativa</p><p className="text-xs text-muted-foreground">Ficha 360° · protocolo CV-000248</p></div></div>
        <span className="rounded-full bg-accent-50 dark:bg-accent-950/50 px-2.5 py-1 text-[10px] font-bold text-accent-800 dark:text-accent-300">Ativa</span>
      </div>
      <div className="mt-5 flex items-center justify-between text-[10px] font-semibold text-muted-foreground"><span>ACOMPANHAMENTO CADÚNICO</span><span>18 / 24 MESES</span></div>
      <div className="mt-2 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1" aria-label="Régua ilustrativa de 24 meses">
        {Array.from({ length: 24 }, (_, index) => <span key={index} className={'h-2.5 rounded-sm ' + (index < 18 ? 'bg-accent-500' : 'bg-amber-400')} />)}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-accent-50 dark:bg-accent-950/50 p-3"><p className="text-[10px] font-semibold text-accent-800 dark:text-accent-300">18 meses</p><p className="mt-0.5 text-xs font-bold text-accent-900 dark:text-accent-200">Revisão preventiva</p></div>
        <div className="rounded-xl bg-amber-50 p-3"><p className="text-[10px] font-semibold text-amber-800">24 meses</p><p className="mt-0.5 text-xs font-bold text-amber-900">Prazo de atenção</p></div>
      </div>
      <div className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground"><Activity className="h-4 w-4 text-brand-700" />Histórico de visitas e atualizações em uma única ficha</div>
    </div>
  );
}

function TeamGoalMockup() {
  const teams = [
    { name: 'Equipe Norte', value: '82%', width: 'w-4/5' },
    { name: 'Equipe Centro', value: '71%', width: 'w-[71%]' },
    { name: 'Equipe Rural', value: '64%', width: 'w-2/3' },
  ];
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-2"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Painel da equipe</p><p className="mt-1 text-sm font-bold text-foreground">Acompanhamento de metas</p></div><span className="rounded-xl bg-brand-50 dark:bg-brand-950/50 p-2 text-brand-700 dark:text-brand-300"><BarChart3 className="h-4 w-4" /></span></div>
      <div className="mt-5 flex items-end justify-between"><div><p className="text-3xl font-extrabold tracking-tight text-foreground">74%</p><p className="text-[10px] text-muted-foreground">Meta ilustrativa do período</p></div><span className="rounded-full border border-accent-200 bg-accent-50 dark:bg-accent-950/50 px-2.5 py-1 text-[10px] font-bold text-accent-800 dark:text-accent-300">Em acompanhamento</span></div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full w-3/4 rounded-full bg-brand-600" /></div>
      <div className="mt-4 space-y-2.5">
        {teams.map(item => <div key={item.name}><div className="mb-1 flex justify-between text-[10px]"><span className="font-medium text-foreground">{item.name}</span><span className="text-muted-foreground">{item.value}</span></div><div className="h-1.5 rounded-full bg-muted"><div className={'h-full rounded-full bg-accent-500 ' + item.width} /></div></div>)}
      </div>
      <div className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-muted/70 p-3"><BadgeCheck className="h-4 w-4 shrink-0 text-brand-700" /><p className="text-[10px] leading-4 text-muted-foreground">Indicadores gerenciais para apoiar o acompanhamento do IGD-PBF. Não substitui cálculo ou formulário oficial.</p></div>
    </div>
  );
}

function ReceptionMockup() {
  const visits = [
    { initials: 'FA', name: 'Família A', detail: 'Atualização cadastral', status: 'Concluído', active: true },
    { initials: 'FB', name: 'Família B', detail: 'Inclusão técnica', status: 'Em atendimento', active: false },
    { initials: 'FC', name: 'Família C', detail: 'Retorno agendado', status: 'Agendado', active: false },
  ];
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Rotina do CRAS</p><p className="mt-1 text-sm font-bold text-foreground">Atendimentos do dia</p></div><span className="rounded-xl bg-accent-50 dark:bg-accent-950/50 p-2 text-accent-800 dark:text-accent-300"><Workflow className="h-4 w-4" /></span></div>
      <div className="mt-4 space-y-2">
        {visits.map(item => <div key={item.name} className="flex items-center gap-3 rounded-xl border border-border p-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 dark:bg-brand-950/50 text-[10px] font-bold text-brand-700 dark:text-brand-300">{item.initials}</span><div className="min-w-0 flex-1"><p className="text-xs font-bold text-foreground">{item.name}</p><p className="truncate text-[10px] text-muted-foreground">{item.detail}</p></div><span className={'shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ' + (item.active ? 'bg-accent-50 text-accent-800 dark:bg-accent-950/60 dark:text-accent-300' : 'bg-muted text-muted-foreground')}>{item.status}</span></div>)}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-brand-50 dark:bg-brand-950/50 p-3"><Download className="h-4 w-4 text-brand-700 dark:text-brand-300" /><p className="mt-2 text-[10px] font-bold text-brand-900 dark:text-brand-100">Comprovantes em PDF</p></div><div className="rounded-xl bg-accent-50 dark:bg-accent-950/50 p-3"><FileArchive className="h-4 w-4 text-accent-800 dark:text-accent-300" /><p className="mt-2 text-[10px] font-bold text-accent-900 dark:text-accent-200">Backup municipal ZIP</p></div></div>
    </div>
  );
}

export function LandingPage({ connectedDestination }: { connectedDestination?: string | undefined }) {
  const [porte, setPorte] = useState('pequeno-i');
  const [familias, setFamilias] = useState(1800);
  const totalFamilias = Number.isFinite(familias) ? Math.max(0, familias) : 0;
  const acompanhamentoMensal = Math.ceil(totalFamilias / 18);

  return (
    <div id="inicio" className="relative min-h-dvh overflow-hidden bg-background text-foreground">
      <div className="pointer-events-none absolute -left-40 top-40 -z-0 h-[440px] w-[440px] rounded-full bg-brand-500/10 blur-[110px]" />
      <div className="pointer-events-none absolute -right-40 top-[760px] -z-0 h-[420px] w-[420px] rounded-full bg-accent-500/10 blur-[110px]" />
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <BrandMark />
          <nav className="hidden items-center gap-6 xl:flex" aria-label="Navegação principal">
            {navigation.map(item => <a key={item.href} href={item.href} className="group relative py-2 text-[11px] font-bold text-muted-foreground transition-colors hover:text-brand-700 dark:hover:text-brand-300">{item.label}<span className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 rounded-full bg-brand-600 transition-transform duration-300 group-hover:scale-x-100" /></a>)}
          </nav>
          <div className="hidden items-center gap-3 sm:flex">
            <WhatsAppLink className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-muted">Falar com consultor <ArrowUpRight className="h-3.5 w-3.5" /></WhatsAppLink>
            <a href="/login" className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-bold text-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-pop">Acessar Sistema <ArrowRight className="h-3.5 w-3.5" /></a>
          </div>
          <details className="relative sm:hidden">
            <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl border border-border bg-card text-foreground" aria-label="Abrir menu"><span className="text-lg leading-none">☰</span></summary>
            <nav className="absolute right-0 top-12 flex w-64 flex-col gap-1 rounded-2xl border border-border bg-card p-3 shadow-pop" aria-label="Menu móvel">
              {navigation.map(item => <a key={item.href} href={item.href} className="rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">{item.label}</a>)}
              <a href="/login" className="mt-1 rounded-lg bg-brand-700 px-3 py-2.5 text-center text-sm font-bold text-white">Acessar Sistema</a>
              <WhatsAppLink className="rounded-lg border border-border px-3 py-2.5 text-center text-sm font-semibold">Falar com consultor</WhatsAppLink>
            </nav>
          </details>
        </div>
      </header>

      {connectedDestination ? (
        <div className="relative z-10 border-b border-accent-200/70 bg-accent-50/80 dark:bg-accent-950/50 px-4 py-3 backdrop-blur sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <p className="flex items-center gap-2 text-xs font-semibold text-accent-900 dark:text-accent-100"><CheckCircle2 className="h-4 w-4" />Você já está conectado ao CADvisita.app.</p>
            <a href={connectedDestination} className="inline-flex items-center gap-1.5 text-xs font-extrabold text-accent-900 underline decoration-accent-400 underline-offset-4 transition hover:text-accent-700 dark:text-accent-100">Ir para o painel <ArrowRight className="h-3.5 w-3.5" /></a>
          </div>
        </div>
      ) : null}

      <main>
        <section className="relative isolate px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pb-28 lg:pt-24">
          <div className="absolute inset-x-0 top-0 -z-10 h-[620px] bg-gradient-to-b from-brand-50/90 via-background to-background dark:from-brand-950/50 dark:via-background dark:to-background" />
          <div className="mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[.92fr_1.08fr] lg:gap-10">
            <div className="max-w-2xl">
              <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-brand-200 bg-brand-50/95 px-3.5 py-2 text-[11px] font-semibold leading-4 text-brand-700 shadow-card backdrop-blur sm:text-xs dark:border-brand-500/30 dark:bg-brand-950/80 dark:text-brand-200"><ShieldCheck className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-400" /><span>Plataforma GovTech para gestores do CadÚnico e CRAS</span></div>
              <h1 className="mt-7 text-[2.55rem] font-extrabold leading-[1.06] tracking-[-0.045em] text-foreground sm:text-5xl lg:text-[3.65rem]">Modernize as visitas domiciliares do seu município com <span className="bg-gradient-to-r from-brand-700 to-accent-700 bg-clip-text text-transparent dark:from-brand-400 dark:to-accent-300">gestão e rastreabilidade.</span></h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">Uma plataforma para CRAS e equipes do Cadastro Único organizarem famílias, visitas, registros de campo, acompanhamento cadastral, metas e relatórios em um só lugar.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <WhatsAppLink className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-pop">Agendar demonstração gratuita <ExternalLink className="h-4 w-4" /></WhatsAppLink>
                <a href="/login" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card px-5 py-3 text-sm font-bold text-foreground transition hover:border-brand-300 hover:bg-brand-50 dark:hover:border-brand-700 dark:hover:bg-brand-950/40"><LogIn className="h-4 w-4 text-brand-700" />Já sou município conveniado</a>
              </div>
              <div className="mt-8 grid gap-3 text-xs text-muted-foreground sm:grid-cols-2">
                {['Controles de acesso e apoio à LGPD','Fila offline para operações compatíveis','Histórico e auditoria de operações cobertas','Mockups ilustrativos com dados fictícios'].map(item => <span key={item} className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-700" />{item}</span>)}
              </div>
              <p className="mt-6 text-[10px] leading-5 text-muted-foreground">Recursos disponíveis conforme configuração, permissões, conexão e compatibilidade do dispositivo. A plataforma não substitui sistemas oficiais nem constitui certificação de conformidade legal.</p>
            </div>
            <FieldTabletMockup />
          </div>
        </section>

        <section className="border-y border-border bg-card">
          <div className="mx-auto grid max-w-7xl gap-0 px-4 py-6 sm:grid-cols-3 sm:px-6 lg:px-8">
            {[
              { icon: CloudOff, title: 'Continuidade em campo', desc: 'Fila local para operações compatíveis e sincronização ao reconectar.' },
              { icon: FileCheck2, title: 'Histórico organizado', desc: 'Registros de cidadãos, atendimentos e visitas em um só ambiente.' },
              { icon: LockKeyhole, title: 'Acesso por organização', desc: 'Perfis, permissões e políticas de isolamento no banco de dados.' },
            ].map((item, index) => <div key={item.title} className={'flex items-start gap-3 py-4 sm:px-5 ' + (index > 0 ? 'border-t border-border sm:border-l sm:border-t-0' : '')}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300"><item.icon className="h-5 w-5" /></span><div><p className="text-sm font-bold text-foreground">{item.title}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{item.desc}</p></div></div>)}
          </div>
        </section>

        <section id="recursos" className="scroll-mt-24 px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="mx-auto max-w-7xl">
            <SectionHeading eyebrow="Plataforma integrada" title="Da visita domiciliar à gestão municipal, sem perder o contexto." description="Quatro frentes conectadas para reduzir retrabalho, dar visibilidade à operação e apoiar decisões com informações organizadas." centered />
            <div className="mt-12 grid gap-5 lg:grid-cols-2">
              <article id="campo" className="scroll-mt-24 overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-8">
                <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">01 · Campo</span>
                <h3 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">Operação de campo organizada</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Registre visitas com localização quando disponível, assinatura opcional e roteiros que abrem no Google Maps.</p>
                <ul className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{['Coleta de localização por GPS, sujeita à permissão do aparelho','Assinatura manuscrita opcional em tela','Roteiros de visitas com abertura no Google Maps','Fila offline para operações suportadas'].map(item => <li key={item} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-accent-700" />{item}</li>)}</ul>
                <div className="mt-7"><FieldTabletMockup /></div>
              </article>

              <article id="cadunico" className="scroll-mt-24 overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-8">
                <span className="inline-flex rounded-full bg-accent-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-accent-800 dark:bg-accent-950/60 dark:text-accent-300">02 · Cadastro</span>
                <h3 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">Ficha 360° e acompanhamento CadÚnico</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Consulte histórico da família e acompanhe prazos de atualização com alertas preventivos na rotina da equipe.</p>
                <ul className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{['Linha do tempo de visitas e atendimentos','Sinalização de revisão a partir de 18 meses','Atenção ao marco de 24 meses','Cadastro de dependentes e benefícios informados'].map(item => <li key={item} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-accent-700" />{item}</li>)}</ul>
                <div className="mt-7"><CitizenRecordMockup /></div>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">Os marcadores de 18 e 24 meses são recursos de acompanhamento do sistema e devem ser utilizados conforme as normas e orientações oficiais vigentes.</p>
              </article>

              <article id="gestao" className="scroll-mt-24 overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-8">
                <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">03 · Gestão</span>
                <h3 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">Metas, produtividade e indicadores</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Acompanhe a produção por entrevistador e equipe e prepare relatórios gerenciais para apoiar a prestação de contas.</p>
                <ul className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{['Produtividade por profissional e equipe','Metas e resultados por período','Exportação de relatórios em PDF e planilha','Informações de apoio ao acompanhamento do IGD-PBF'].map(item => <li key={item} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-accent-700" />{item}</li>)}</ul>
                <div className="mt-7"><TeamGoalMockup /></div>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">Os relatórios do CADvisita são gerenciais e baseados nos dados cadastrados. Não são formulário oficial do MDS nem calculam oficialmente o IGD-M ou valores de repasse.</p>
              </article>

              <article className="overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-8">
                <span className="inline-flex rounded-full bg-accent-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-accent-800 dark:bg-accent-950/60 dark:text-accent-300">04 · Recepção</span>
                <h3 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">Rotina do CRAS mais fluida</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Organize agendamentos, acompanhe pendências e gere comprovantes e cópias estruturadas dos dados operacionais.</p>
                <ul className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{['Agenda e histórico por família','Comprovantes de visita em PDF','Busca e acompanhamento de pendências','Backup municipal ZIP dos conjuntos previstos'].map(item => <li key={item} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-accent-700" />{item}</li>)}</ul>
                <div className="mt-7"><ReceptionMockup /></div>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">O arquivo ZIP contempla os conjuntos operacionais previstos no exportador; não equivale a um dump integral do banco de dados ou das credenciais.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="border-y border-border bg-muted/55 px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <SectionHeading eyebrow="Evolução da rotina" title="Menos papel solto. Mais informação acessível à equipe." description="Uma comparação prática entre controles dispersos e uma operação registrada em um ambiente digital compartilhado." />
            <div className="mt-10 overflow-hidden rounded-3xl border border-border bg-card shadow-card">
              <div className="grid md:grid-cols-2"><div className="border-b border-border bg-muted/70 p-5 md:border-b-0 md:border-r sm:p-7"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Gestão tradicional em papel</p><h3 className="mt-2 text-xl font-bold text-foreground">Informação fragmentada</h3></div><div className="bg-brand-50/70 p-5 sm:p-7 dark:bg-brand-950/40"><p className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">Com CADvisita.app</p><h3 className="mt-2 text-xl font-bold text-brand-900 dark:text-brand-100">Registros centralizados</h3></div></div>
              {[
                ['Fichas físicas podem se perder ou ficar desatualizadas','Consulta digital de cidadãos e histórico de atendimentos'],
                ['Dificuldade para comprovar detalhes de uma visita','Registro de localização e assinatura opcional, quando coletados'],
                ['Prazos de atualização exigem conferência manual','Sinalização preventiva configurada para 18 e 24 meses'],
                ['Consolidação de números exige reunir várias planilhas','Indicadores e exportações a partir dos registros do sistema'],
              ].map(item => <div key={item[0]} className="grid border-t border-border md:grid-cols-2"><div className="flex items-start gap-3 p-5 md:border-r md:border-border sm:px-7"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">—</span><p className="text-sm leading-6 text-muted-foreground">{item[0]}</p></div><div className="flex items-start gap-3 bg-brand-50/35 p-5 sm:px-7 dark:bg-brand-950/20"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-100 text-accent-800 dark:bg-accent-950/60 dark:text-accent-300"><Check className="h-3.5 w-3.5" /></span><p className="text-sm font-medium leading-6 text-foreground">{item[1]}</p></div></div>)}
            </div>
            <p className="mt-3 text-[10px] leading-5 text-muted-foreground">A plataforma melhora a organização dos registros, mas não garante por si só a comprovação de todos os fatos nem substitui conferência, validação ou responsabilidade administrativa.</p>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[.9fr_1.1fr] lg:items-center">
            <div>
              <SectionHeading eyebrow="Planejamento de equipe" title="Transforme o volume de famílias em uma rotina de acompanhamento." description="Faça uma estimativa simples de distribuição mensal para planejar a capacidade da equipe e antecipar períodos de maior demanda." />
              <div className="mt-6 flex items-start gap-3 rounded-2xl border border-border bg-muted/60 p-4"><Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" /><p className="text-xs leading-5 text-muted-foreground">O cenário usa uma divisão linear de 18 meses como referência operacional. Não representa fórmula oficial do IGD-M, não estima repasses federais e não garante pontuação ou desbloqueio de cadastros.</p></div>
            </div>
            <div className="rounded-3xl border border-border bg-card p-6 shadow-card sm:p-8">
              <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">Simulador de capacidade</p><h3 className="mt-2 text-xl font-bold text-foreground">Acompanhamento preventivo</h3></div><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300"><Activity className="h-6 w-6" /></span></div>
              <label htmlFor="porte-municipio" className="mt-7 block text-sm font-semibold text-foreground">Porte populacional</label>
              <select id="porte-municipio" value={porte} onChange={event => setPorte(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-input bg-background px-3 text-sm font-semibold text-foreground shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25">
                <option value="pequeno-i">Pequeno I · até 20.000 habitantes</option>
                <option value="pequeno-ii">Pequeno II · 20.000 a 50.000 habitantes</option>
                <option value="medio">Médio porte · 50.000 a 100.000 habitantes</option>
              </select>
              <p className="mt-2 text-xs text-muted-foreground">{porte === 'pequeno-i' ? 'Pequeno I · até 20 mil habitantes' : porte === 'pequeno-ii' ? 'Pequeno II · 20 a 50 mil habitantes' : 'Médio porte · 50 a 100 mil habitantes'}</p>
              <label htmlFor="familias-simulador" className="mt-5 block text-sm font-semibold text-foreground">Famílias estimadas para acompanhamento</label>
              <div className="mt-2 flex items-center gap-3 rounded-xl border border-input bg-background px-4 py-3 focus-within:ring-2 focus-within:ring-brand-500"><Users className="h-5 w-5 text-muted-foreground" /><input id="familias-simulador" type="number" min="0" max="200000" step="100" value={familias} onChange={event => setFamilias(event.target.value === '' ? 0 : Math.min(200000, Math.max(0, Number(event.target.value))))} className="w-full bg-transparent text-lg font-bold tabular-nums text-foreground outline-none" aria-describedby="familias-ajuda" /><span className="text-xs font-medium text-muted-foreground">famílias</span></div>
              <p id="familias-ajuda" className="mt-2 text-xs text-muted-foreground">Informe a quantidade aproximada atendida pelo município.</p>
              <div className="mt-6 rounded-2xl bg-brand-900 p-5 text-white"><p className="text-xs font-semibold text-white/70">Ritmo mensal estimado em um ciclo de 18 meses</p><div className="mt-2 flex items-end gap-2"><span className="text-4xl font-extrabold tracking-tight tabular-nums">{acompanhamentoMensal.toLocaleString('pt-BR')}</span><span className="pb-1 text-sm text-white/75">famílias / mês</span></div><p className="mt-3 text-xs leading-5 text-white/75">Estimativa matemática de distribuição do volume informado, não uma meta normativa ou garantia de resultado.</p></div>
              <p className="mt-4 text-[10px] leading-5 text-muted-foreground">O desempenho do IGD-PBF/IGD-M depende de indicadores, critérios e regras oficiais vigentes. Consulte as orientações do MDS e os canais oficiais antes de tomar decisões de gestão.</p>
            </div>
          </div>
        </section>

        <section id="seguranca" className="scroll-mt-24 border-y border-border bg-muted/55 px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="mx-auto max-w-7xl">
            <SectionHeading eyebrow="Segurança e governança" title="Dados sociais exigem controle, rastreabilidade e responsabilidade." description="O CADvisita.app reúne mecanismos técnicos para apoiar a gestão responsável dos dados municipais. A configuração e a operação continuam essenciais." centered />
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {[
                { icon: LockKeyhole, title: 'Isolamento por organização', text: 'Políticas RLS e validações de vínculo organizacional são usadas para separar o acesso aos dados entre municípios.' },
                { icon: Database, title: 'Exportação de dados', text: 'Backup ZIP com conjuntos operacionais previstos e arquivos JSON estruturados para facilitar a guarda municipal.' },
                { icon: Fingerprint, title: 'Trilha de auditoria', text: 'Registros de auditoria das operações cobertas pelo sistema ajudam a consultar alterações e atividades registradas.' },
              ].map(item => <article key={item.title} className="rounded-2xl border border-border bg-card p-6 shadow-card"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300"><item.icon className="h-6 w-6" /></span><h3 className="mt-5 text-lg font-bold text-foreground">{item.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p></article>)}
            </div>
            <div className="mt-7 rounded-2xl border border-brand-200 bg-brand-50/80 p-5 dark:border-brand-800 dark:bg-brand-950/40 sm:flex sm:items-start sm:gap-4"><ShieldCheck className="h-6 w-6 shrink-0 text-brand-700 dark:text-brand-400" /><div><p className="font-bold text-brand-900 dark:text-brand-100">A LGPD depende também da gestão do município.</p><p className="mt-1 text-sm leading-6 text-brand-900/80 dark:text-brand-200/80">O sistema oferece recursos de controle e organização, mas não certifica automaticamente a conformidade legal. A prefeitura deve definir bases legais, perfis, retenção, transparência, contratos e procedimentos de atendimento aos titulares.</p></div></div>
          </div>
        </section>

        <section id="solicitar-demonstracao" className="scroll-mt-24 px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-6 py-12 text-white shadow-pop sm:px-10 sm:py-16 lg:px-16">
            <div className="absolute -right-20 -top-24 h-80 w-80 rounded-full border border-white/10" /><div className="absolute -right-8 -top-12 h-56 w-56 rounded-full border border-white/10" />
            <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
              <div className="max-w-3xl"><span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/85 backdrop-blur"><BadgeCheck className="h-3.5 w-3.5" />Apresentação para gestores municipais</span><h2 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">Leve a gestão social do seu município para a era digital.</h2><p className="mt-4 max-w-2xl text-sm leading-7 text-white/75 sm:text-base">Solicite uma demonstração de aproximadamente 20 minutos e conheça os fluxos de campo, cadastro, relatórios e administração da plataforma.</p></div>
              <div className="flex flex-col gap-3 sm:min-w-64"><WhatsAppLink className="inline-flex min-h-13 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-extrabold text-brand-900 shadow-card transition duration-200 hover:-translate-y-0.5 hover:bg-brand-50 dark:hover:bg-brand-900 dark:hover:text-brand-100">Solicitar apresentação e valores <ArrowUpRight className="h-4 w-4" /></WhatsAppLink><a href="/login" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/15">Acesso de município conveniado <ArrowRight className="h-4 w-4" /></a></div>
            </div>
            <p className="relative mt-7 text-[10px] leading-5 text-white/60">Ao continuar, você será direcionado diretamente ao WhatsApp comercial do CADvisita.app: +55 (93) 98423-8790.</p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[1.3fr_.7fr_1fr]">
          <div><BrandMark /><p className="mt-4 max-w-sm text-xs leading-6 text-muted-foreground">Plataforma de apoio à organização de visitas domiciliares, atendimentos e gestão municipal do Cadastro Único.</p><span className="mt-4 inline-flex items-center gap-2 rounded-full border border-accent-200 bg-accent-50 dark:bg-accent-950/50 px-3 py-1.5 text-[10px] font-bold text-accent-800 dark:text-accent-300"><ShieldCheck className="h-3.5 w-3.5" />GovTech · Brasil</span></div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-foreground">Acesso</p><div className="mt-4 flex flex-col gap-3 text-xs text-muted-foreground"><a href="/login" className="transition hover:text-brand-700">Acesso restrito do município</a><a href="/login" className="transition hover:text-brand-700">Painel Global Master</a><a href="#solicitar-demonstracao" className="transition hover:text-brand-700">Solicitar Termos de Uso</a></div></div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-foreground">Informações institucionais</p><div className="mt-4 flex flex-col gap-3 text-xs text-muted-foreground"><a href="#seguranca" className="transition hover:text-brand-700">Privacidade e LGPD</a><a href="#recursos" className="transition hover:text-brand-700">Recursos da plataforma</a><WhatsAppLink className="inline-flex items-center gap-1.5 text-left transition hover:text-brand-700">Contato comercial <ArrowUpRight className="h-3 w-3" /></WhatsAppLink></div></div>
        </div>
        <div className="mx-auto mt-9 max-w-7xl border-t border-border pt-5"><p className="text-[10px] leading-5 text-muted-foreground">© {new Date().getFullYear()} CADvisita.app. Ferramenta de apoio à gestão municipal. Não representa, não substitui e não possui homologação declarada pelos sistemas oficiais do Governo Federal, MDS ou Cadastro Único. A adoção deve observar as normas vigentes, os instrumentos contratuais e as responsabilidades do município.</p></div>
      </footer>
    </div>
  );
}
