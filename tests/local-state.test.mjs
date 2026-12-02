import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { newState, mergePublished, command, readBackup } from '../shared/local-state.mjs';
import { validateBundle } from '../shared/validation.mjs';
import { assertSupportedSchema } from '../shared/schema-check.mjs';

const catalogue=JSON.parse(await readFile(new URL('../dist/catalogue.json',import.meta.url),'utf8'));
const sample=catalogue.recipes.find(r=>r.id==='gnocchis-potiron-parmesan-saucisse');
const put=(state,path,body)=>command(state,path,{method:'PUT',body});
const post=(state,path,body)=>command(state,path,{method:'POST',body});
function populated(){
  const state=newState(catalogue);
  put(state,'/api/pantry/potiron',{status:'present',quantity:700,unit:'g',approximate:true});
  put(state,`/api/favorites/${sample.id}`,{favorite:true});
  const variant=sample.variants[0],method=variant.methods.find(m=>m.id==='quick');
  put(state,'/api/progress',{recipe_id:sample.id,variant:variant.id,method:method.id,step:1,servings:3,done:[method.steps[0].id],checked_ingredients:['potiron']});
  return state;
}
function updatedBundle(revision=2){
  const recipe=structuredClone(sample);recipe.revision=revision;recipe.previous_revision=revision-1;recipe.summary=`Une nouvelle préparation ${revision}.`;
  return {schema_version:1,kind:'recipe_bundle',ingredients:catalogue.ingredients,recipes:[recipe]};
}

test('la sauvegarde complète restaure recettes, réserve, favoris et progression',()=>{
  const source=populated(),backup=post(source,'/api/backup/export').value;
  const serialized=JSON.parse(JSON.stringify(backup)),destination=newState(catalogue);
  const plan=post(destination,'/api/backup/preview',{backup:serialized}).value;
  post(destination,'/api/backup/restore',{backup:serialized,state_version:plan.state_version});
  for(const key of ['catalogue','pantry','favorites','progress'])assert.deepEqual(destination[key],source[key],key);
  assert.equal(backup.kind,'recueil_backup');assert.equal(source.metadata.changes_since_export,0);
});

test('une restauration dispose d’un point de retour complet',()=>{
  const state=populated(),backup=post(newState(catalogue),'/api/backup/export').value,prior=structuredClone(state);
  const restored=post(state,'/api/backup/restore',{backup,state_version:state.state_version});
  assert.equal(state.pantry.length,0);
  const undone=command(state,'/api/backup/undo',{method:'POST'},restored.checkpoint);
  assert.deepEqual(undone.state.pantry,prior.pantry);assert.deepEqual(undone.state.progress,prior.progress);assert(undone.clearCheckpoint);
  assert(undone.state.state_version>state.state_version);
});

test('une réserve ne devient ni suffisante ni consommée automatiquement',()=>{
  const state=populated();
  assert.equal(state.pantry[0].quantity,700);assert.equal(state.pantry[0].approximate,true);
  command(state,'/api/bootstrap');assert.equal(state.pantry[0].quantity,700);
  put(state,'/api/pantry/potiron',{status:'absent',quantity:700,unit:'g'});
  assert.equal(state.pantry[0].quantity,null);
});

test('un fichier incomplet, une référence inconnue et une quantité non finie sont refusés',()=>{
  const backup=post(populated(),'/api/backup/export').value;
  for(const breakIt of [b=>delete b.catalogue,b=>b.pantry[0].ingredient_id='inconnu',b=>b.pantry[0].quantity=Infinity,b=>b.favorites.push('intrus'),b=>b.progress['inconnu/v/quick']={},b=>b.catalogue.recipes[0].summary='<script>bad()</script>',b=>b.schema_version=100]){
    const invalid=structuredClone(backup);breakIt(invalid);assert.throws(()=>readBackup(invalid));
  }
});

test('les validations refusent aussi les champs structurels invalides avant leur utilisation',()=>{
  for(const breakIt of [b=>b.recipes[0].variants=null,b=>b.recipes[0].revision=1.5,b=>b.ingredients[0].kind='script',b=>b.recipes[0].servings.choices=[],b=>b.recipes[0].variants[0].methods[0].steps[0].instructions=[],b=>b.recipes[0].sources=[{label:'Lien',url:'javascript:alert(1)'}],b=>b.unexpected=true]){
    const invalid=structuredClone(catalogue);breakIt(invalid);assert(validateBundle(invalid).length);
  }
  assert.throws(()=>assertSupportedSchema({type:'string',unsupported:true}));
});

