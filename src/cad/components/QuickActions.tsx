import { Button } from '@/cad/components/ui';
import { MapPin, MessageCircle } from 'lucide-react';
import { urlGoogleMapsEndereco, urlWhatsAppAgendamento, type EnderecoParaMapa } from '@/cad/lib/utils';

export function AbrirMapaLink({ endereco, label = 'Abrir mapa' }: {
  endereco: EnderecoParaMapa | null | undefined;
  label?: string;
}) {
  const href = urlGoogleMapsEndereco(endereco);
  if (!href) return null;
  return (
    <Button variant="ghost" size="sm" asChild>
      <a href={href} target="_blank" rel="noopener noreferrer">
        <MapPin className="h-3.5 w-3.5" /> {label}
      </a>
    </Button>
  );
}

export function AvisarAgendamentoLink({ nome, celular, data, horario, status = 'agendado', modelo, protocolo, orgao }: {
  nome: string | null | undefined;
  celular: string | null | undefined;
  data: string | null | undefined;
  horario: string | null | undefined;
  status?: string | undefined;
  modelo?: string | null | undefined;
  protocolo?: string | null | undefined;
  orgao?: string | null | undefined;
}) {
  if (status !== 'agendado' && status !== 'reagendado') return null;
  const href = urlWhatsAppAgendamento(nome, celular, data, horario, modelo, protocolo, orgao);
  if (!href) return null;
  return (
    <Button variant="outline" size="sm" asChild>
      <a href={href} target="_blank" rel="noopener noreferrer">
        <MessageCircle className="h-3.5 w-3.5" /> Avisar Agendamento
      </a>
    </Button>
  );
}
