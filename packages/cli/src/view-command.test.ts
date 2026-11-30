import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

const start = vi.fn();
vi.mock('./commands/view.js', () => ({
  defaultAssetsDir: () => '/assets/',
  startViewServer: (o: unknown) => start(o),
}));

const { runCli } = await import('./program.js');

const sink = () => {
  const chunks: string[] = [];
  return { write: (s: string) => chunks.push(s), text: () => chunks.join('') };
};

async function run(args: string[]) {
  const stdout = sink();
  const stderr = sink();
  const pending = runCli(['node', 'boardy', ...args], { stdout, stderr, env: {}, cwd: '/w' });
  return { pending, stdout, stderr };
}

describe('boardy view', () => {
  it('prints the URL and resolves with 0 once the server closes', async () => {
    const server = new EventEmitter();
    start.mockResolvedValue({ url: 'http://127.0.0.1:1/', server });
    const { pending, stdout } = await run(['view', 'a.board.md', '--port', '5000', '--no-open']);
    await vi.waitFor(() => expect(stdout.text()).toBe('http://127.0.0.1:1/\n'));
    expect(start).toHaveBeenCalledWith(
      expect.objectContaining({ file: 'a.board.md', port: 5000, open: false, cwd: '/w' }),
    );
    server.emit('close');
    expect(await pending).toBe(0);
  });

  it('falls back to the global --file and defaults to opening', async () => {
    const server = new EventEmitter();
    start.mockResolvedValue({ url: 'http://127.0.0.1:2/', server });
    const { pending } = await run(['--file', 'g.board.md', 'view']);
    await vi.waitFor(() =>
      expect(start).toHaveBeenLastCalledWith(
        expect.objectContaining({ file: 'g.board.md', open: true, port: undefined }),
      ),
    );
    server.emit('close');
    await pending;
  });

  it('exits 2 on an invalid port', async () => {
    const { pending, stderr } = await run(['view', '--port', 'abc']);
    expect(await pending).toBe(2);
    expect(stderr.text()).toContain('invalid port');
  });
});
