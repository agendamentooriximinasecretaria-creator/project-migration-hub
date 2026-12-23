export function isOfflineAllowed(hostname: string, production: boolean, framed: boolean, search: string): boolean {
 const host = hostname.toLowerCase();
 const preview = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host) || /^project--.+-dev\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host) || /(^|\.)(lovableproject(?:-dev)?\.com|beta\.lovable\.dev)$/.test(host);
 return production && !framed && !preview && !new URLSearchParams(search).has('sw');
}
export const CAD_PWA_UPDATE_EVENT = 'cad-pwa-update-available';

let updateServiceWorker: ((reloadPage?: boolean) => Promise<void>) | null = null;
let storagePersistenceRequest: Promise<boolean> | null = null;

/**
 * Solicita ao navegador que preserve os dados locais desta origem.
 * A decisão final pertence ao navegador e pode ser negada ou não estar disponível.
 */
export async function solicitarPersistenciaStorage(): Promise<boolean> {
 if (typeof navigator === 'undefined') return false;

 let storage: StorageManager | undefined;
 try {
  storage = navigator.storage;
 } catch {
  return false;
 }

 if (!storage || typeof storage.persist !== 'function') return false;
 if (storagePersistenceRequest) return storagePersistenceRequest;

 storagePersistenceRequest = (async () => {
  try {
   if (typeof storage.persisted === 'function' && await storage.persisted()) return true;
   return await storage.persist();
  } catch {
   return false;
  }
 })();

 try {
  return await storagePersistenceRequest;
 } finally {
  storagePersistenceRequest = null;
 }
}

export async function registerCadOffline() {
 // Executa em todos os caminhos, inclusive quando o PWA não pode ser registrado.
 void solicitarPersistenciaStorage();

 if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
 if (!isOfflineAllowed(location.hostname, import.meta.env.PROD, window.self !== window.top, location.search)) {
  for (const registration of await navigator.serviceWorker.getRegistrations()) if (new URL(registration.active?.scriptURL ?? registration.waiting?.scriptURL ?? location.origin).pathname === '/sw.js') await registration.unregister();
  updateServiceWorker = null;
  return;
 }
 const { registerSW } = await import('virtual:pwa-register');
 updateServiceWorker = registerSW({
  immediate: true,
  onNeedRefresh() {
   window.dispatchEvent(new Event(CAD_PWA_UPDATE_EVENT));
  },
 });
}

/** Aplica uma atualização somente após a ação explícita do usuário. */
export async function applyCadOfflineUpdate() {
 if (!updateServiceWorker) throw new Error('A atualização ainda não está disponível.');
 await updateServiceWorker(true);
}
