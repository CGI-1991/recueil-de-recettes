import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { visualTemplates, resolveVisual, validateVisual, visualLibrary } from '../shared/visuals.mjs';
import { renderVisual } from '../shared/visual-renderer.mjs';
import { validateBundle, importPlan } from '../shared/validation.mjs';
import { newState, command, mergePublished } from '../shared/local-state.mjs';

const oldCatalogue = JSON.parse(await readFile(new URL('../dist/catalogue.json', import.meta.url), 'utf8'));
const post = (state, path, body = {}) => command(state, path, { method: 'POST', body });
function incoming() {
  const b = structuredClone(oldCatalogue);
  b.schema_version = 2;
  b.recipes = [b.recipes[0]];
  b.recipes[0].id = 'couscous-visuel-test';
  b.recipes[0].title = 'Couscous aux légumes';
  b.recipes[0].visual = { template: 'couscous', palette: { food: '#123456', accent: '#654321' }, details: { protein: 'sausages', garnish: 'herbs' } };
  return b;
}
function importInto(state, bundle) {
  const preview = post(state, '/api/import/preview', { bundle }).value;
  assert(preview.valid, JSON.stringify(preview));
  return post(state, '/api/import', { bundle, catalogue_revision: preview.catalogue_revision });
}

test('la bibliothèque est complète, unique et tous ses modèles ont un rendu et un SVG publié', async () => {
  assert.equal(visualTemplates.length, 19);
  assert.equal(new Set(visualTemplates.map(m => m.id)).size, visualTemplates.length);
  const built = JSON.parse(await readFile(new URL('../dist/visual-library.json', import.meta.url), 'utf8'));
  assert.deepEqual(built, visualLibrary());
  for (const model of visualTemplates) {
    const recipe = { visual: { template: model.id } };
    assert.deepEqual(validateVisual(recipe.visual), []);
    const svg = renderVisual(recipe);
    assert(svg.startsWith('<svg ')); assert(svg.endsWith('</svg>'));
    assert(svg.includes('viewBox="0 0 640 360"'));
    assert(!svg.includes('undefined')); assert(!svg.includes('NaN')); assert(!svg.includes('<script'));
    assert.equal(await readFile(new URL(`../dist/assets/visuals/${model.id}.svg`, import.meta.url), 'utf8'), svg);
    for (const [detail, options] of Object.entries(model.details)) for (const value of options) {
      const variant = { visual: { template: model.id, details: { [detail]: value } } };
      assert.deepEqual(validateVisual(variant.visual), []);
      assert(renderVisual(variant).includes('data-visual-template='));
    }
  }
});

test('les anciens fichiers restent valides et les nouvelles typologies ont un repli adapté', () => {
  assert.deepEqual(validateBundle(oldCatalogue), []);
  assert.equal(resolveVisual({ id: 'repas', title: 'Couscous classique', category: 'savory' }).template, 'couscous');
  assert.equal(resolveVisual({ id: 'repas', title: 'Soupe de butternut', category: 'savory' }).template, 'soupe');
  for (const [category, expected] of [['savory','generic-cuisine'],['baking','generic-douceur'],['drink','generic-boisson']]) {
    assert.equal(resolveVisual({ id:'recette', title:'Une préparation nouvelle', category }).template, expected);
  }
});

test('le visuel est explicitement versionné sans changer la lecture du contrat 1', () => {
  const bundle = incoming();
  assert.deepEqual(validateBundle(bundle), []);
  bundle.schema_version = 1;
  assert(validateBundle(bundle).some(e => e.includes('schema_version: 2')));
  delete bundle.recipes[0].visual;
  assert.deepEqual(validateBundle(bundle), []);
  bundle.recipes[0].variants[0].visual = { enabled: false };
  assert(validateBundle(bundle).some(e => e.includes('schema_version: 2')));
});

test('le modèle, les couleurs et les détails viennent du JSON, avec surcharge de variante', () => {
  const recipe = incoming().recipes[0], svg = renderVisual(recipe);
  assert(svg.includes('#123456')); assert(svg.includes('#654321'));
  assert.equal(resolveVisual(recipe).details.protein, 'sausages');
  const withoutProtein = structuredClone(recipe); withoutProtein.visual.details.protein = 'none';
  assert.notEqual(renderVisual(withoutProtein), svg);
  const variant = { visual: { template: 'soupe', palette: { food: '#AABBCC' } } };
  assert.equal(resolveVisual(recipe, variant).template, 'soupe');
  assert(renderVisual(recipe, variant).includes('#AABBCC'));
  assert.equal(renderVisual({ visual: { enabled: false } }), '');
  assert.equal(renderVisual(recipe, { visual: { enabled: false } }), '');
  assert.equal(resolveVisual(recipe).palette.food, '#123456');
});

