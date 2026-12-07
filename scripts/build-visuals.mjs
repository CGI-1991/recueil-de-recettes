import { mkdir, writeFile } from 'node:fs/promises';
import { visualLibrary, visualTemplates } from '../shared/visuals.mjs';
import { renderVisual } from '../shared/visual-renderer.mjs';

/** Publish reusable SVG previews and the exact parameter registry with the static app. */
export async function buildVisuals(dist) {
  const directory = new URL('assets/visuals/', dist);
  await mkdir(directory, { recursive: true });
  for (const model of visualTemplates) {
    const recipe = { category: model.category, visual: { template: model.id } };
    await writeFile(new URL(`${model.id}.svg`, directory), renderVisual(recipe));
  }
  await writeFile(new URL('visual-library.json', dist), JSON.stringify(visualLibrary(), null, 2) + '\n');
}
