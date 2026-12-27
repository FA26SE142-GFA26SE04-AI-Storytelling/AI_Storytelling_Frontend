import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync,existsSync } from 'node:fs';
import { authService } from '@/app/services/authService';
import { profileLifecycleService as profiles } from '@/app/services/profileLifecycleService';
import { childProfileService } from '@/app/services/childProfileService';
import { paymentService as payments } from '@/app/services/paymentService';
import { storyManagementService as stories } from '@/app/services/storyManagementService';
import { contentCategoryService as categories } from '@/app/services/contentCategoryService';
import { moderationService } from '@/app/services/moderationService';
import { aiStoryCreationService as generation } from '@/app/services/aiStoryCreationService';
import { existingStoryService } from '@/app/services/existingStoryService';
let fetcher:ReturnType<typeof vi.fn>;
beforeEach(()=>{fetcher=vi.fn().mockImplementation(()=>Promise.resolve(new Response(JSON.stringify({success:true,message:'ok',data:null}))));vi.stubGlobal('fetch',fetcher);vi.spyOn(authService,'getStoredAccessToken').mockReturnValue('adult');});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('Remaining Core contracts',()=>{
 it.each([
  ['PATCH','/ChildProfile/10/restore',()=>profiles.restore(10)],
  ['DELETE','/LearningProfile/10',()=>profiles.removeLearning(10)],
  ['DELETE','/SafetyPolicy/10',()=>profiles.removeSafety(10)],
  ['GET','/SafetyPolicy/10/age-preset',()=>profiles.agePreset(10)],
  ['GET','/ContentCategory/4',()=>categories.get(4)],
  ['DELETE','/ContentCategory/4',()=>categories.remove(4)],
  ['GET','/Payment/plans',()=>payments.plans()],
  ['DELETE','/Story/7',()=>stories.remove(7)],
  ['PATCH','/Story/7/publish',()=>stories.publish(7)],
 ] as const)('%s %s uses the adult session',async(method,route,run)=>{
  const r=await run();expect(r.success).toBe(true);
  expect(fetcher.mock.calls[0][0]).toMatch(new RegExp(route+'$'));
  expect(fetcher.mock.calls[0][1].method).toBe(method);
  expect(new Headers(fetcher.mock.calls[0][1].headers).get('Authorization')).toBe('Bearer adult');
 });
 it('sends an empty JSON object when restoring a profile, because the production proxy breaks an empty body',async()=>{
  await profiles.restore(10);await childProfileService.restoreChildProfile(10);
  expect(fetcher.mock.calls.map(call=>call[1].body)).toEqual(['{}','{}']);
 });
 it('paginates account and child audit separately and forwards cancellation',async()=>{
  const signal=new AbortController().signal;await profiles.accountAudit(2,signal);await profiles.childAudit(10,3,signal);
  expect(fetcher.mock.calls[0][0]).toMatch(/\/Auth\/me\/audit-log\?pageIndex=2&pageSize=100$/);
  expect(fetcher.mock.calls[1][0]).toMatch(/\/ChildProfile\/10\/audit-log\?pageIndex=3&pageSize=100$/);
  expect(fetcher.mock.calls[1][1].signal).toBe(signal);
 });
 it('creates configuration with POST, distinct from existing PUT updates',async()=>{
  const learning={readingLevel:2,readingMode:'ReadFirst' as const,topics:[]};
  await profiles.createLearning(10,learning);expect(fetcher.mock.calls[0][1].method).toBe('POST');expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(learning);
  const safety={maxStoryLength:1500,requiredApprovalMode:'AlwaysManual' as const,parentalGateEnabled:true,consentRecorded:true,categories:[]};
  await profiles.createSafety(10,safety);expect(fetcher.mock.calls[1][0]).toMatch(/\/SafetyPolicy\/10$/);expect(fetcher.mock.calls[1][1].method).toBe('POST');
 });
 it('does not create a payment while listing plans and preserves an uncertain failure',async()=>{
  await payments.plans();expect(fetcher).toHaveBeenCalledTimes(1);expect(fetcher.mock.calls[0][1].method).toBe('GET');
  fetcher.mockResolvedValueOnce(new Response(JSON.stringify({success:false,message:'try later',data:null}),{status:503}));
  const r=await payments.create(4);expect(r.success).toBe(false);expect(r.status).toBe(503);expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({planId:4});
  await payments.create(4,5);expect(JSON.parse(fetcher.mock.lastCall![1].body)).toEqual({planId:4,quantity:5});
 });
 it('keeps Story metadata and its parent-only CRUD route distinct from version authoring',async()=>{
  const body={title:'Truyen',content:'Noi dung',description:null,coverImageUrl:null,genre:null,moralLesson:null,ageBand:'6-8',language:'vi',isAiGenerated:false};
  await stories.create(body);await stories.update(7,body);
  expect(fetcher.mock.calls[0][0]).toMatch(/\/Story$/);expect(fetcher.mock.calls[0][1].method).toBe('POST');
  expect(fetcher.mock.calls[1][0]).toMatch(/\/Story\/7$/);expect(fetcher.mock.calls[1][1].method).toBe('PUT');
  expect(JSON.parse(fetcher.mock.calls[1][1].body).content).toBe(body.content);
 });
 it('treats auto-publish null as a successful unchanged state and pins cached evaluation',async()=>{
  expect((await generation.autoPublishCheck(7)).success).toBe(true);expect(fetcher.mock.calls[0][1].method).toBe('POST');
  await existingStoryService.evaluation(7,12);expect(fetcher.mock.calls[1][0]).toMatch(/\/stories\/7\/existing\/evaluation\?storyVersionId=12$/);
 });
 it('requests a scoped review view without changing moderation decisions',async()=>{
  const body={sourceTab:'roadmap_templates',storyId:null,storyVersionId:null,readingRoadmapId:8};await moderationService.grantReviewView(body);
  expect(fetcher.mock.calls[0][0]).toMatch(/\/ModerationQueue\/review-views$/);expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(body);
 });
});
// The checked-in manifest records both connected routes and known static-evidence gaps.
// A passing test means the audit is current, not that every endpoint is connected.
type AuditRow={method:string;route:string;disposition:string};
const auditSummary=(rows:AuditRow[])=>rows.map(({method,route,disposition})=>({method,route,disposition}))
 .sort((a,b)=>(a.method+' '+a.route).localeCompare(b.method+' '+b.route));
