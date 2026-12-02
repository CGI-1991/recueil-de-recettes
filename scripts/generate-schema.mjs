import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { assertSupportedSchema } from '../shared/schema-check.mjs';
const root = new URL('../', import.meta.url);
await mkdir(new URL('generated/', root), { recursive: true });
const schema = JSON.parse(await readFile(new URL('schema/recipe-bundle.schema.json', root), 'utf8'));
assertSupportedSchema(schema);
await writeFile(new URL('generated/recipe-schema.mjs', root), `// Generated from the canonical recipe JSON Schema.\nexport default ${JSON.stringify(schema)};\n`);
