import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LandingPage } from './LandingPage';

describe('landing page comercial do CADvisita.app', () => {
  it('renderiza a apresentação institucional e os quatro pilares do produto', () => {
    render(<LandingPage />);
    expect(screen.getByRole('heading', { level: 1, name: /modernize as visitas domiciliares do seu município/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /operação de campo organizada/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /ficha 360° e acompanhamento cadúnico/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /metas, produtividade e indicadores/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /rotina do cras mais fluida/i })).toBeInTheDocument();
  });
  it('mantém as chamadas de acesso ligadas à rota /login', () => {
    render(<LandingPage />);
    const acessoLinks = screen.getAllByRole('link', { name: /acessar sistema/i });
    expect(acessoLinks).toHaveLength(2);
    acessoLinks.forEach(link => expect(link).toHaveAttribute('href', '/login'));
    expect(screen.getByRole('link', { name: /já sou município conveniado/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /acesso restrito do município/i })).toHaveAttribute('href', '/login');
  });
  it('exibe atalho para o painel quando há sessão ativa', () => {
    render(<LandingPage connectedDestination="/dashboard" />);
    expect(screen.getByText(/você já está conectado ao cadvisita\.app/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ir para o painel/i })).toHaveAttribute('href', '/dashboard');
  });
  it('atualiza o estimador de cadência quando a quantidade de famílias muda', () => {
    render(<LandingPage />);
    fireEvent.change(screen.getByLabelText(/famílias estimadas para acompanhamento/i), { target: { value: '3600' } });
    expect(screen.getByText('200')).toBeInTheDocument();
    expect(screen.getByText(/famílias \/ mês/i)).toBeInTheDocument();
  });
  it('explica que a estimativa não calcula oficialmente repasses do IGD', () => {
    render(<LandingPage />);
    expect(screen.getByText(/não representa fórmula oficial do IGD-M/i)).toBeInTheDocument();
  });

  it('direciona todos os contatos comerciais ao WhatsApp informado', () => {
    render(<LandingPage />);
    const contatos = screen.getAllByRole('link', {
      name: /abrir conversa com o whatsapp comercial do cadvisita\.app/i,
    });
    expect(contatos.length).toBeGreaterThan(1);
    contatos.forEach(link => {
      expect(link).toHaveAttribute('href', expect.stringMatching(/^https:\/\/web\.whatsapp\.com\/send\?phone=559384238790&text=/));
      expect(link).toHaveAttribute('target', '_blank');
    });
    expect(screen.getByText(/whatsapp comercial do cadvisita\.app: \+55 \(93\) 98423-8790/i)).toBeInTheDocument();
  });


  it('mantém contraste explícito da Hero, comparativo e aviso LGPD no tema escuro', () => {
    const { container } = render(<LandingPage />);
    const badgeText = screen.getByText('Plataforma GovTech para gestores do CadÚnico e CRAS');
    const badge = badgeText.parentElement;
    expect(badge).toHaveClass('dark:bg-brand-950/80');
    expect(badge).toHaveClass('dark:text-brand-200');
    expect(badge?.querySelector('svg')).toHaveClass('dark:text-brand-400');

    const heroGlow = Array.from(container.querySelectorAll('div'))
      .find(element => element.classList.contains('dark:from-brand-950/50'));
    expect(heroGlow).toBeDefined();

    const conveniado = screen.getByRole('link', { name: /já sou município conveniado/i });
    expect(conveniado).toHaveClass('dark:hover:bg-brand-950/40');
    expect(screen.getByText('01 · Campo')).toHaveClass('dark:bg-brand-950/60');
    expect(screen.getByText('02 · Cadastro')).toHaveClass('dark:bg-accent-950/60');

    const lgpdHeading = screen.getByText('A LGPD depende também da gestão do município.');
    expect(lgpdHeading).toHaveClass('dark:text-brand-100');
    expect(lgpdHeading.parentElement?.parentElement).toHaveClass('dark:bg-brand-950/40');
  });

});
