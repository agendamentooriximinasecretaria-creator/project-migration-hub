import { useState, type ReactNode } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, BadgeCheck, BarChart3, Check, CheckCircle2,
  Clock3, CloudOff, Database, Download, FileArchive, FileCheck2, Fingerprint,
  LockKeyhole, MapPin, Navigation, ShieldCheck, Users, Wifi, Workflow,
} from 'lucide-react';

const WHATSAPP_MESSAGE = 'Olá! Gostaria de conhecer o CADvisita.app e receber uma apresentação para o meu município.';
const WHATSAPP_URL = 'https://wa.me/?text=' + encodeURIComponent(WHATSAPP_MESSAGE);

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
      aria-label="Abrir WhatsApp com mensagem para solicitar contato comercial">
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
    <div className="relative mx-auto w-full max-w-[690px]">
      <div className="absolute -left-8 top-16 h-32 w-32 rounded-full bg-accent-300/30 blur-3xl" />
      <div className="absolute -right-8 bottom-8 h-40 w-40 rounded-full bg-brand-300/35 blur-3xl" />
      <div className="relative rounded-[2rem] border border-white/70 bg-card p-2 shadow-pop sm:p-3">
        <div className="overflow-hidden rounded-[1.45rem] border border-border bg-background">
          <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-700 text-white"><ShieldCheck className="h-4 w-4" /></span>
              <div><p className="text-xs font-bold text-foreground">CADvisita.app</p><p className="text-[10px] text-muted-foreground">Aplicativo de campo</p></div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-200 bg-accent-50 px-2.5 py-1 text-[10px] font-bold text-accent-800">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-500" />Modo de demonstração
            </span>
          </div>
          <div className="grid gap-3 p-3 sm:grid-cols-[1.06fr_.94fr] sm:gap-4 sm:p-5">
            <div className="space-y-3">
              <div className="rounded-2xl border border-border bg-card p-3.5 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Visita domiciliar</p><p className="mt-1 text-sm font-bold text-foreground">Família demonstrativa</p><p className="mt-0.5 text-xs text-muted-foreground">Protocolo CV-000248 · Bairro Centro</p></div>
                  <span className="rounded-xl bg-brand-50 p-2 text-brand-700"><Users className="h-4 w-4" /></span>
                </div>
                <div className="mt-4 overflow-hidden rounded-xl border border-border bg-muted p-3">
                  <div className="relative h-36 overflow-hidden rounded-lg bg-card">
                    <div className="absolute inset-x-0 top-1/3 border-t border-dashed border-border" />
                    <div className="absolute inset-x-0 top-2/3 border-t border-dashed border-border" />
                    <div className="absolute inset-y-0 left-1/3 border-l border-dashed border-border" />
                    <div className="absolute inset-y-0 left-2/3 border-l border-dashed border-border" />
                    <div className="absolute left-[12%] top-[18%] h-14 w-24 rotate-12 rounded-lg border border-brand-100 bg-brand-50/80" />
                    <div className="absolute bottom-[13%] right-[11%] h-12 w-28 -rotate-6 rounded-lg border border-accent-100 bg-accent-50/80" />
                    <div className="absolute left-[49%] top-[28%] flex -translate-x-1/2 items-center justify-center"><span className="absolute h-12 w-12 rounded-full bg-brand-300/40" /><span className="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-brand-700 text-white shadow-pop"><MapPin className="h-4 w-4" /></span></div>
                    <div className="absolute bottom-2 left-2 rounded-lg border border-border bg-card/95 px-2 py-1 text-[9px] font-semibold text-foreground shadow-card">Área de atendimento</div>
                    <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-accent-50 px-2 py-1 text-[9px] font-bold text-accent-800"><Navigation className="h-3 w-3" />GPS</div>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-accent-200 bg-accent-50 px-3 py-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-700" />
                  <div><p className="text-[11px] font-bold text-accent-900">Localização coletada</p><p className="text-[10px] text-accent-800">Quando autorizada e disponível no dispositivo</p></div>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <div className="rounded-2xl border border-border bg-card p-3.5 shadow-card">
                <div className="flex items-center justify-between"><p className="text-xs font-bold text-foreground">Registro da visita</p><span className="rounded-full bg-brand-50 px-2 py-1 text-[9px] font-bold text-brand-700">Exemplo</span></div>
                <div className="mt-3 space-y-2"><div className="h-2 w-4/5 rounded-full bg-muted" /><div className="h-2 w-3/5 rounded-full bg-muted" /><div className="h-2 w-2/3 rounded-full bg-muted" /></div>
                <div className="mt-4 rounded-xl border border-dashed border-brand-200 bg-brand-50/60 p-3">
                  <div className="flex items-center gap-2 text-brand-800"><FileCheck2 className="h-4 w-4" /><span className="text-[10px] font-bold">Assinatura do responsável</span></div>
                  <div className="mt-4 flex h-16 items-center justify-center border-b border-brand-300"><span className="font-serif text-xl italic tracking-wide text-brand-800">Assinatura demonstrativa</span></div>
                  <p className="mt-2 text-[9px] text-muted-foreground">Coleta opcional em tela sensível ao toque</p>
                </div>
              </div>
              <div className="rounded-2xl border border-accent-200 bg-accent-50 p-3.5">
                <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-accent-700" /><p className="text-xs font-bold text-accent-900">Registro pronto para sincronização</p></div>
                <p className="mt-1 text-[10px] leading-4 text-accent-800">Operações compatíveis podem entrar na fila local quando a conexão estiver indisponível.</p>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border bg-card px-4 py-2.5 text-[10px] text-muted-foreground sm:px-5">
            <span className="inline-flex items-center gap-1.5"><Wifi className="h-3.5 w-3.5" />Sincronização ao reconectar</span><span>Interface ilustrativa · dados fictícios</span>
          </div>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-2 hidden items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-pop sm:flex">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-50 text-accent-700"><MapPin className="h-4 w-4" /></span>
        <span><span className="block text-xs font-bold text-foreground">Registro georreferenciado</span><span className="block text-[10px] text-muted-foreground">Localização sujeita à permissão do aparelho</span></span>
      </div>
    </div>
  );
}

