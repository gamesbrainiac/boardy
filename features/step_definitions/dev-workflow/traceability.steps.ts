import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

const traceCli = fileURLToPath(new URL('../../../tools/trace/src/cli.ts', import.meta.url));
const tsxLoader = import.meta.resolve('tsx');

const names = (table: DataTable): string[] => table.raw().map((row) => row[0] ?? '');

const scenarioBlocks = (scenarios: string[]): string =>
  scenarios.map((name) => `  Scenario: ${name}\n    Given a step\n`).join('\n');

let lastChange = '';

async function writeProposal(world: BoardyWorld, change: string): Promise<void> {
  await world.writeFile(
    `openspec/changes/${change}/proposal.md`,
    '## Why\n\nA sufficiently long reason so that the change validates correctly.\n\n## What Changes\n\n- Something\n',
  );
}

Given(
  'a main spec for capability {string} with scenarios:',
  async function (this: BoardyWorld, capability: string, table: DataTable) {
    const scenarios = names(table)
      .map((n) => `#### Scenario: ${n}\n- **WHEN** it runs\n- **THEN** it works\n`)
      .join('\n');
    await this.writeFile(
      `openspec/specs/${capability}/spec.md`,
      `# ${capability}\n\n## Purpose\n\nA purpose long enough to pass validation.\n\n## Requirements\n\n### Requirement: Main requirement\nThe system SHALL work.\n\n${scenarios}`,
    );
  },
);

Given(
  'an active change {string} adding to capability {string} the scenarios:',
  async function (this: BoardyWorld, change: string, capability: string, table: DataTable) {
    lastChange = change;
    await writeProposal(this, change);
    const scenarios = names(table)
      .map((n) => `#### Scenario: ${n}\n- **WHEN** it runs\n- **THEN** it works\n`)
      .join('\n');
    await this.writeFile(
      `openspec/changes/${change}/specs/${capability}/spec.md`,
      `## ADDED Requirements\n\n### Requirement: Added requirement\nThe system SHALL work.\n\n${scenarios}`,
    );
  },
);

Given(
  'a feature file {string} tagged {string} with scenarios:',
  async function (this: BoardyWorld, path: string, tag: string, table: DataTable) {
    await this.writeFile(
      path,
      `@${tag.replace(/^@/, '')}\nFeature: Fixture feature\n\n${scenarioBlocks(names(table))}`,
    );
  },
);

When('the traceability check runs', async function (this: BoardyWorld) {
  await this.createTmpDir();
  await this.runCommand(process.execPath, ['--import', tsxLoader, traceCli]);
});

async function runTrace(world: BoardyWorld, args: string[]): Promise<void> {
  await world.createTmpDir();
  await world.runCommand(process.execPath, ['--import', tsxLoader, traceCli, ...args]);
}

/** The arguments of a `pnpm trace …` command line; `<name>` stands for the active change. */
const traceArgs = (line: string): string[] =>
  line
    .replace(/^pnpm trace\s*/, '')
    .replace('<name>', lastChange)
    .split(' ')
    .filter((a) => a !== '');

When('the traceability check runs {string}', async function (this: BoardyWorld, line: string) {
  await runTrace(this, traceArgs(line));
});

When(
  'the traceability check runs {string} without {string}',
  async function (this: BoardyWorld, line: string, omitted: string) {
    const args = traceArgs(line);
    assert.ok(!args.includes(omitted), `${omitted} must be omitted`);
    await runTrace(this, args);
  },
);

When(
  'the traceability check runs with arguments {string}',
  async function (this: BoardyWorld, args: string) {
    await this.createTmpDir();
    await this.runCommand(process.execPath, ['--import', tsxLoader, traceCli, ...args.split(' ')]);
  },
);

const output = (world: BoardyWorld): string => {
  assert.ok(world.result, 'no command result captured');
  return world.result.stdout + world.result.stderr;
};

Then('it reports full coverage', function (this: BoardyWorld) {
  assert.match(output(this), /board-format: 2\/2 covered/);
  assert.match(output(this), /Traceability OK/);
});

Then('the traceability exit code is 0', function (this: BoardyWorld) {
  assert.equal(this.result?.exitCode, 0, output(this));
});

