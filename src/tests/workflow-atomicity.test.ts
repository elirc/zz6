import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors/app-error";
import { getMockDb, resetMockDb, withMockTransaction } from "@/lib/mock/mock-db";
import { resolveSessionContext } from "@/lib/auth/session";
import { createPolicyWithInitialVersion, publishPolicyVersion, listPoliciesForViewer } from "@/services/policy-service";
import { requestException, reviewException, countPendingExceptions } from "@/services/exception-service";
import { acknowledgePolicy } from "@/services/acknowledgment-service";
import { getDashboard } from "@/services/dashboard-service";
import type { CreatePolicyInput } from "@/services/policy-service";

const input: CreatePolicyInput = {key:"NEW-POLICY",title:"New policy",category:"Security",changeSummary:"Document required controls",bodyMarkdown:"A detailed policy body that explains the required controls and responsibilities.",requiredRoles:["EMPLOYEE","COMPLIANCE_MANAGER"],ackWindowDays:10,effectiveAt:"2026-09-20T09:00:00.000Z"};
const manager=()=>resolveSessionContext("profile-acme-compliance");
const employee=()=>resolveSessionContext("profile-acme-employee");
const snapshot=()=>structuredClone(getMockDb());
const status=(code:number)=>(error:unknown)=>error instanceof AppError && error.statusCode===code;
test.beforeEach(()=>resetMockDb());test.afterEach(()=>mock.restoreAll());

