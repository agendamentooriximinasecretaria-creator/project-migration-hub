import type { Visit } from '@/cad/lib/types';

export type RoutingCluster = {
  neighborhood: string;
  visits: Visit[];
  pendingCount: number;
  completedCount: number;
};

export type RoutingStop = {
  visit: Visit;
  neighborhood: string;
  stopNumber: number;
};

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

export function isVisitPending(visit: Visit): boolean {
  return visit.status !== 'realizado' && visit.status !== 'cancelado';
}

export function sortVisitsForRoute(visits: Visit[]): Visit[] {
  return [...visits].sort((a, b) => {
    const addressA = a.case_item?.address;
    const addressB = b.case_item?.address;
    const streetA = [addressA?.street_type, addressA?.street].filter(Boolean).join(' ').trim();
    const streetB = [addressB?.street_type, addressB?.street].filter(Boolean).join(' ').trim();

    return collator.compare(streetA, streetB)
      || collator.compare(addressA?.number ?? '', addressB?.number ?? '')
      || collator.compare(a.scheduled_time ?? '', b.scheduled_time ?? '')
      || collator.compare(a.case_item?.citizen?.full_name ?? '', b.case_item?.citizen?.full_name ?? '');
  });
}

export function groupVisitsByNeighborhood(visits: Visit[]): RoutingCluster[] {
  const groups = new Map<string, Visit[]>();

  for (const visit of visits) {
    if (visit.status === 'cancelado') continue;
    const rawNeighborhood = visit.case_item?.address?.neighborhood?.trim();
    const neighborhood = rawNeighborhood || 'Bairro não informado';
    const key = neighborhood.toLocaleLowerCase('pt-BR');
    const current = groups.get(key) ?? [];
    current.push(visit);
    groups.set(key, current);
  }

  return Array.from(groups.values()).map((items) => {
    const neighborhood = items[0]?.case_item?.address?.neighborhood?.trim() || 'Bairro não informado';
    return {
      neighborhood,
      visits: sortVisitsForRoute(items),
      pendingCount: items.filter(isVisitPending).length,
      completedCount: items.filter((visit) => visit.status === 'realizado').length,
    };
  }).sort((a, b) => (
    b.pendingCount - a.pendingCount
    || b.visits.length - a.visits.length
    || collator.compare(a.neighborhood, b.neighborhood)
  ));
}

export function buildRoutingStops(visits: Visit[]): RoutingStop[] {
  return groupVisitsByNeighborhood(visits).flatMap((cluster) =>
    cluster.visits.map((visit) => ({
      visit,
      neighborhood: cluster.neighborhood,
      stopNumber: 0,
    })),
  ).map((stop, index) => ({ ...stop, stopNumber: index + 1 }));
}

export type RoutingAddress = NonNullable<NonNullable<Visit['case_item']>['address']>;

export function formatRoutingAddress(address: RoutingAddress | null | undefined): string {
  if (!address) return '';
  const street = [address.street_type, address.street].filter(Boolean).join(' ').trim();
  return [
    street,
    address.number ? `Nº ${address.number}` : '',
    address.neighborhood,
    address.complement ? `Compl.: ${address.complement}` : '',
    address.city,
    address.state,
  ].filter(Boolean).join(', ');
}

export function googleMapsSearchUrl(address: Parameters<typeof formatRoutingAddress>[0]): string | null {
  const query = formatRoutingAddress(address);
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : null;
}

export function wazeSearchUrl(address: Parameters<typeof formatRoutingAddress>[0]): string | null {
  const query = formatRoutingAddress(address);
  return query ? `https://waze.com/ul?q=${encodeURIComponent(query)}&navigate=yes` : null;
}
