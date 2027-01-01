import { Command, CommanderError } from 'commander';
import { runAdd } from './commands/add.js';
import { runAgentAdd, runAgentList, runAgentRemove, runAgentUsage } from './commands/agent.js';
import { runCheck } from './commands/check.js';
import { runClaim } from './commands/claim.js';
import { runDone } from './commands/done.js';
import { runHeartbeat } from './commands/heartbeat.js';
import { runInit } from './commands/init.js';
import { runList } from './commands/list.js';
import { runLog } from './commands/log.js';
import { runMove } from './commands/move.js';
import { runNext } from './commands/next.js';
import { runRelease } from './commands/release.js';
import { runShow } from './commands/show.js';
import { DEFAULT_SKILLS_DIR, runSkillInstall } from './commands/skill.js';
import { runValidate } from './commands/validate.js';
import { defaultAssetsDir, startViewServer } from './commands/view.js';
import { ExitCode, toCliError, usageError } from './errors.js';
import { createReporter, type Reporter, type Writable } from './reporter.js';
import { failureDiagnostics } from './transaction.js';

/** Placeholder version; replaced when the CLI is released. */
export const VERSION = '1.0.1';

export interface RunIo {
  stdout: Writable;
  stderr: Writable;
  env: Readonly<Record<string, string | undefined>>;
  cwd: string;
}

export interface ProgramContext {
  io: RunIo;
  reporter: Reporter;
}

export function createProgram(): Command {
  return new Command()
    .name('boardy')
    .description('Agent-safe command-line tool for Boardy board files')
    .version(VERSION, '-V, --version', 'print the boardy version')
    .option('--json', 'emit a single JSON document on stdout')
    .option('--file <path>', 'board file (default: BOARDY_FILE or the single *.board.md in cwd)')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)');
}

/** Registers `boardy view`; the action resolves when the server closes. */
function addViewCommand(program: Command, io: RunIo, reporter: Reporter): void {
  program
    .command('view')
    .description('serve a live preview of a board file on 127.0.0.1')
    .argument('[file]', 'board file (default: the single *.board.md in cwd)')
    .option('--port <n>', 'port to listen on (default: 4387, else a free port)')
    .option('--no-open', 'do not open the browser')
    .action(async (file: string | undefined, opts: { port?: string; open: boolean }) => {
      let port: number | undefined;
      if (opts.port !== undefined) {
        port = Number(opts.port);
        if (!Number.isInteger(port) || port < 0 || port > 65535) {
          throw usageError(`invalid port "${opts.port}"`);
        }
      }
      const globalFile = program.opts<{ file?: string }>().file;
      const view = await startViewServer({
        file: file ?? globalFile,
        port,
        open: opts.open,
        env: io.env,
        cwd: io.cwd,
        assetsDir: defaultAssetsDir(),
        onReveal: (location) => io.stdout.write(`${location}\n`),
      });
      reporter.success('view', { url: view.url }, view.url);
      const stop = () => void view.close();
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
      try {
        await new Promise<void>((done) => view.server.once('close', () => done()));
      } finally {
        process.off('SIGINT', stop);
        process.off('SIGTERM', stop);
      }
    });
}

function addReadCommands(program: Command, io: RunIo, reporter: Reporter): void {
  const fileOpt = () => program.opts<{ file?: string }>().file;
  program
    .command('list')
    .description('list tasks in file order')
    .option('--state <state>', 'filter by derived state (ready|blocked|claimed|stale|done|idle)')
    .option('--agent <id>', 'filter by agent')
    .option('--group <g>', 'filter by group')
    .action((opts: { state?: string; agent?: string; group?: string }) => {
      // `--agent` is also a global option, so commander may attach it to either command level.
      const agent = opts.agent ?? program.opts<{ agent?: string }>().agent;
      runList(fileOpt(), { ...opts, agent }, io, reporter);
    });
  program
    .command('next')
    .description('select the best ready task (priority, then file order)')
    .option('--claim', 'claim the selected task atomically')
    .option('--reclaim', 'also consider stale tasks')
    .option('--group <g>', 'restrict candidates to a group')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(
      async (opts: { claim?: boolean; reclaim?: boolean; group?: string; agent?: string }) => {
        const agent = opts.agent ?? program.opts<{ agent?: string }>().agent;
        await runNext({ ...opts, file: fileOpt(), agent }, io, reporter);
      },
    );
  program
    .command('show')
    .description('show one task')
    .argument('<id>', 'task id')
    .action((id: string) => runShow(id, fileOpt(), io, reporter));
}

