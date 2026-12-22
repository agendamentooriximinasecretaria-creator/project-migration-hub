import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { Input, Label } from '@/cad/components/ui';
import { compressOrganizationLogoFile, isSafeOrganizationLogoUrl } from '@/cad/lib/organization-logo';

type OrganizationLogoFieldProps = {
  idPrefix: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
};

export function OrganizationLogoField({ idPrefix, value, onChange, readOnly = false }: OrganizationLogoFieldProps) {
  const [erroImagem, setErroImagem] = useState(false);
  const [erroArquivo, setErroArquivo] = useState('');
  const [carregandoArquivo, setCarregandoArquivo] = useState(false);
  useEffect(() => {
    setErroImagem(false);
    setErroArquivo('');
  }, [value]);
  const imagemSegura = isSafeOrganizationLogoUrl(value);

  async function selecionarArquivo(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const arquivo = input.files?.[0];
    if (!arquivo) return;
    setErroArquivo('');
    setCarregandoArquivo(true);
    try {
      onChange(await compressOrganizationLogoFile(arquivo));
    } catch (error) {
      setErroArquivo(error instanceof Error ? error.message : 'Não foi possível processar a imagem.');
    } finally {
      setCarregandoArquivo(false);
      input.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-slate-50 p-2 dark:bg-slate-100">
          {imagemSegura && !erroImagem ? (
            <img src={value.trim()} alt="Pré-visualização do brasão oficial" className="h-full w-full object-contain" onError={() => setErroImagem(true)} />
          ) : <Building2 className="h-8 w-8 text-slate-400" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {!readOnly ? (
            <>
              <div className="space-y-1">
                <Label htmlFor={idPrefix + '-url'}>URL oficial do brasão (HTTPS)</Label>
                <Input id={idPrefix + '-url'} value={value} onChange={(event) => onChange(event.target.value)} placeholder="https://site.prefeitura.gov.br/brasao.png" autoComplete="url" spellCheck={false} />
                <p className="text-xs text-muted-foreground">Aceita URL HTTPS ou imagem carregada do dispositivo. Arquivos enviados são convertidos para imagem compactada de até 150 KB.</p>
              </div>
              <div className="space-y-1">
                <Label htmlFor={idPrefix + '-file'}>Upload rápido de imagem</Label>
                <Input id={idPrefix + '-file'} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp,.png,.jpg,.jpeg,.svg,.webp" onChange={selecionarArquivo} disabled={carregandoArquivo} />
                {carregandoArquivo ? <p className="text-xs text-muted-foreground">Preparando e comprimindo imagem…</p> : null}
              </div>
            </>
          ) : <p className="text-sm text-muted-foreground">{value ? (erroImagem ? 'A imagem não pôde ser carregada.' : 'Brasão oficial da organização.') : 'Nenhum brasão cadastrado.'}</p>}
          {erroArquivo ? <p role="alert" className="text-xs text-destructive">{erroArquivo}</p> : null}
          {!readOnly && value.trim() && !imagemSegura ? <p role="alert" className="text-xs text-destructive">Informe uma URL HTTPS ou selecione uma imagem válida.</p> : null}
          {!readOnly && imagemSegura && erroImagem ? <p className="text-xs text-amber-700">A pré-visualização não carregou. Verifique o endereço da imagem.</p> : null}
        </div>
      </div>
    </div>
  );
}
