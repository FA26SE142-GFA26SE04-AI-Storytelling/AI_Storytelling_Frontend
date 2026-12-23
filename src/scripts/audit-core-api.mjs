/** Static route evidence; runtime behavior is verified separately. */
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { controllerInventory } from './controller-inventory.mjs';
const root = process.cwd();
const normalize = s => s.replace(/\?.*$/, '').replace(/\{[^}]*\}/g, '{}').replace(/\/+$/, '');
const controllerDir=path.resolve(root,'../../AI_Storytelling_Backend/src/Core/StoryPlatform.Api/Controllers');
const routes = fs.existsSync(controllerDir) ? controllerInventory(controllerDir)
 : JSON.parse(fs.readFileSync('docs/core-api-coverage.json','utf8')).map(({method,route,authorization,controller,action,controllerLine})=>({method,route,authorization,controller,action,controllerLine}));
const walkFiles = dir => fs.readdirSync(dir,{withFileTypes:true}).flatMap(d => d.isDirectory() ? walkFiles(path.join(dir,d.name)) : /\.tsx?$/.test(d.name) ? [path.join(dir,d.name)] : []);
const all = walkFiles(path.join(root,'app'));
const usages = all.map(p => ({p,text:fs.readFileSync(p,'utf8')}));
// Reuse caller scans across route variants without sharing mutable evidence arrays.
const callerCache = new Map();
function operationCallers(file, service, name) {
 const key = `${file}:${service}:${name}`;
 if (callerCache.has(key)) return [...callerCache.get(key)];
 const callers=[];
    if(service&&name)for(const u of usages){
     if(u.p===file)continue;
     if(!u.text.includes(service)&&!(/^(parent|creator)AssistanceService$/.test(service)&&u.text.includes('useAssistance(')&&u.text.includes(`h.api.${name}(`)))continue;
     const imports=[...u.text.matchAll(new RegExp(`\\b${service}(?:\\s+as\\s+(\\w+))?\\b`,'g'))];
     const aliases=new Set([service,...imports.map(m=>m[1]).filter(Boolean)]);
     for(const decl of u.text.matchAll(/const\s+(\w+)\s*=\s*([^;\n]+)/g))if([...aliases].some(a=>new RegExp(`\\b${a}\\b`).test(decl[2])))aliases.add(decl[1]);
     if([...aliases].some(alias=>new RegExp(`\\b${alias}\\s*\\.${name}\\b`).test(u.text)))callers.push(path.relative(root,u.p).replaceAll('\\','/'));
     if(/^(parent|creator)AssistanceService$/.test(service)&&u.text.includes('useAssistance(')&&u.text.includes(`h.api.${name}(`))callers.push(path.relative(root,u.p).replaceAll('\\','/'));
    }
 callerCache.set(key, callers);
 return [...callers];
}
const evidence=[];
for(const file of all.filter(p=>p.includes(`${path.sep}services${path.sep}`))) {
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
 const vars=new Map();
 const collect=n=>{if(ts.isVariableDeclaration(n)&&n.initializer)vars.set(n.name.getText(source),n.initializer);ts.forEachChild(n,collect);};collect(source);
 const combine=(a,b)=>a.flatMap(x=>b.map(y=>x+y)).slice(0,150);
 function values(n,env={},depth=0){
  if(!n||depth>12)return ['{}'];
  if(ts.isStringLiteralLike(n))return [n.text];
  if(ts.isParenthesizedExpression(n))return values(n.expression,env,depth+1);
  if(ts.isIdentifier(n)){
   if(n.text==='API_BASE_URL')return [''];
   if(env[n.text])return env[n.text];
   if(['artifact'].includes(n.text))return ['story','vocabulary','quiz'];
   if(n.text==='action')return ['dismiss','archive'];
   const v=vars.get(n.text);return v?values(v,env,depth+1):['{}'];
  }
  if(ts.isTemplateExpression(n)){let out=[n.head.text];for(const part of n.templateSpans)out=combine(combine(out,values(part.expression,env,depth+1)),[part.literal.text]);return out;}
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.PlusToken)return combine(values(n.left,env,depth+1),values(n.right,env,depth+1));
  if(ts.isConditionalExpression(n))return [...values(n.whenTrue,env,depth+1),...values(n.whenFalse,env,depth+1)];
  if(ts.isElementAccessExpression(n)){
   const v=vars.get(n.expression.getText(source));
   if(v&&ts.isObjectLiteralExpression(v)){const keys=ts.isIdentifier(n.argumentExpression)?env[n.argumentExpression.text]:undefined;return v.properties.filter(p=>!keys||keys.includes(p.name?.getText(source))).flatMap(p=>ts.isPropertyAssignment(p)?values(p.initializer,env,depth+1):[]);}
  }
  if(ts.isCallExpression(n)){
   if(/apiQuery|URLSearchParams/.test(n.expression.getText(source)))return [''];
   if(n.expression.getText(source)==='encodeURIComponent')return values(n.arguments[0],env,depth+1);
   const fn=vars.get(n.expression.getText(source));
   if(fn&&ts.isArrowFunction(fn)){const next={...env};fn.parameters.forEach((p,i)=>next[p.name.getText(source)]=values(n.arguments[i],env,depth+1));return values(fn.body,next,depth+1);}
  }
  return ['{}'];
 }
 function visit(n){
  if(ts.isCallExpression(n)&&/(?:^|\.)(apiRequest|send|request|call|fetch|authenticatedFetch)$/.test(n.expression.getText(source))){
   let owner=n.parent;while(owner&&!ts.isMethodDeclaration(owner)&&!ts.isPropertyAssignment(owner))owner=owner.parent;
   let container=owner?.parent?.parent;
   const service=container&&ts.isVariableDeclaration(container)?container.name.getText(source):null;
   const name=owner?.name?.getText(source);
   const args=n.arguments;
   let method='GET';
   for(const arg of args.slice(1)){if(ts.isStringLiteral(arg)&&/^(GET|POST|PUT|PATCH|DELETE)$/.test(arg.text))method=arg.text;
    if(ts.isObjectLiteralExpression(arg)){const prop=arg.properties.find(p=>p.name?.getText(source)==='method');if(prop&&ts.isPropertyAssignment(prop)&&ts.isStringLiteral(prop.initializer))method=prop.initializer.text;}}
   const env={};
   const fn=owner && ts.isPropertyAssignment(owner)?owner.initializer:owner;
   for(const param of fn?.parameters ?? []){const literals=[];const scan=n=>{if(ts.isLiteralTypeNode(n)&&ts.isStringLiteral(n.literal))literals.push(n.literal.text);ts.forEachChild(n,scan);};if(param.type)scan(param.type);if(literals.length)env[param.name.getText(source)]=literals;}
   if(fn?.parameters?.some(p=>p.name.getText(source)==='artifact'&&p.type?.getText(source).startsWith('Exclude')))env.artifact=['vocabulary','quiz'];
   let paths=values(args[0],env);
   const wrapper=vars.get(n.expression.getText(source));
   if(wrapper && ts.isArrowFunction(wrapper) && ts.isCallExpression(wrapper.body) && wrapper.body.expression.getText(source)==='apiRequest'){
    const next={...env};wrapper.parameters.forEach((p,i)=>next[p.name.getText(source)]=values(args[i],env));
    paths=values(wrapper.body.arguments[0],next);
   }
   for(let route of paths){
    if(route.startsWith('{}'))continue;
    route=route.replace(/([A-Za-z0-9_-])\{\}$/,'$1');
    if(!route.startsWith('/')||route.includes('//'))continue;
    if(!route.startsWith('/api/v1/'))route='/api/v1'+route;
    const key=method+' '+normalize(route);
    const callers=operationCallers(file,service,name);
    evidence.push({key,service,operation:name,file:path.relative(root,file).replaceAll('\\','/'),line:source.getLineAndCharacterOfPosition(n.getStart(source)).line+1,callers});
   }
  }
  ts.forEachChild(n,visit);
 }
 visit(source);
}
const report=routes.map(r=>({...r,evidence:evidence.filter(e=>e.key===r.method+' '+normalize(r.route))}));
// Follow the retained guardian facade to the actual feature that calls its operation.
for(const r of report)for(const e of r.evidence){
 const bridgeFile=usages.find(u=>u.p.endsWith(`${path.sep}services${path.sep}guardianService.ts`));
 if(!e.callers.includes('app/services/guardianService.ts')||!bridgeFile)continue;
 const ast=ts.createSourceFile(bridgeFile.p,bridgeFile.text,ts.ScriptTarget.Latest,true);
 const visit=n=>{
  if(ts.isCallExpression(n)&&n.expression.getText(ast)===`${e.service}.${e.operation}`){
   let owner=n.parent;while(owner&&!ts.isMethodDeclaration(owner)&&!ts.isPropertyAssignment(owner))owner=owner.parent;
   if(owner?.name)for(const u of usages.filter(u=>!u.p.includes(`${path.sep}services${path.sep}`)))if(new RegExp(`guardianService\\.${owner.name.getText(ast)}\\b`).test(u.text))e.callers.push(path.relative(root,u.p).replaceAll('\\','/'));
  }
  ts.forEachChild(n,visit);
 };visit(ast);
}
// Core still exposes these contracts after their authoring and reflection screens were removed.
const retiredFrontendRoutes = new Set([
 'PUT /api/v1/child/reading/sessions/{sessionId}/reflection/emotions',
 'POST /api/v1/child/reading/sessions/{sessionId}/reflection/note',
 ...[
  ['GET', ''], ['POST', '/generate'], ['PUT', '/items/{itemId}'],
  ['DELETE', '/items/{itemId}'], ['POST', '/items/{itemId}/regenerate'],
  ['POST', '/confirm'], ['POST', '/reopen'], ['POST', '/questions'],
  ['POST', '/questions/suggest'], ['GET', '/unanswered'], ['POST', '/facts/suggest'],
  ['POST', '/facts'], ['PUT', '/facts/{factId}'], ['POST', '/facts/{factId}/approve'],
  ['DELETE', '/facts/{factId}'],
 ].map(([method, suffix]) => `${method} /api/v1/stories/{storyId}/media/storytelling${suffix}`),
]);
for(const r of report){
 if(r.route.endsWith('/webhook/sepay'))r.disposition='SERVER_TO_SERVER';
 else if(r.route==='/api/v1/stories/{storyId}/artifacts/generate'){r.disposition='COMPATIBILITY_ALIAS';r.canonical='/api/v1/stories/{storyId}/review/artifacts/generate';}
 else if(r.evidence.some(e=>e.callers.some(c=>!c.startsWith('app/services/'))))r.disposition='CONNECTED_SOURCE';
 else if(retiredFrontendRoutes.has(r.method+' '+r.route))r.disposition='RETIRED_FRONTEND';
 else r.disposition=r.evidence.length?'SERVICE_ONLY':'MISSING';
}
const beKeys = new Set(report.map(r => r.method + ' ' + normalize(r.route)));
const frontendOnly = [...new Map(evidence.filter(e => !beKeys.has(e.key)).map(e => [e.key, e])).values()].map(e => ({ method: e.key.slice(0, e.key.indexOf(' ')), route: e.key.slice(e.key.indexOf(' ') + 1), service: e.service, operation: e.operation, file: e.file, line: e.line }));
fs.mkdirSync('out',{recursive:true});fs.writeFileSync('out/core-api-audit.json',JSON.stringify(report,null,2));
fs.writeFileSync('out/core-api-frontend-only.json', JSON.stringify(frontendOnly, null, 2));
if(process.argv.includes('--write'))fs.writeFileSync('docs/core-api-coverage.json',JSON.stringify(report,null,2)+'\n');
const missing=report.filter(r=>['MISSING','SERVICE_ONLY'].includes(r.disposition));
console.log(JSON.stringify({total:report.length,connected:report.filter(r=>r.disposition==='CONNECTED_SOURCE').length,excluded:report.filter(r=>['SERVER_TO_SERVER','COMPATIBILITY_ALIAS','RETIRED_FRONTEND'].includes(r.disposition)).length,missing:missing.map(r=>r.method+' '+r.route),frontendOnly:frontendOnly.map(r=>r.method+' '+r.route)},null,2));
if(process.argv.includes('--check')&&(missing.length||frontendOnly.length))process.exitCode=1;
