export type OnboardingStep={key:'organization'|'admin'|'catalogs'|'modules'|'homologation';label:string;completed:boolean};
export type OrganizationOnboardingInput={hasCnpj:boolean;hasActiveAdmin:boolean;neighborhoodCount:number;referenceYearCount:number;modulesConfigured:boolean;completedAt:string|null};
export type OrganizationOnboardingChecklist={steps:OnboardingStep[];completedCount:number;totalSteps:number;status:'implementation'|'operational';canComplete:boolean};
export function calcularChecklistImplantacao(i:OrganizationOnboardingInput):OrganizationOnboardingChecklist{
const pre=[i.hasCnpj,i.hasActiveAdmin,i.neighborhoodCount>0&&i.referenceYearCount>0,i.modulesConfigured],canComplete=pre.every(Boolean);
const steps:OnboardingStep[]=[{key:'organization',label:'Organização cadastrada e CNPJ registrado',completed:i.hasCnpj},{key:'admin',label:'Primeiro administrador ativado',completed:i.hasActiveAdmin},{key:'catalogs',label:'Bairros e anos de referência provisionados',completed:i.neighborhoodCount>0&&i.referenceYearCount>0},{key:'modules',label:'Módulos do plano configurados',completed:i.modulesConfigured},{key:'homologation',label:'Homologação concluída',completed:canComplete&&Boolean(i.completedAt)}];
const completedCount=steps.filter(s=>s.completed).length;return{steps,completedCount,totalSteps:5,status:completedCount===5?'operational':'implementation',canComplete:canComplete&&!i.completedAt};
}