Then('the traceability exit code is non-zero', function (this: BoardyWorld) {
  assert.ok(this.result);
  assert.notEqual(this.result.exitCode, 0, output(this));
});

Then(
  'the traceability output lists {string} as untested',
  function (this: BoardyWorld, entry: string) {
    const out = output(this);
    const section = out.slice(out.indexOf('Untested spec scenarios:'));
    assert.ok(out.includes('Untested spec scenarios:'), out);
    assert.ok(section.includes(entry), out);
  },
);

Then(
  'the traceability output lists the orphan at {string}',
  function (this: BoardyWorld, location: string) {
    const out = output(this);
    assert.ok(out.includes('Orphaned Gherkin scenarios:'), out);
    assert.ok(out.includes(location), out);
  },
);

Then(
  'the traceability output reports {string} as pending',
  function (this: BoardyWorld, name: string) {
    const out = output(this);
    const section = out.slice(out.indexOf('Pending spec scenarios'));
    assert.ok(out.includes('Pending spec scenarios'), out);
    assert.ok(section.includes(name), out);
  },
);

Given(
  'a BDD result report with no passing result for {string}',
  async function (this: BoardyWorld, _name: string) {
    // A runner that pointed at the wrong directory reports success with zero scenarios.
    await this.writeFile('reports/bdd/cucumber-js.json', '[]');
  },
);

Then(
  'the traceability output lists {string} as not executed',
  function (this: BoardyWorld, entry: string) {
    const out = output(this);
    assert.ok(out.includes('Scenarios not executed:'), out);
    assert.ok(out.slice(out.indexOf('Scenarios not executed:')).includes(entry), out);
  },
);

Given(
  'a spec scenario {string} for capability {string} with the step {string}',
  async function (this: BoardyWorld, name: string, capability: string, step: string) {
    await this.writeFile(
      `openspec/specs/${capability}/spec.md`,
      `# ${capability}\n\n## Purpose\n\nA purpose long enough to pass validation.\n\n## Requirements\n\n### Requirement: Main requirement\nThe system SHALL work.\n\n#### Scenario: ${name}\n- **GIVEN** ${step}\n- **WHEN** it runs\n- **THEN** it works\n`,
    );
  },
);

Given(
  'a Gherkin scenario {string} for capability {string} using the text {string}',
  async function (this: BoardyWorld, name: string, capability: string, text: string) {
    await this.writeFile(
      `features/${capability}/fixture.feature`,
      `@${capability}\nFeature: Fixture feature\n\n  Scenario: ${name}\n    Given ${text}\n`,
    );
  },
);

Given(
  'a Gherkin scenario {string} for capability {string} using the text {string} and the waiver {string}',
  async function (
    this: BoardyWorld,
    name: string,
    capability: string,
    text: string,
    waiver: string,
  ) {
    await this.writeFile(
      `features/${capability}/fixture.feature`,
      `@${capability}\nFeature: Fixture feature\n\n  Scenario: ${name}\n    ${waiver}\n    Given ${text}\n`,
    );
  },
);

Then(
  'the traceability output reports {string} as a missing literal',
  function (this: BoardyWorld, literal: string) {
    const out = output(this);
    assert.ok(out.includes('Missing literals:'), out);
    assert.ok(out.slice(out.indexOf('Missing literals:')).includes(literal), out);
  },
);

Then(
  'the traceability output prints a drift warning naming {string}',
  function (this: BoardyWorld, literal: string) {
    const out = output(this);
    assert.ok(out.includes('Literal drift (warning):'), out);
    assert.ok(out.slice(out.indexOf('Literal drift (warning):')).includes(literal), out);
  },
);

Then(
  'the traceability output lists the waiver for {string}',
  function (this: BoardyWorld, literal: string) {
    const out = output(this);
    assert.ok(out.includes('Literal waivers:'), out);
    assert.ok(out.slice(out.indexOf('Literal waivers:')).includes(literal), out);
  },
);

Then('the traceability output reports a malformed waiver', function (this: BoardyWorld) {
  assert.ok(output(this).includes('Malformed literal waivers:'), output(this));
});
