export type OrganizationModuleKey='module_igd_pbf'|'module_field_gps'|'module_cecad_import';
export type OrganizationModuleFlags=Partial<Record<OrganizationModuleKey,boolean|null|undefined>>;
export const ORGANIZATION_MODULES:ReadonlyArray<{key:OrganizationModuleKey;label:string;route:'/metas'|'/roteirizacao'|'/importacao'}>=[
{key:'module_igd_pbf',label:'Painel IGD-PBF',route:'/metas'},
{key:'module_field_gps',label:'Roteirização e GPS em campo',route:'/roteirizacao'},
{key:'module_cecad_import',label:'Importação CECAD/CadÚnico',route:'/importacao'}];
export function isOrganizationModuleEnabled(org:OrganizationModuleFlags|null|undefined,module:OrganizationModuleKey){return org?.[module]===true;}
