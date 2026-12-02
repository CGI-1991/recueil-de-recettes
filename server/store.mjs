import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { equal, importPlan, validateBundle } from './validation.mjs';

export function createStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ingredients (id TEXT PRIMARY KEY, content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, content TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pantry (ingredient_id TEXT PRIMARY KEY REFERENCES ingredients(id), status TEXT NOT NULL CHECK(status IN ('present','absent')), quantity REAL, unit TEXT, approximate INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS favorites (recipe_id TEXT PRIMARY KEY REFERENCES recipes(id));
    CREATE TABLE IF NOT EXISTS progress (context_id TEXT PRIMARY KEY, recipe_id TEXT NOT NULL REFERENCES recipes(id), content TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_json TEXT NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth_states (state_hash TEXT PRIMARY KEY, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL);
    INSERT OR IGNORE INTO metadata(key,value) VALUES ('catalogue_revision','0');
    PRAGMA user_version=1;`);

  const catalogue = () => ({ schema_version: 1, kind: 'recipe_bundle', ingredients: db.prepare('SELECT content FROM ingredients ORDER BY id').all().map(row => JSON.parse(row.content)), recipes: db.prepare('SELECT content FROM recipes ORDER BY id').all().map(row => JSON.parse(row.content)) });
  const revision = () => Number(db.prepare("SELECT value FROM metadata WHERE key='catalogue_revision'").get().value);
  const bump = () => db.prepare("UPDATE metadata SET value=CAST(value AS INTEGER)+1 WHERE key='catalogue_revision'").run();
  const transaction = fn => { db.exec('BEGIN IMMEDIATE'); try { const result = fn(); db.exec('COMMIT'); return result; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  function applyBundle(bundle, expectedRevision = null) {
    return transaction(() => {
      if (expectedRevision !== null && expectedRevision !== revision()) throw Object.assign(new Error('Le recueil a changé. Vérifie à nouveau cet import.'), { status: 409 });
      const current = catalogue(), plan = importPlan(current, bundle);
      if (!plan.valid) throw Object.assign(new Error('Cet import comporte des erreurs ou des conflits.'), { status: 409, details: plan });
      let changed = false;
      const ingredients = new Set(current.ingredients.map(i => i.id));
      for (const i of bundle.ingredients) if (!ingredients.has(i.id)) { db.prepare('INSERT INTO ingredients(id,content) VALUES (?,?)').run(i.id, JSON.stringify(i)); changed = true; }
      for (const item of plan.changes) if (item.action !== 'unchanged') {
        const recipe = bundle.recipes.find(r => r.id === item.id);
        db.prepare('INSERT INTO recipes(id,revision,content,updated_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,content=excluded.content,updated_at=excluded.updated_at').run(recipe.id, recipe.revision, JSON.stringify(recipe), new Date().toISOString()); changed = true;
      }
      if (changed) bump();
      return { ...plan, catalogue_revision: revision() };
    });
  }

  function seed(directory) {
    const files = readdirSync(directory).filter(name => name.endsWith('.recipe.json')).sort();
    for (const file of files) {
      const bundle = JSON.parse(readFileSync(`${directory}/${file}`, 'utf8'));
      const errors = validateBundle(bundle); if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
      const current = catalogue(), byId = new Map(current.ingredients.map(i => [i.id, i]));
      for (const i of bundle.ingredients) if (byId.has(i.id) && !equal(byId.get(i.id), i)) throw new Error(`${file}: définition contradictoire de ${i.id}`);
      // Only add previously unseen recipes. A deployment never silently overwrites an imported revision.
      const fresh = bundle.recipes.filter(r => !current.recipes.some(x => x.id === r.id));
      if (fresh.length) applyBundle({ ...bundle, recipes: fresh });
    }
  }

  const pantry = () => db.prepare('SELECT * FROM pantry ORDER BY ingredient_id').all().map(row => ({ ...row, approximate: !!row.approximate }));
  const favorites = () => db.prepare('SELECT recipe_id FROM favorites ORDER BY recipe_id').all().map(row => row.recipe_id);
  const progress = () => Object.fromEntries(db.prepare('SELECT context_id,content FROM progress').all().map(row => [row.context_id, JSON.parse(row.content)]));
  return { db, catalogue, revision, applyBundle, seed, pantry, favorites, progress, close: () => db.close() };
}