test('les imports ne peuvent fournir ni SVG, ni URL, ni CSS, ni option arbitraire', () => {
  const invalid = [
    {}, { template:'inconnu' }, { template:'constructor' }, { template:'../../secret' },
    { template:'couscous', palette:{ food:'red;position:fixed' } },
    { template:'couscous', palette:{ food:'url(https://example.test/x)' } },
    { template:'couscous', palette:{ food:'#fff' } },
    { template:'couscous', palette:{ outline:'#123456' } },
    { template:'couscous', details:{ protein:'script' } },
    { template:'soupe', details:{ protein:'sausages' } },
    { template:'couscous', svg:'<svg onload="alert(1)"></svg>' },
    { template:'couscous', details:JSON.parse('{"__proto__":"herbs"}') },
  ];
  for (const visual of invalid) {
    assert(validateVisual(visual).length, JSON.stringify(visual));
    const bundle = incoming(); bundle.recipes[0].visual = visual;
    assert(validateBundle(bundle).length, JSON.stringify(visual));
    assert.throws(() => renderVisual(bundle.recipes[0]));
    assert.equal(importPlan(oldCatalogue,bundle).valid, false);
  }
});

test('un import v2 élève le catalogue v1, se réimporte sans effet et survit aux sauvegardes', () => {
  const state = newState(oldCatalogue), bundle = incoming();
  const pantry = [{ingredient_id:'sel',status:'present',quantity:null,unit:null,approximate:true,updated_at:'2026-12-07T10:00:00Z'}];
  state.pantry = pantry;
  importInto(state,bundle);
  assert.equal(state.catalogue.schema_version,2);
  const version = state.state_version;
  assert.equal(importInto(state,bundle).changed,false);
  assert.equal(state.state_version,version);
  const exported = command(state,'/api/export/catalogue').value;
  assert.deepEqual(validateBundle(exported),[]);
  assert.deepEqual(exported.recipes.find(r=>r.id===bundle.recipes[0].id).visual,bundle.recipes[0].visual);
  const backup = post(state,'/api/backup/export').value, destination = newState(oldCatalogue);
  const preview = post(destination,'/api/backup/preview',{backup}).value;
  const restored = post(destination,'/api/backup/restore',{backup,state_version:preview.state_version});
  assert.deepEqual(destination.catalogue,state.catalogue); assert.deepEqual(destination.pantry,pantry);
  const undone = command(destination,'/api/backup/undo',{method:'POST'},restored.checkpoint);
  assert.equal(undone.state.catalogue.schema_version,1);
  assert.deepEqual(validateBundle(undone.state.catalogue),[]);
});

test('les sauvegardes et imports v1 restent utilisables après un import v2', () => {
  const state = newState(oldCatalogue), legacyBackup = post(state,'/api/backup/export').value;
  importInto(state,incoming());
  const legacy = structuredClone(oldCatalogue); legacy.recipes=[legacy.recipes[0]]; legacy.recipes[0].id='ancienne-recette-test';
  importInto(state,legacy);
  assert.equal(state.catalogue.schema_version,2); assert.deepEqual(validateBundle(state.catalogue),[]);
  const preview=post(state,'/api/backup/preview',{backup:legacyBackup}).value;
  post(state,'/api/backup/restore',{backup:legacyBackup,state_version:preview.state_version});
  assert.deepEqual(state.catalogue,oldCatalogue);
});

test('une mise à jour visuelle exige une révision et préserve la personnalisation locale', () => {
  const state=newState(oldCatalogue), bundle=incoming(); importInto(state,bundle);
  const changed=structuredClone(bundle); changed.recipes[0].visual.palette.food='#ABCDEF';
  assert.equal(importPlan(state.catalogue,changed).valid,false);
  changed.recipes[0].revision=2; changed.recipes[0].previous_revision=1;
  importInto(state,changed);
  const published=structuredClone(changed); published.recipes[0].revision=3; published.recipes[0].previous_revision=2; published.recipes[0].visual.palette.food='#010203';
  const result=mergePublished(state,published);
  assert.equal(result.state.catalogue.recipes.find(r=>r.id===changed.recipes[0].id).visual.palette.food,'#ABCDEF');
  assert(result.state.publication_notices.length);
  const merged=mergePublished(newState(oldCatalogue),bundle);
  assert.equal(merged.state.catalogue.schema_version,2); assert.deepEqual(validateBundle(merged.state.catalogue),[]);
});
