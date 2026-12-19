import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from '@/lib/cad-navigation';
import { Search } from 'lucide-react';
import { useGlobalSearch } from '@/cad/features/hooks';
import { formatarCpf } from '@/cad/lib/utils';
import { CASE_TYPE_LABEL } from '@/cad/lib/constants';
import { Input } from './ui';

export function GlobalSearchBox({ className }: { className?: string  | undefined}) {
  const navegar = useNavigate();
  const [texto, setTexto] = useState('');
  const [termo, setTermo] = useState('');
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setTermo(texto.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [texto]);

  useEffect(() => {
    function fora(evento: MouseEvent) {
      if (caixa.current && !caixa.current.contains(evento.target as Node)) setAberto(false);
    }
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, []);

  const { data } = useGlobalSearch(termo);

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!texto.trim()) return;
    setAberto(false);
    navegar(`/busca?q=${encodeURIComponent(texto.trim())}`);
  }

  const temResultado = (data?.citizens?.length ?? 0) + (data?.cases?.length ?? 0) > 0;

  return (
    <div ref={caixa} className={className}>
      <form onSubmit={enviar} className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAberto(true);
          }}
          onFocus={() => setAberto(true)}
          placeholder="Buscar cidadão, CPF, NIS ou protocolo…"
          aria-label="Busca global"
          className="h-10 pl-9"
        />
      </form>
      {aberto && termo.length >= 2 ? (
        <div className="absolute z-50 mt-1 w-full min-w-[280px] max-w-md overflow-hidden rounded-xl border border-border bg-card shadow-pop">
          {!temResultado ? (
            <p className="px-4 py-4 text-sm text-muted-foreground">Nenhum resultado para “{termo}”.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto p-1">
              {(data?.cases ?? []).map((caso) => (
                <button
                  key={caso.id}
                  type="button"
                  className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    setAberto(false);
                    setTexto('');
                    navegar(`/casos/${caso.id}`);
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span title={caso.citizen?.full_name ?? 'Cidadão'} className="block truncate font-medium">{caso.citizen?.full_name ?? 'Cidadão'}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {caso.protocol} · {CASE_TYPE_LABEL[caso.case_type]}
                    </span>
                  </span>
                </button>
              ))}
              {(data?.citizens ?? []).map((cidad) => (
                <button
                  key={cidad.id}
                  type="button"
                  className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    setAberto(false);
                    setTexto('');
                    navegar(`/cidadaos/${cidad.id}`);
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span title={cidad.full_name} className="block truncate font-medium">{cidad.full_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      CPF {formatarCpf(cidad.cpf)} {cidad.nis ? `· NIS ${cidad.nis}` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