it('keeps the endpoint coverage manifest current, including unresolved connection gaps',()=>{
 const manifest=JSON.parse(readFileSync('docs/core-api-coverage.json','utf8')) as AuditRow[];
 expect(manifest.length).toBeGreaterThan(0);
 expect(new Set(manifest.map(r=>r.method+' '+r.route)).size).toBe(manifest.length);
 const exclusions=['SERVER_TO_SERVER','COMPATIBILITY_ALIAS','RETIRED_FRONTEND'];
 expect(manifest.every(r=>['CONNECTED_SOURCE','SERVICE_ONLY','MISSING',...exclusions].includes(r.disposition))).toBe(true);
 expect(manifest.filter(r=>r.disposition==='SERVER_TO_SERVER').map(r=>r.route)).toEqual(['/api/v1/Payment/webhook/sepay']);
 if(existsSync('../../AI_Storytelling_Backend/src/Core/StoryPlatform.Api/Controllers')){
  // --check remains the strict completion gate and fails while connection gaps remain.
  const output=execFileSync(process.execPath,['scripts/audit-core-api.mjs'],{encoding:'utf8',timeout:15000});
  const result=JSON.parse(output);
  const audit=JSON.parse(readFileSync('out/core-api-audit.json','utf8')) as AuditRow[];
  expect(auditSummary(audit)).toEqual(auditSummary(manifest));
  expect(result.total).toBe(manifest.length);
  expect(result.connected).toBe(manifest.filter(r=>r.disposition==='CONNECTED_SOURCE').length);
  expect(result.excluded).toBe(manifest.filter(r=>exclusions.includes(r.disposition)).length);
  const gaps=manifest.filter(r=>['MISSING','SERVICE_ONLY'].includes(r.disposition)).map(r=>r.method+' '+r.route).sort();
  expect([...result.missing].sort()).toEqual(gaps);
 }
// Chạy script audit (vài giây) nên cần thời gian dài hơn mặc định 5 giây khi cả bộ test chạy song song.
},30000);
