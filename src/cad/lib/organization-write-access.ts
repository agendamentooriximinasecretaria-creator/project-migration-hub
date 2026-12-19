export function applySuspendedOrganizationWriteGate(organizationStatus: string | null | undefined, roleCanWrite: boolean): boolean {
  return roleCanWrite && organizationStatus !== 'suspended';
}
