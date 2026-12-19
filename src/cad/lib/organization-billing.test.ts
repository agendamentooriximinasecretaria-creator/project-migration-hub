import{describe,expect,it}from'vitest';import{statusVencimentoOrganizacao}from'./organization-billing';
describe('régua visual do vencimento do contrato',()=>{
 it('classifica isento',()=>expect(statusVencimentoOrganizacao(10,'exempt',0,new Date('2026-12-19T12:00:00')).kind).toBe('exempt'));
 it('calcula dias restantes',()=>expect(statusVencimentoOrganizacao(31,'monthly',100,new Date('2026-12-19T12:00:00')).daysUntilDue).toBe(12));
 it('avisa sete dias antes',()=>expect(statusVencimentoOrganizacao(21,'monthly',100,new Date('2026-12-19T12:00:00')).rotulo).toBe('Vence em 2 dia(s)'));
 it('não afirma ausência de pagamento',()=>{const x=statusVencimentoOrganizacao(10,'monthly',100,new Date('2026-12-19T12:00:00'));expect(x.rotulo).toBe('Vencida há 9 dia(s)');expect(x.explicacao).toContain('não confirma');});
 it('não inventa mês anual',()=>expect(statusVencimentoOrganizacao(10,'annual',1200,new Date('2026-12-19T12:00:00')).kind).toBe('annual'));
 it('ajusta vencimento 31 em fevereiro',()=>expect(statusVencimentoOrganizacao(31,'monthly',100,new Date('2027-02-27T12:00:00')).rotulo).toBe('Vence em 1 dia(s)'));
});