function CitizenRecordMockup() {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-sm font-extrabold text-brand-700">FD</div><div><p className="text-sm font-bold text-foreground">Família demonstrativa</p><p className="text-xs text-muted-foreground">Ficha 360° · protocolo CV-000248</p></div></div>
        <span className="rounded-full bg-accent-50 px-2.5 py-1 text-[10px] font-bold text-accent-800">Ativa</span>
      </div>
      <div className="mt-5 flex items-center justify-between text-[10px] font-semibold text-muted-foreground"><span>ACOMPANHAMENTO CADÚNICO</span><span>18 / 24 MESES</span></div>
      <div className="mt-2 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1" aria-label="Régua ilustrativa de 24 meses">
        {Array.from({ length: 24 }, (_, index) => <span key={index} className={'h-2.5 rounded-sm ' + (index < 18 ? 'bg-accent-500' : 'bg-amber-400')} />)}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-accent-50 p-3"><p className="text-[10px] font-semibold text-accent-800">18 meses</p><p className="mt-0.5 text-xs font-bold text-accent-900">Revisão preventiva</p></div>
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
      <div className="flex items-center justify-between gap-2"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Painel da equipe</p><p className="mt-1 text-sm font-bold text-foreground">Acompanhamento de metas</p></div><span className="rounded-xl bg-brand-50 p-2 text-brand-700"><BarChart3 className="h-4 w-4" /></span></div>
      <div className="mt-5 flex items-end justify-between"><div><p className="text-3xl font-extrabold tracking-tight text-foreground">74%</p><p className="text-[10px] text-muted-foreground">Meta ilustrativa do período</p></div><span className="rounded-full border border-accent-200 bg-accent-50 px-2.5 py-1 text-[10px] font-bold text-accent-800">Em acompanhamento</span></div>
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
      <div className="flex items-center justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Rotina do CRAS</p><p className="mt-1 text-sm font-bold text-foreground">Atendimentos do dia</p></div><span className="rounded-xl bg-accent-50 p-2 text-accent-800"><Workflow className="h-4 w-4" /></span></div>
      <div className="mt-4 space-y-2">
        {visits.map(item => <div key={item.name} className="flex items-center gap-3 rounded-xl border border-border p-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-[10px] font-bold text-brand-700">{item.initials}</span><div className="min-w-0 flex-1"><p className="text-xs font-bold text-foreground">{item.name}</p><p className="truncate text-[10px] text-muted-foreground">{item.detail}</p></div><span className={'shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ' + (item.active ? 'bg-accent-50 text-accent-800' : 'bg-muted text-muted-foreground')}>{item.status}</span></div>)}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-brand-50 p-3"><Download className="h-4 w-4 text-brand-700" /><p className="mt-2 text-[10px] font-bold text-brand-900">Comprovantes em PDF</p></div><div className="rounded-xl bg-accent-50 p-3"><FileArchive className="h-4 w-4 text-accent-800" /><p className="mt-2 text-[10px] font-bold text-accent-900">Backup municipal ZIP</p></div></div>
    </div>
  );
}

