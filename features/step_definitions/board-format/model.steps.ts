import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Then, When } from '@cucumber/cucumber';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { parse, toJSON } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

const coreDir = resolve(import.meta.dirname, '../../../packages/core');
const corpusDir = resolve(coreDir, 'corpus');

interface ModelState {
  documents: Map<string, string>;
  models: Map<string, unknown>;
}

const states = new WeakMap<BoardyWorld, ModelState>();

function stateOf(world: BoardyWorld): ModelState {
  let state = states.get(world);
  if (!state) {
    state = { documents: new Map(), models: new Map() };
    states.set(world, state);
  }
  return state;
}

When('each is parsed to the JSON model with derived states', async function (this: BoardyWorld) {
  const state = stateOf(this);
  const names = (await readdir(corpusDir)).filter((n) => n.endsWith('.board.md')).sort();
  assert.ok(names.length > 0, 'the corpus is empty');
  for (const name of names) {
    state.documents.set(name, await readFile(resolve(corpusDir, name), 'utf8'));
  }
  const now = new Date('2026-11-30T22:00:00Z');
  for (const [name, text] of state.documents) {
    state.models.set(name, toJSON(parse(text), { now }));
  }
});

Then(
  'every model validates against {string}',
  async function (this: BoardyWorld, schemaPath: string) {
    const schema = JSON.parse(
      await readFile(resolve(coreDir, schemaPath.replace(/^schema\//, 'schema/')), 'utf8'),
    ) as object;
    const validateModel = new Ajv2020({ strict: true, allErrors: true }).compile(schema);
    for (const [name, model] of stateOf(this).models) {
      const copy: unknown = JSON.parse(JSON.stringify(model));
      assert.ok(
        validateModel(copy),
        `${name} does not match ${schemaPath}: ${JSON.stringify(validateModel.errors)}`,
      );
    }
  },
);
