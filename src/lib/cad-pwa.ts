export function isOfflineAllowed(hostname: string, production: boolean, framed: boolean, search: string): boolean {
 const host = hostname.toLowerCase();
 const preview = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host) || /^project--.+-dev\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host) || /(^|\.)(lovableproject(?:-dev)?\.com|beta\.lovable\.dev)$/.test(host);
 return production && !framed && !preview && !new URLSearchParams(search).has('sw');
}
export async function registerCadOffline() {
 if (!('serviceWorker' in navigator)) return;
 if (!isOfflineAllowed(location.hostname, import.meta.env.PROD, window.self !== window.top, location.search)) {
  for (const registration of await navigator.serviceWorker.getRegistrations()) if (new URL(registration.active?.scriptURL ?? registration.waiting?.scriptURL ?? location.origin).pathname === '/sw.js') await registration.unregister();
  return;
 }
 const { registerSW } = await import('virtual:pwa-register');
 registerSW({ immediate: true });
}