function addBoardCommands(
  program: Command,
  io: RunIo,
  reporter: Reporter,
  outcome: { code: number },
): void {
  program
    .command('init')
    .description('create a minimal valid board (never overwrites)')
    .argument('[file]', 'board file to create (default: <slug-of-title>.board.md)')
    .option('--title <t>', 'board title')
    .action((file: string | undefined, opts: { title?: string }) => {
      runInit(file ?? program.opts<{ file?: string }>().file, opts, io, reporter);
    });
  program
    .command('validate')
    .description('print all diagnostics; exit 1 when any is an error')
    .action(() => {
      outcome.code = runValidate(program.opts<{ file?: string }>().file, io, reporter);
    });
}

/** Commands that change the board; each runs inside `withBoardTransaction`. */
function addMutatingCommands(program: Command, io: RunIo, reporter: Reporter): void {
  const globals = () => program.opts<{ file?: string; agent?: string }>();
  program
    .command('log')
    .description('append a Log entry by the calling agent')
    .argument('<id>', 'task id')
    .argument('<message>', 'single-line message (newlines become spaces)')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(async (id: string, message: string, opts: { agent?: string }) => {
      const agent = opts.agent ?? globals().agent;
      await runLog(id, message, { file: globals().file, agent }, io, reporter);
    });
}

/** `claim` and `heartbeat`: lease-based ownership of a task. */
function addLeaseCommands(program: Command, io: RunIo, reporter: Reporter): void {
  const globals = () => program.opts<{ file?: string; agent?: string }>();
  const run = (fn: typeof runClaim) => async (id: string, opts: { agent?: string }) =>
    fn(id, { file: globals().file, agent: opts.agent ?? globals().agent }, io, reporter);
  program
    .command('claim')
    .description('claim a task: move it to the active column and take a lease')
    .argument('<id>', 'task id')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(run(runClaim));
  program
    .command('heartbeat')
    .description('extend the lease of a task you own')
    .argument('<id>', 'task id')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(run(runHeartbeat));
}

/** `add` and `check`: task creation and acceptance ticking. */
function addTaskCommands(program: Command, io: RunIo, reporter: Reporter): void {
  const globals = () => program.opts<{ file?: string; agent?: string }>();
  program
    .command('add')
    .description('append a new task and print its id')
    .argument('<title>', 'task title (single line)')
    .option('--depends <ids>', 'comma-separated task ids this task depends on')
    .option('--group <g>', 'group name')
    .option('--priority <p>', 'priority (low, medium, high or urgent)')
    .option('--status <column>', 'column id (default: the first backlog column)')
    .option('--id <id>', 'explicit task id (default: generated)')
    .option('--prefix <P>', 'id prefix for the generated id (default: the board id_prefix)')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(async (title: string, opts: Record<string, string | undefined>) => {
      const agent = opts.agent ?? globals().agent;
      await runAdd(title, { ...opts, file: globals().file, agent }, io, reporter);
    });
  program
    .command('check')
    .description('toggle the n-th (1-based) acceptance item of a task')
    .argument('<id>', 'task id')
    .argument('<n>', 'acceptance item number, starting at 1')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(async (id: string, n: string, opts: { agent?: string }) => {
      const agent = opts.agent ?? globals().agent;
      await runCheck(id, n, { file: globals().file, agent }, io, reporter);
    });
}

/** `agent add|remove|list`: the board's agent registry. */
function addAgentCommands(program: Command, io: RunIo, reporter: Reporter): void {
  const globals = () => program.opts<{ file?: string; agent?: string }>();
  const agent = program.command('agent').description('manage the agent registry');
  agent
    .command('add')
    .description('register an agent (or replace its entry)')
    .argument('<id>', 'agent id')
    .option('--model <m>', 'model name')
    .option('--role <r>', 'role')
    .option('--name <n>', 'display name')
    .option('--agent <id>', 'acting agent id (default: BOARDY_AGENT)')
    .action(async (id: string, opts: Record<string, string | undefined>) => {
      await runAgentAdd(
        id,
        { ...opts, file: globals().file, agent: opts.agent ?? globals().agent },
        io,
        reporter,
      );
    });
  agent
    .command('usage')
    .description("add to (or --set) an agent's recorded token count")
    .argument('<id>', 'agent id')
    .argument('<tokens>', 'token count (non-negative integer)')
    .option('--set', 'replace the recorded count instead of adding')
    .option('--agent <id>', 'acting agent id (default: BOARDY_AGENT)')
    .allowUnknownOption()
    .action(async (id: string, tokens: string, opts: { set?: boolean; agent?: string }) => {
      await runAgentUsage(
        id,
        tokens,
        { ...opts, file: globals().file, agent: opts.agent ?? globals().agent },
        io,
        reporter,
      );
    });
  agent
    .command('remove')
    .description('remove an agent from the registry')
    .argument('<id>', 'agent id')
    .option('--force', 'remove even if tasks still reference the agent (tasks are untouched)')
    .option('--agent <id>', 'acting agent id (default: BOARDY_AGENT)')
    .action(async (id: string, opts: { force?: boolean; agent?: string }) => {
      await runAgentRemove(
        id,
        { ...opts, file: globals().file, agent: opts.agent ?? globals().agent },
        io,
        reporter,
      );
    });
  agent
    .command('list')
    .description('list registered agents')
    .action(() => runAgentList(globals().file, io, reporter));
}

