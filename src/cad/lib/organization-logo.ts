export const MAX_ORGANIZATION_LOGO_BYTES = 150 * 1024;
const MAX_REMOTE_LOGO_URL_LENGTH = 2048;
const MAX_UPLOAD_SOURCE_BYTES = 10 * 1024 * 1024;
const DATA_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i;

export function isSafeOrganizationLogoUrl(value: string | null | undefined): boolean {
  if (typeof value !== 'string') return false;
  const candidate = value.trim();
  if (!candidate) return false;
  if (candidate.length <= MAX_REMOTE_LOGO_URL_LENGTH && /^https:\/\//i.test(candidate)) {
    const match = /^https:\/\/([a-z0-9.-]+)(?::(\d{1,5}))?(?:[/?#][^\s]*)?$/i.exec(candidate);
    if (!match) return false;
    const hostname = match[1];
    const port = match[2];
    if (typeof hostname !== 'string' || hostname.length === 0) return false;
    return !hostname.startsWith('.')
      && !hostname.endsWith('.')
      && !hostname.includes('..')
      && (!port || Number(port) <= 65535);
  }
  const dataMatch = DATA_IMAGE_PATTERN.exec(candidate);
  if (!dataMatch) return false;
  const encoded = dataMatch[1];
  if (typeof encoded !== 'string' || encoded.length === 0 || encoded.length % 4 !== 0) return false;
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
  const byteLength = encoded.length / 4 * 3 - padding;
  return byteLength > 0 && byteLength <= MAX_ORGANIZATION_LOGO_BYTES;
}

function carregarImagemLocal(file: File): Promise<{ imagem: HTMLImageElement; objectUrl: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const imagem = new Image();
    const timeout = window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível abrir a imagem selecionada.'));
    }, 15_000);
    imagem.onload = () => {
      window.clearTimeout(timeout);
      resolve({ imagem, objectUrl });
    };
    imagem.onerror = () => {
      window.clearTimeout(timeout);
      URL.revokeObjectURL(objectUrl);
      reject(new Error('O arquivo selecionado não é uma imagem válida.'));
    };
    imagem.src = objectUrl;
  });
}

/** Rasteriza PNG/JPG/WebP/SVG local e comprime o resultado para caber em 150 KB. */
export async function compressOrganizationLogoFile(file: File): Promise<string> {
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);
  const extensionAllowed = /\.(?:png|jpe?g|webp|svg)$/i.test(file.name);
  if (!allowedTypes.has(file.type.toLowerCase()) && !(!file.type && extensionAllowed)) {
    throw new Error('Selecione uma imagem PNG, JPG, SVG ou WebP.');
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_SOURCE_BYTES) {
    throw new Error('O arquivo original deve ter até 10 MB.');
  }
  const { imagem, objectUrl } = await carregarImagemLocal(file);
  try {
    const naturalWidth = imagem.naturalWidth || imagem.width;
    const naturalHeight = imagem.naturalHeight || imagem.height;
    if (!naturalWidth || !naturalHeight) throw new Error('A imagem selecionada está vazia.');
    const escalaInicial = Math.min(1, 1024 / naturalWidth, 1024 / naturalHeight);
    let largura = Math.max(1, Math.round(naturalWidth * escalaInicial));
    let altura = Math.max(1, Math.round(naturalHeight * escalaInicial));
    const canvas = document.createElement('canvas');
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Seu navegador não conseguiu preparar a imagem.');
    for (let tentativa = 0; tentativa < 18; tentativa += 1) {
      canvas.width = largura;
      canvas.height = altura;
      contexto.clearRect(0, 0, largura, altura);
      contexto.drawImage(imagem, 0, 0, largura, altura);
      for (const qualidade of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
        const resultado = canvas.toDataURL('image/webp', qualidade);
        if (isSafeOrganizationLogoUrl(resultado)) return resultado;
      }
      largura = Math.max(1, Math.floor(largura * 0.82));
      altura = Math.max(1, Math.floor(altura * 0.82));
      if (largura === 1 && altura === 1) break;
    }
    throw new Error('Não foi possível comprimir o brasão para o limite de 150 KB. Use uma imagem menor.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