for(const patch of [{effectiveAt:"invalid"},{effectiveAt:"2026-02-30T09:00:00.000Z"},{ackWindowDays:NaN},{ackWindowDays:Infinity},{ackWindowDays:1.5},{ackWindowDays:0},{requiredRoles:[]},{requiredRoles:["UNKNOWN"]},{requiredRoles:["EMPLOYEE","EMPLOYEE"]}]) {
 test(`publication input preflight leaves complete state unchanged: ${JSON.stringify(patch)}`,()=>{
  const before=snapshot();const malformed={...input,...patch} as CreatePolicyInput;
  assert.throws(()=>createPolicyWithInitialVersion(manager(),malformed),ZodError);assert.deepEqual(snapshot(),before);
  assert.throws(()=>publishPolicyVersion(manager(),"policy-security",malformed),ZodError);assert.deepEqual(snapshot(),before);
 });
}
test("successful create and publish retain exact versions, recipients, deadline and audit outputs",()=>{
 const before=snapshot();const result=createPolicyWithInitialVersion(manager(),input);
 assert.equal(result.policy.currentVersionId,result.version.id);assert.equal(result.version.versionNumber,1);
 const recipients=getMockDb().acknowledgments.filter(item=>item.policyVersionId===result.version.id);
 const expected=before.memberships.filter(item=>item.tenantId==="tenant-acme" && input.requiredRoles.includes(item.role)).map(item=>item.userId).sort();
 assert.deepEqual(recipients.map(item=>item.userId).sort(),[...new Set(expected)]);
 assert.ok(recipients.every(item=>item.dueAt==="2026-09-30T09:00:00.000Z" && item.status==="PENDING"));
 assert.deepEqual(getMockDb().auditLogs.slice(before.auditLogs.length).map(item=>item.action),["policy.version.published","policy.created"]);
 result.version.requiredRoles.length=0;assert.ok(getMockDb().policyVersions.find(item=>item.id===result.version.id)!.requiredRoles.length>0);
 const next=publishPolicyVersion(manager(),result.policy.id,input);assert.equal(next.versionNumber,2);
 assert.equal(getMockDb().policyVersions.find(item=>item.id===result.version.id)?.status,"ARCHIVED");
 assert.equal(getMockDb().policies.find(item=>item.id===result.policy.id)?.currentVersionId,next.id);
});
for(const operation of ["create","publish"] as const) {
 test(`late recipient failure rolls back every ${operation} mutation`,()=>{
  const before=snapshot();const random=Math.random;let reachedLateFailure=false;
  mock.method(Math,"random",()=>{if(getMockDb().acknowledgments.length>before.acknowledgments.length){reachedLateFailure=true;throw new Error("injected fanout failure");}return random();});
  assert.throws(()=>operation==="create" ? createPolicyWithInitialVersion(manager(),input):publishPolicyVersion(manager(),"policy-security",input),/injected fanout failure/);
  assert.equal(reachedLateFailure,true);assert.deepEqual(snapshot(),before);
 });
}
test("nested creation rolls back publication when final policy audit fails",()=>{
 const before=snapshot();const random=Math.random;let reached=false;
 mock.method(Math,"random",()=>{if(getMockDb().auditLogs.length>before.auditLogs.length){reached=true;throw new Error("final audit failure");}return random();});
 assert.throws(()=>createPolicyWithInitialVersion(manager(),input),/final audit failure/);assert.equal(reached,true);assert.deepEqual(snapshot(),before);
});
test("review preflights missing and inconsistent acknowledgment before changing pending exception",()=>{
 const variants=[()=>{getMockDb().acknowledgments=getMockDb().acknowledgments.filter(item=>item.id!=="ack-erin-security-v1");},
 ()=>{getMockDb().acknowledgments.find(item=>item.id==="ack-erin-security-v1")!.policyId="foreign-policy";},
 ()=>{getMockDb().acknowledgments.find(item=>item.id==="ack-erin-security-v1")!.userId="different-user";},
 ()=>{getMockDb().acknowledgments.find(item=>item.id==="ack-erin-security-v1")!.exceptionId=null;}];
 for(const corrupt of variants){resetMockDb();corrupt();const before=snapshot();assert.throws(()=>reviewException(manager(),"exception-erin-security",{decision:"APPROVED",decisionNote:"Verified legitimate exemption"}),status(409));assert.deepEqual(snapshot(),before);}
});
test("unknown review decision, wrong tenant and nonreviewer cannot mutate history",()=>{
 const before=snapshot();
 assert.throws(()=>reviewException(manager(),"exception-erin-security",{decision:"INVALID",decisionNote:"A valid note"} as never),ZodError);
 assert.throws(()=>reviewException(resolveSessionContext("profile-globex-compliance"),"exception-erin-security",{decision:"APPROVED",decisionNote:"A valid note"}),status(404));
 assert.throws(()=>reviewException(employee(),"exception-erin-security",{decision:"APPROVED",decisionNote:"A valid note"}),status(403));assert.deepEqual(snapshot(),before);
});
test("review audit failure rolls back both exception and exemption; successful approval cannot repeat",()=>{
 const before=snapshot();let reached=false;
 const failure=mock.method(Math,"random",()=>{reached=getMockDb().exceptionRequests[0].status==="APPROVED" && getMockDb().acknowledgments.find(item=>item.id==="ack-erin-security-v1")!.status==="EXEMPTED";throw new Error("audit unavailable");});
 assert.throws(()=>reviewException(manager(),"exception-erin-security",{decision:"APPROVED",decisionNote:"Verified legitimate exemption"}),/audit unavailable/);assert.equal(reached,true);assert.deepEqual(snapshot(),before);failure.mock.restore();
 reviewException(manager(),"exception-erin-security",{decision:"APPROVED",decisionNote:"Verified legitimate exemption"});
 assert.equal(getMockDb().acknowledgments.find(item=>item.id==="ack-erin-security-v1")?.status,"EXEMPTED");const approved=snapshot();
 assert.throws(()=>reviewException(manager(),"exception-erin-security",{decision:"REJECTED",decisionNote:"Cannot reverse history"}),status(409));assert.deepEqual(snapshot(),approved);
 assert.throws(()=>acknowledgePolicy(employee(),"ack-erin-security-v1"),status(409));
});
test("acknowledgment retry preserves timestamp and event count, with late audit rollback",()=>{
 const before=snapshot();const failure=mock.method(Math,"random",()=>{assert.equal(getMockDb().acknowledgments[0].status,"ACKNOWLEDGED");throw new Error("audit unavailable");});
 assert.throws(()=>acknowledgePolicy(employee(),"ack-erin-code-conduct-v2"),/audit unavailable/);assert.deepEqual(snapshot(),before);failure.mock.restore();
 const first=acknowledgePolicy(employee(),"ack-erin-code-conduct-v2","Read carefully");const after=snapshot();
 assert.deepEqual(acknowledgePolicy(employee(),first.id,"retry note"),first);assert.deepEqual(snapshot(),after);
 assert.throws(()=>acknowledgePolicy(employee(),"ack-mara-code-conduct-v2"),status(403));
});
test("exception requests require current uncompleted own acknowledgment and retain reciprocal linkage",()=>{
 const emp=employee();const args={acknowledgmentId:"ack-erin-code-conduct-v2",reason:"Temporary access barrier",businessJustification:"A documented temporary barrier prevents completing these controls."};
 const record=requestException(emp,args);assert.equal(record.status,"PENDING");assert.equal(getMockDb().acknowledgments[0].exceptionId,record.id);
 assert.throws(()=>requestException(emp,args),status(409));assert.throws(()=>requestException(emp,{...args,acknowledgmentId:"ack-mara-code-conduct-v2"}),status(403));
 resetMockDb();acknowledgePolicy(employee(),args.acknowledgmentId);assert.throws(()=>requestException(employee(),args),status(409));
 resetMockDb();publishPolicyVersion(manager(),"policy-code-of-conduct",input);assert.throws(()=>requestException(employee(),args),status(409));
});
test("employee summaries do not expose peer exception counts or tenant audit feed",()=>{
 const db=getMockDb();db.exceptionRequests.push({...structuredClone(db.exceptionRequests[0]),id:"peer-exception",requesterUserId:"user-mara"});
 assert.equal(countPendingExceptions(employee()),1);assert.equal(countPendingExceptions(manager()),2);
 assert.equal(listPoliciesForViewer(employee()).find(item=>item.policyId==="policy-security")?.pendingExceptions,1);
 const dashboard=getDashboard(employee());assert.equal(dashboard.summary.pendingExceptions,1);assert.deepEqual(dashboard.recentAuditLogs,[]);
});
test("the demo transaction rejects asynchronous work and restores its predecessor",()=>{
 const before=snapshot();assert.throws(()=>withMockTransaction(()=>{getMockDb().policies.length=0;return Promise.resolve();}),/synchronous/);assert.deepEqual(snapshot(),before);
});
