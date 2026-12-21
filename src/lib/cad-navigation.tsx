import { Link as RouterLink, useRouter, useRouterState, useParams as routerParams, Outlet, Navigate } from '@tanstack/react-router';
import { useCallback, type AnchorHTMLAttributes, type ReactNode } from 'react';
export { Outlet, Navigate };
export function destination(value: string) {
  const [pathname = '/', query = ''] = value.split('?');
  const search = Object.fromEntries(new URLSearchParams(query));
  const match = pathname.match(/^\/(casos|cidadaos)\/([^/]+)(\/editar)?$/);
  if (match && match[2] !== 'novo') return { to: `/${match[1]}/$id${match[3] ?? ''}`, params: { id: match[2]! }, search };
  return { to: pathname, search };
}
interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'target' | 'download' | 'ref'> { to: string; target?: AnchorHTMLAttributes<HTMLAnchorElement>['target']; children?: ReactNode; }
export function Link({ to, target, ...props }: LinkProps) { return <RouterLink {...destination(to)} {...props} {...(target ? { target } : {})} />; }
export function NavLink({ to, end, className, ...props }: Omit<LinkProps, 'className'> & { end?: boolean; className?: string | ((state: { isActive: boolean }) => string) }) {
  const pathname = useRouterState({ select: s => s.location.pathname });
  const active = end ? pathname === to : pathname === to || pathname.startsWith(to + '/');
  return <Link to={to} {...props} className={typeof className === 'function' ? className({ isActive: active }) : className} aria-current={active ? 'page' : undefined} />;
}
export function useNavigate() {
  const router = useRouter();
  return useCallback((to: string) => router.navigate(destination(to)), [router]);
}
export function useParams(): { id?: string } { return routerParams({ strict: false }); }
export function useLocation() { return useRouterState({ select: s => s.location }); }
export function useSearchParams(): [URLSearchParams, (value: Record<string, string>) => void] {
 const location = useLocation(); const router = useRouter();
 return [new URLSearchParams(location.searchStr), value => { void router.navigate({ to: location.pathname, search: value }); }];
}