test('un import conserve les données personnelles et refuse une révision devenue ancienne',()=>{
  const state=populated(),incoming=updatedBundle(),household=structuredClone({pantry:state.pantry,favorites:state.favorites,progress:state.progress});
  const preview=post(state,'/api/import/preview',{bundle:incoming}).value;
  post(state,'/api/import',{bundle:incoming,catalogue_revision:preview.catalogue_revision});
  assert.deepEqual({pantry:state.pantry,favorites:state.favorites,progress:state.progress},household);
  assert.throws(()=>post(state,'/api/import',{bundle:incoming,catalogue_revision:preview.catalogue_revision}));
});

test('la réimportation identique est sans effet',()=>{
  const state=newState(catalogue),revision=state.catalogue_revision,version=state.state_version;
  const result=post(state,'/api/import',{bundle:catalogue,catalogue_revision:revision});
  assert.equal(result.changed,false);assert.equal(state.catalogue_revision,revision);assert.equal(state.state_version,version);
});

test('une sauvegarde préparée avant un changement de réserve doit être revérifiée',()=>{
  const state=populated(),backup=post(state,'/api/backup/export').value;
  const plan=post(state,'/api/backup/preview',{backup}).value;
  put(state,'/api/pantry/potiron',{status:'absent'});
  assert.throws(()=>post(state,'/api/backup/restore',{backup,state_version:plan.state_version}),/changé/);
  assert.equal(state.pantry[0].status,'absent');
});

test('les nouveautés publiées arrivent sans effacer la réserve et la progression',()=>{
  const state=populated(),updated=updatedBundle();
  const result=mergePublished(state,updated);
  assert(result.changed);assert.equal(result.state.catalogue.recipes.find(r=>r.id===sample.id).revision,2);
  assert.deepEqual(result.state.pantry,state.pantry);assert.deepEqual(result.state.progress,state.progress);
  assert.equal(mergePublished(result.state,updated).changed,false);
});

test('une version locale importée est conservée en cas de divergence avec GitHub',()=>{
  const state=populated(),local=updatedBundle();local.recipes[0].summary='Ma correction locale.';
  post(state,'/api/import',{bundle:local,catalogue_revision:state.catalogue_revision});
  const published=updatedBundle(3),result=mergePublished(state,published);
  assert.equal(result.state.catalogue.recipes.find(r=>r.id===sample.id).summary,'Ma correction locale.');
  assert.equal(result.state.publication_notices.length,1);
});

test('une mise à jour nettoie seulement les références de progression devenues invalides',()=>{
  const state=populated(),incoming=updatedBundle();
  const method=incoming.recipes[0].variants[0].methods.find(m=>m.id==='quick');method.steps[0].id='premiere-phase-renommee';
  // Keep the remaining recipe contract valid, including any parallel references.
  const old=sample.variants[0].methods.find(m=>m.id==='quick').steps[0].id;
  method.steps.forEach(s=>{if(s.parallel_with)s.parallel_with=s.parallel_with.map(id=>id===old?'premiere-phase-renommee':id);});
  post(state,'/api/import',{bundle:incoming,catalogue_revision:state.catalogue_revision});
  const progress=Object.values(state.progress)[0];assert.deepEqual(progress.done,[]);assert.deepEqual(progress.checked_ingredients,['potiron']);
  assert.doesNotThrow(()=>readBackup(post(state,'/api/backup/export').value));
});

test('l’export séparé de réserve peut être repris sans effacer les autres ingrédients',()=>{
  const state=populated(),items=[{ingredient_id:'parmesan',status:'present'}];
  const plan=post(state,'/api/pantry/preview',{items}).value;
  post(state,'/api/pantry/restore',{items,state_version:plan.state_version});
  assert.equal(state.pantry.length,2);assert.equal(state.pantry.find(p=>p.ingredient_id==='potiron').quantity,700);
});

test('les fichiers du site se résolvent sous un chemin de projet Pages',async()=>{
  const root=resolve(new URL('../dist/',import.meta.url).pathname),html=await readFile(`${root}/index.html`,'utf8');
  assert(!/(?:src|href)="\//.test(html));assert(!/https?:\/\//.test(html));
  const files=[];async function visit(directory){for(const name of await readdir(directory,{withFileTypes:true})){const path=resolve(directory,name.name);if(name.isDirectory())await visit(path);else if(path.endsWith('.mjs'))files.push(path);}}await visit(root);
  for(const file of files){const text=await readFile(file,'utf8');for(const match of text.matchAll(/^\s*import(?:[^'";]*from\s*)?['"]([^'"]+)['"]/gm)){assert(match[1].startsWith('.'),`${file}: import externe`);assert((await stat(resolve(dirname(file),match[1]))).isFile());}}
  const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));assert(!pkg.dependencies);assert(!pkg.devDependencies);
});
