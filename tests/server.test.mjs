import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApplication } from '../server/server.mjs';

async function running(options={}){
  const app=createApplication({databasePath:':memory:',publicUrl:'https://recueil.example',production:true,clientId:'test-client',clientSecret:'test-secret',...options});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${app.server.address().port}`;
  return {...app,origin,request:(path,opts={})=>fetch(origin+path,{redirect:'manual',...opts}),close:async()=>{app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));app.store.close();}};
}
const headers=cookie=>({'Content-Type':'application/json','X-Recueil-Request':'1',Origin:'https://recueil.example',...(cookie?{Cookie:cookie}:{})});
const cookieValue=(response,name)=>response.headers.getSetCookie().find(c=>c.startsWith(name+'='))?.split(';')[0];
async function login(app){
  const start=await app.request('/auth/github');assert.equal(start.status,302);
  const authorization=new URL(start.headers.get('location'));
  assert.equal(authorization.searchParams.get('scope'),'');assert.equal(authorization.searchParams.get('code_challenge_method'),'S256');
  const response=await app.request(`/auth/callback?state=${authorization.searchParams.get('state')}&code=test-code`,{headers:{Cookie:cookieValue(start,'recueil_oauth_state')}});
  assert.equal(response.status,302);
  const cookie=cookieValue(response,'recueil_session');assert(cookie);assert(response.headers.getSetCookie().some(c=>c.includes('; Secure')));
  return {cookie,state:authorization.searchParams.get('state')};
}
function githubProfile(id=219807781){return async(url,options)=>{
  if(url.endsWith('/access_token')){assert(options.body.get('code_verifier').length>=43);return Response.json({access_token:'transient-token'});}
  assert.equal(url,'https://api.github.com/user');assert.equal(options.headers.Authorization,'Bearer transient-token');
  return Response.json({id,login:'CGI-1991',name:'Corentin'});
};}

test('les recettes, la réserve et les exports sont privés ; le mode local ne contourne pas la production',async t=>{
  const app=await running({devAuth:true});t.after(()=>app.close());
  for(const path of ['/api/bootstrap','/api/export/catalogue','/api/export/pantry'])assert.equal((await app.request(path)).status,401);
  for(const path of ['/recipes/gnocchis.recipe.json','/data/recueil.sqlite','/server/server.mjs'])assert.equal((await app.request(path)).status,404);
  const session=await(await app.request('/api/session')).json();assert.equal(session.authenticated,false);assert.equal(session.localMode,false);
});

test('connexion GitHub avec état, PKCE et autorisation du seul propriétaire',async t=>{
  const app=await running({fetcher:githubProfile()});t.after(()=>app.close());
  assert.equal((await app.request('/auth/callback?state=bad&code=x')).status,400);
  const {cookie,state}=await login(app);
  const response=await app.request('/api/bootstrap',{headers:{Cookie:cookie}});assert.equal(response.status,200);
  const data=await response.json();assert.equal(data.catalogue.recipes.length,8);assert.equal(data.user.id,'219807781');assert.deepEqual(data.pantry,[]);
  const rows=app.store.db.prepare('SELECT * FROM sessions').all();assert.equal(rows.length,1);assert(!JSON.stringify(rows).includes('transient-token'));assert(!JSON.stringify(rows).includes(cookie.split('=')[1]));
  assert.equal((await app.request(`/auth/callback?state=${state}&code=x`,{headers:{Cookie:`recueil_oauth_state=${state}`}})).status,400);
});

test('un autre compte GitHub ne reçoit pas de session',async t=>{
  const app=await running({fetcher:githubProfile(12345)});t.after(()=>app.close());
  const start=await app.request('/auth/github'),state=new URL(start.headers.get('location')).searchParams.get('state');
  const response=await app.request(`/auth/callback?state=${state}&code=x`,{headers:{Cookie:cookieValue(start,'recueil_oauth_state')}});
  assert.equal(response.status,403);assert.equal(app.store.db.prepare('SELECT count(*) n FROM sessions').get().n,0);
});

test('les écritures nécessitent une requête de l’application et une origine autorisée',async t=>{
  const app=await running({fetcher:githubProfile()});t.after(()=>app.close());const {cookie}=await login(app);
  const payload=JSON.stringify({status:'present'});
  assert.equal((await app.request('/api/pantry/potiron',{method:'PUT',headers:{'Content-Type':'application/json',Cookie:cookie},body:payload})).status,403);
  assert.equal((await app.request('/api/pantry/potiron',{method:'PUT',headers:{...headers(cookie),Origin:'https://other.example'},body:payload})).status,403);
  assert.deepEqual(app.store.pantry(),[]);
});

test('réserve, favoris et progression survivent au redémarrage et à une mise à jour de recette',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'recueil-test-')),path=join(folder,'data.sqlite');t.after(()=>rm(folder,{recursive:true,force:true}));
  let app=await running({databasePath:path,fetcher:githubProfile()});let closed=false;t.after(async()=>{if(!closed)await app.close();});
  const {cookie}=await login(app);
  const send=(path,payload)=>app.request(path,{method:'PUT',headers:headers(cookie),body:JSON.stringify(payload)});
  assert.equal((await send('/api/pantry/potiron',{status:'present',quantity:600,unit:'g',approximate:true})).status,200);
  const recipe=app.store.catalogue().recipes.find(r=>r.id.includes('gnocchis'));assert(recipe);
  assert.equal((await send(`/api/favorites/${recipe.id}`,{favorite:true})).status,200);
  const variant=recipe.variants[0],method=variant.methods[0];
  assert.equal((await send('/api/progress',{recipe_id:recipe.id,variant:variant.id,method:method.id,step:1,done:[method.steps[0].id],servings:recipe.servings.base,checked_ingredients:['potiron']})).status,200);
  const incoming=JSON.parse(await readFile(new URL('../recipes/gnocchis.recipe.json',import.meta.url),'utf8'));
  incoming.recipes[0].revision=2;incoming.recipes[0].previous_revision=1;incoming.recipes[0].summary='Recette mise à jour.';
  const preview=await(await app.request('/api/import/preview',{method:'POST',headers:headers(cookie),body:JSON.stringify({bundle:incoming})})).json();assert(preview.valid);
  assert.equal((await app.request('/api/import',{method:'POST',headers:headers(cookie),body:JSON.stringify({bundle:incoming,catalogue_revision:preview.catalogue_revision-1})})).status,409);
  assert.equal(app.store.catalogue().recipes.find(r=>r.id===recipe.id).revision,1);
  assert.equal((await app.request('/api/import',{method:'POST',headers:headers(cookie),body:JSON.stringify({bundle:incoming,catalogue_revision:preview.catalogue_revision})})).status,200);
  await app.close();closed=true;
  app=await running({databasePath:path,fetcher:githubProfile()});closed=false;
  assert.equal(app.store.pantry()[0].quantity,600);assert(app.store.favorites().includes(recipe.id));assert.equal(app.store.catalogue().recipes.find(r=>r.id===recipe.id).revision,2);
  assert.deepEqual(app.store.progress()[`${recipe.id}/${variant.id}/${method.id}`].checked_ingredients,['potiron']);
  assert.equal((await app.request('/api/bootstrap',{headers:{Cookie:cookie}})).status,200);
});

test('un import identique ne crée ni doublon ni nouvelle révision du recueil',async t=>{
  const app=await running({fetcher:githubProfile()});t.after(()=>app.close());const {cookie}=await login(app),bundle=app.store.catalogue(),before=app.store.revision();
  const response=await app.request('/api/import',{method:'POST',headers:headers(cookie),body:JSON.stringify({bundle,catalogue_revision:before})});assert.equal(response.status,200);
  assert.equal(app.store.revision(),before);assert.equal(app.store.catalogue().recipes.length,8);
});

test('les quantités invalides sont refusées et la déconnexion révoque la session',async t=>{
  const app=await running({fetcher:githubProfile()});t.after(()=>app.close());const {cookie}=await login(app);
  const response=await app.request('/api/pantry/potiron',{method:'PUT',headers:headers(cookie),body:'{"status":"present","quantity":1e999,"unit":"g"}'});assert.equal(response.status,400);assert.deepEqual(app.store.pantry(),[]);
  const logout=await app.request('/api/logout',{method:'POST',headers:headers(cookie),body:'{}'});assert.equal(logout.status,200);
  assert.equal((await app.request('/api/bootstrap',{headers:{Cookie:cookie}})).status,401);
});