export function LandingPage() {
  const [familias, setFamilias] = useState(1800);
  const totalFamilias = Number.isFinite(familias) ? Math.max(0, familias) : 0;
  const acompanhamentoMensal = Math.ceil(totalFamilias / 18);

  return (
    <div id="inicio" className="min-h-dvh overflow-hidden bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <BrandMark />
          <nav className="hidden items-center gap-6 xl:flex" aria-label="Navegação principal">
            {navigation.map(item => <a key={item.href} href={item.href} className="text-xs font-semibold text-muted-foreground transition-colors hover:text-brand-700">{item.label}</a>)}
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

      <main>
        <section className="relative isolate px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pb-28 lg:pt-24">
          <div className="absolute inset-x-0 top-0 -z-10 h-[620px] bg-gradient-to-b from-brand-50/90 via-background to-background" />
          <div className="mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[.92fr_1.08fr] lg:gap-10">
            <div className="max-w-2xl">
              <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-brand-200 bg-card/75 px-3.5 py-2 text-[11px] font-semibold leading-4 text-brand-800 shadow-card backdrop-blur sm:text-xs"><ShieldCheck className="h-4 w-4 shrink-0" />Desenvolvido para gestores da Assistência Social e equipes do CadÚnico</div>
              <h1 className="mt-7 text-[2.55rem] font-extrabold leading-[1.06] tracking-[-0.045em] text-foreground sm:text-5xl lg:text-[3.65rem]">Modernize as visitas domiciliares do seu município com <span className="text-brand-700">gestão e rastreabilidade.</span></h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">Uma plataforma para CRAS e equipes do Cadastro Único organizarem famílias, visitas, registros de campo, metas e relatórios em um só lugar.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <WhatsAppLink className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-pop">Agendar demonstração gratuita <ArrowUpRight className="h-4 w-4" /></WhatsAppLink>
                <a href="/login" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card px-5 py-3 text-sm font-bold text-foreground transition hover:border-brand-300 hover:bg-brand-50">Já sou município conveniado <ArrowRight className="h-4 w-4" /></a>
              </div>
              <div className="mt-8 grid gap-3 text-xs text-muted-foreground sm:grid-cols-2">
                {['Controles de acesso e recursos de apoio à LGPD','Fila offline para operações compatíveis','Histórico de ações e registros por organização','Dados demonstrativos separados dos dados reais'].map(item => <span key={item} className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-700" />{item}</span>)}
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
            ].map((item, index) => <div key={item.title} className={'flex items-start gap-3 py-4 sm:px-5 ' + (index > 0 ? 'border-t border-border sm:border-l sm:border-t-0' : '')}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><item.icon className="h-5 w-5" /></span><div><p className="text-sm font-bold text-foreground">{item.title}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{item.desc}</p></div></div>)}
          </div>
        </section>

        <section id="recursos" className="scroll-mt-24 px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="mx-auto max-w-7xl">
            <SectionHeading eyebrow="Plataforma integrada" title="Da visita domiciliar à gestão municipal, sem perder o contexto." description="Quatro frentes conectadas para reduzir retrabalho, dar visibilidade à operação e apoiar decisões com informações organizadas." centered />
            <div className="mt-12 grid gap-5 lg:grid-cols-2">
              <article id="campo" className="scroll-mt-24 overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-8">
                <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-700">01 · Campo</span>
                <h3 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">Operação de campo organizada</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Registre visitas com localização quando disponível, assinatura opcional e roteiros que abrem no Google Maps.</p>
                <ul className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{['Coleta de localização por GPS, sujeita à permissão do aparelho','Assinatura manuscrita opcional em tela','Roteiros de visitas com abertura no Google Maps','Fila offline para operações suportadas'].map(item => <li key={item} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-accent-700" />{item}</li>)}</ul>
                <div className="mt-7"><FieldTabletMockup /></div>
              </article>

              <article id="cadunico" className="scroll-mt-24 overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-8">
                <span className="inline-flex rounded-full bg-accent-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-accent-800">02 · Cadastro</span>
                <h3 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">Ficha 360° e acompanhamento CadÚnico</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Consulte histórico da família e acompanhe prazos de atualização com alertas preventivos na rotina da equipe.</p>
                <ul className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{['Linha do tempo de visitas e atendimentos','Sinalização de revisão a partir de 18 meses','Atenção ao marco de 24 meses','Cadastro de dependentes e benefícios informados'].map(item => <li key={item} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-accent-700" />{item}</li>)}</ul>
                <div className="mt-7"><CitizenRecordMockup /></div>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">Os marcadores de 18 e 24 meses são recursos de acompanhamento do sistema e devem ser utilizados conforme as normas e orientações oficiais vigentes.</p>
              </article>

              <article id="gestao" className="scroll-mt-24 overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-8">
                <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-700">03 · Gestão</span>
                <h3 className="mt-4 text-xl font-bold text-foreground sm:text-2xl">Metas, produtividade e indicadores</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Acompanhe a produção por entrevistador e equipe e prepare relatórios gerenciais para apoiar a prestação de contas.</p>
                <ul className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{['Produtividade por profissional e equipe','Metas e resultados por período','Exportação de relatórios em PDF e planilha','Informações de apoio ao acompanhamento do IGD-PBF'].map(item => <li key={item} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-accent-700" />{item}</li>)}</ul>
                <div className="mt-7"><TeamGoalMockup /></div>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">Os relatórios do CADvisita são gerenciais e baseados nos dados cadastrados. Não são formulário oficial do MDS nem calculam oficialmente o IGD-M ou valores de repasse.</p>
              </article>

              <article className="overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-8">
                <span className="inline-flex rounded-full bg-accent-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-accent-800">04 · Recepção</span>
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
              <div className="grid md:grid-cols-2"><div className="border-b border-border bg-muted/70 p-5 md:border-b-0 md:border-r sm:p-7"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Gestão tradicional em papel</p><h3 className="mt-2 text-xl font-bold text-foreground">Informação fragmentada</h3></div><div className="bg-brand-50/70 p-5 sm:p-7"><p className="text-xs font-bold uppercase tracking-wider text-brand-700">Com CADvisita.app</p><h3 className="mt-2 text-xl font-bold text-brand-900">Registros centralizados</h3></div></div>
              {[
                ['Fichas físicas podem se perder ou ficar desatualizadas','Consulta digital de cidadãos e histórico de atendimentos'],
                ['Dificuldade para comprovar detalhes de uma visita','Registro de localização e assinatura opcional, quando coletados'],
                ['Prazos de atualização exigem conferência manual','Sinalização preventiva configurada para 18 e 24 meses'],
                ['Consolidação de números exige reunir várias planilhas','Indicadores e exportações a partir dos registros do sistema'],
              ].map(item => <div key={item[0]} className="grid border-t border-border md:grid-cols-2"><div className="flex items-start gap-3 p-5 md:border-r md:border-border sm:px-7"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">—</span><p className="text-sm leading-6 text-muted-foreground">{item[0]}</p></div><div className="flex items-start gap-3 bg-brand-50/35 p-5 sm:px-7"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-100 text-accent-800"><Check className="h-3.5 w-3.5" /></span><p className="text-sm font-medium leading-6 text-foreground">{item[1]}</p></div></div>)}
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
              <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-brand-700">Simulador de capacidade</p><h3 className="mt-2 text-xl font-bold text-foreground">Acompanhamento preventivo</h3></div><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Activity className="h-6 w-6" /></span></div>
              <label htmlFor="familias-simulador" className="mt-7 block text-sm font-semibold text-foreground">Quantidade estimada de famílias</label>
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
              ].map(item => <article key={item.title} className="rounded-2xl border border-border bg-card p-6 shadow-card"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><item.icon className="h-6 w-6" /></span><h3 className="mt-5 text-lg font-bold text-foreground">{item.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p></article>)}
            </div>
            <div className="mt-7 rounded-2xl border border-brand-200 bg-brand-50/80 p-5 sm:flex sm:items-start sm:gap-4"><ShieldCheck className="h-6 w-6 shrink-0 text-brand-700" /><div><p className="font-bold text-brand-900">A LGPD depende também da gestão do município.</p><p className="mt-1 text-sm leading-6 text-brand-900/80">O sistema oferece recursos de controle e organização, mas não certifica automaticamente a conformidade legal. A prefeitura deve definir bases legais, perfis, retenção, transparência, contratos e procedimentos de atendimento aos titulares.</p></div></div>
          </div>
        </section>

        <section id="solicitar-demonstracao" className="scroll-mt-24 px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-6 py-12 text-white shadow-pop sm:px-10 sm:py-16 lg:px-16">
            <div className="absolute -right-20 -top-24 h-80 w-80 rounded-full border border-white/10" /><div className="absolute -right-8 -top-12 h-56 w-56 rounded-full border border-white/10" />
            <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
              <div className="max-w-3xl"><span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/85 backdrop-blur"><BadgeCheck className="h-3.5 w-3.5" />Apresentação para gestores municipais</span><h2 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">Leve a gestão social do seu município para a era digital.</h2><p className="mt-4 max-w-2xl text-sm leading-7 text-white/75 sm:text-base">Solicite uma demonstração de aproximadamente 20 minutos e conheça os fluxos de campo, cadastro, relatórios e administração da plataforma.</p></div>
              <div className="flex flex-col gap-3 sm:min-w-64"><WhatsAppLink className="inline-flex min-h-13 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-extrabold text-brand-900 shadow-card transition duration-200 hover:-translate-y-0.5 hover:bg-brand-50">Solicitar apresentação e valores <ArrowUpRight className="h-4 w-4" /></WhatsAppLink><a href="/login" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/15">Acesso de município conveniado <ArrowRight className="h-4 w-4" /></a></div>
            </div>
            <p className="relative mt-7 text-[10px] leading-5 text-white/60">O WhatsApp será aberto com uma mensagem pronta; selecione o contato comercial do CADvisita. O número oficial de vendas ainda precisa ser configurado no ambiente do site.</p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[1.3fr_.7fr_1fr]">
          <div><BrandMark /><p className="mt-4 max-w-sm text-xs leading-6 text-muted-foreground">Plataforma de apoio à organização de visitas domiciliares, atendimentos e gestão municipal do Cadastro Único.</p><span className="mt-4 inline-flex items-center gap-2 rounded-full border border-accent-200 bg-accent-50 px-3 py-1.5 text-[10px] font-bold text-accent-800"><ShieldCheck className="h-3.5 w-3.5" />GovTech · Brasil</span></div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-foreground">Acesso</p><div className="mt-4 flex flex-col gap-3 text-xs text-muted-foreground"><a href="/login" className="transition hover:text-brand-700">Acesso restrito do município</a><a href="/login" className="transition hover:text-brand-700">Painel Global Master</a><a href="#solicitar-demonstracao" className="transition hover:text-brand-700">Solicitar Termos de Uso</a></div></div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-foreground">Informações institucionais</p><div className="mt-4 flex flex-col gap-3 text-xs text-muted-foreground"><a href="#seguranca" className="transition hover:text-brand-700">Privacidade e LGPD</a><a href="#recursos" className="transition hover:text-brand-700">Recursos da plataforma</a><WhatsAppLink className="inline-flex items-center gap-1.5 text-left transition hover:text-brand-700">Contato comercial <ArrowUpRight className="h-3 w-3" /></WhatsAppLink></div></div>
        </div>
        <div className="mx-auto mt-9 max-w-7xl border-t border-border pt-5"><p className="text-[10px] leading-5 text-muted-foreground">© {new Date().getFullYear()} CADvisita.app. Ferramenta de apoio à gestão municipal. Não representa, não substitui e não possui homologação declarada pelos sistemas oficiais do Governo Federal, MDS ou Cadastro Único. A adoção deve observar as normas vigentes, os instrumentos contratuais e as responsabilidades do município.</p></div>
      </footer>
    </div>
  );
}
