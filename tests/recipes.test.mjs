import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { validateBundle, importPlan } from '../shared/validation.mjs';
import { shoppingLines, amountText, bestMatch, matchContext, factorFor } from '../shared/recipes.mjs';

const directory = new URL('../recipes/',import.meta.url);
const bundles = await Promise.all((await readdir(directory)).filter(n=>n.endsWith('.recipe.json')).map(async name=>({name,bundle:JSON.parse(await readFile(new URL(name,directory),'utf8'))})));
const gnocchis = bundles.find(b=>b.name==='gnocchis.recipe.json').bundle;

test('les huit familles et leurs contextes respectent le même contrat',()=>{
  assert.equal(bundles.length,8);
  for(const {name,bundle} of bundles)assert.deepEqual(validateBundle(bundle),[],name);
});

test('les courses restent séparées de la préparation, à toutes les tailles proposées',()=>{
  for(const {bundle} of bundles)for(const recipe of bundle.recipes)for(const variant of recipe.variants)for(const method of variant.methods)for(const n of recipe.servings.choices){
    const lines=shoppingLines(bundle,recipe,method,n/recipe.servings.base);
    assert.equal(lines.length,method.ingredients.filter(a=>a.role==='main').length);
    assert(lines.every(l=>!/[\r\n]/.test(l)));
    assert(lines.every(l=>!l.includes('cuillère')&&!l.includes('c. à')));
    for(const a of method.ingredients.filter(a=>a.prep))assert(amountText(a,n/recipe.servings.base,{preparation:true}).includes(a.prep.unit));
  }
});

test('un rappel ne compte pas comme un nouvel ajout',()=>{
  const b=structuredClone(gnocchis),m=b.recipes[0].variants[0].methods[0];
  const recall=m.steps.flatMap(s=>s.ingredients).find(a=>a.reference);
  assert(recall);recall.reference=false;
  assert(validateBundle(b).some(e=>e.includes('fractions ajoutées')));
});

test('les quantités recalculées restent lisibles sans modifier les quantités stockées',()=>{
  const piece={quantity:1,unit:'piece'};
  assert.equal(amountText(piece,4/3,{preparation:true}),'1 ⅓ unités');
  assert.equal(amountText(piece,4/3),'2 unités');
  assert.equal(amountText({quantity:100,unit:'ml'},4/3,{preparation:true}),'133 ml');
  assert.equal(amountText({quantity:50,unit:'g',prep:{unit:'grande cuillère maison',divisor:50}},1/2,{preparation:true}),'½ grande cuillère maison');
  assert.equal(piece.quantity,1);
});

test('un conflit de révision et du HTML injecté sont refusés avant import',()=>{
  const b=structuredClone(gnocchis);b.recipes[0].summary='Modification';
  assert.equal(importPlan(gnocchis,b).valid,false);
  b.recipes[0].revision=2;b.recipes[0].previous_revision=1;
  assert.equal(importPlan(gnocchis,b).valid,true);
  b.recipes[0].summary='<script>alert(1)</script>';
  assert.equal(importPlan(gnocchis,b).valid,false);
});

test('la réserve distingue absence, quantité approximative et information manquante',()=>{
  const recipe=gnocchis.recipes[0],variant=recipe.variants[0],method=variant.methods.find(m=>m.id==='quick');
  const result=matchContext(recipe,variant,method,[{ingredient_id:'potiron',status:'present',quantity:600,unit:'g',approximate:true},{ingredient_id:'saucisse-italienne',status:'absent'}],['potiron','parmesan']);
  assert(result.present.includes('potiron'));assert(result.quantity_to_check.includes('potiron'));
  assert(result.missing.includes('saucisse-italienne'));assert(result.unknown.includes('parmesan'));
  assert(result.pantry_to_check.includes('sel'));
});

test('la sélection n’oblige pas à mélanger tous les ingrédients',()=>{
  const recipe=gnocchis.recipes[0];
  assert(bestMatch(recipe,[],['potiron','un-autre-ingredient']));
  assert.equal(bestMatch(recipe,[],['potiron'],{mustUse:['un-autre-ingredient']}),null);
});

test('les ancrages bouteille gardent les proportions dans les variantes réelles',()=>{
  const bundle=bundles.find(b=>b.name==='margarita.recipe.json').bundle;
  for(const recipe of bundle.recipes)for(const variant of recipe.variants)for(const method of variant.methods){
    const anchor=method.anchor_scaling;assert(anchor);
    const factor=factorFor(recipe,method,recipe.servings.base,{ingredient_id:anchor.ingredient_id,quantity:700});
    const tequila=method.ingredients.find(a=>a.ingredient_id===anchor.ingredient_id);
    assert(Math.abs(tequila.quantity*factor-700)<1e-8);
    assert(shoppingLines(bundle,recipe,method,factor).length>0);
  }
});