/** `skill install`: the agent skill bundled with the CLI. */
function addSkillCommands(program: Command, io: RunIo, reporter: Reporter): void {
  const skill = program.command('skill').description('manage the Boardy agent skill');
  skill
    .command('install')
    .description('write the Boardy agent skill into this project')
    .option('--dir <path>', `skills directory (default: ${DEFAULT_SKILLS_DIR})`)
    .option('--force', 'replace an existing skill that differs')
    .action((opts: { dir?: string; force?: boolean }) => runSkillInstall(opts, io, reporter));
}

/** `move`, `release` and `done`: column changes of a task the caller owns (or nobody does). */
function addFlowCommands(program: Command, io: RunIo, reporter: Reporter): void {
  const globals = () => program.opts<{ file?: string; agent?: string }>();
  const base = (opts: { agent?: string }) => ({
    file: globals().file,
    agent: opts.agent ?? globals().agent,
  });
  program
    .command('move')
    .description('move a task to a column (WIP limit enforced unless --force)')
    .argument('<id>', 'task id')
    .argument('<column>', 'target column id')
    .option('--force', 'override the WIP limit')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(async (id: string, column: string, opts: { agent?: string; force?: boolean }) => {
      await runMove(id, column, { ...base(opts), force: opts.force }, io, reporter);
    });
  program
    .command('release')
    .description('clear agent and lease and return the task to the ready column')
    .argument('<id>', 'task id')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(async (id: string, opts: { agent?: string }) => {
      await runRelease(id, base(opts), io, reporter);
    });
  program
    .command('done')
    .description('complete a task, or with --review send it to review')
    .argument('<id>', 'task id')
    .option('--review', 'move to the review column instead (not gated on acceptance)')
    .option('--force', 'override the acceptance gate (recorded in the Log)')
    .option('--agent <id>', 'agent id (default: BOARDY_AGENT)')
    .action(async (id: string, opts: { agent?: string; review?: boolean; force?: boolean }) => {
      await runDone(id, { ...base(opts), review: opts.review, force: opts.force }, io, reporter);
    });
}

/** The program with every command registered. Commands report their exit code in `outcome`. */
export function buildProgram(io: RunIo, reporter: Reporter, outcome: { code: number }): Command {
  const program = createProgram();
  addViewCommand(program, io, reporter);
  addReadCommands(program, io, reporter);
  addBoardCommands(program, io, reporter, outcome);
  addMutatingCommands(program, io, reporter);
  addTaskCommands(program, io, reporter);
  addLeaseCommands(program, io, reporter);
  addFlowCommands(program, io, reporter);
  addAgentCommands(program, io, reporter);
  addSkillCommands(program, io, reporter);
  return program;
}

/** Runs the CLI and returns the process exit code. Never throws. */
export async function runCli(argv: readonly string[], io: RunIo): Promise<number> {
  const json = argv.includes('--json');
  const reporter = createReporter({ json, stdout: io.stdout, stderr: io.stderr });
  const outcome = { code: ExitCode.ok as number };
  const program = buildProgram(io, reporter, outcome);
  program.exitOverride();
  program.configureOutput({
    writeOut: (s) => io.stdout.write(s),
    writeErr: () => {},
    outputError: () => {},
  });
  program.allowExcessArguments(false);
  const command = argv.find((a, i) => i >= 2 && !a.startsWith('-')) ?? 'boardy';
  try {
    await program.parseAsync(argv as string[]);
    return outcome.code;
  } catch (err) {
    if (err instanceof CommanderError) {
      if (err.exitCode === 0) return ExitCode.ok;
      // Until subcommands exist, a stray positional is an unknown command.
      const message =
        err.code === 'commander.excessArguments'
          ? `unknown command '${command}'`
          : err.message.replace(/^error: /, '');
      reporter.failure(command, usageError(message));
      return ExitCode.usage;
    }
    const cliError = toCliError(err);
    reporter.failure(command, cliError, failureDiagnostics(err));
    return cliError.exitCode;
  }
}
