// Runs the built boardy CLI in this process once a start barrier opens, so that several processes
// enter the CLI at the same moment. Usage (spawned with an IPC channel):
//   node barrier-run.mjs <cli.js> [boardy args...]
// Protocol: the child sends 'ready'; the parent answers { at: <epoch ms> } to all children at once;
// each child disconnects, busy-waits until `at`, then imports the CLI with its own argv.
// Plain JavaScript, so no loader slows or skews the start.

import { pathToFileURL } from 'node:url';

const [cliPath, ...args] = process.argv.slice(2);
if (!cliPath || !process.send) {
  process.stderr.write('usage: node barrier-run.mjs <cli.js> [args...] (with an IPC channel)\n');
  process.exit(2);
}

const at = await new Promise((resolve) => {
  process.once('message', (message) => resolve(message.at));
  process.send('ready');
});
process.disconnect();
while (Date.now() < at) {
  // Spin: a timer would add its own scheduling jitter.
}
process.argv = [process.argv[0], cliPath, ...args];
await import(pathToFileURL(cliPath).href);
