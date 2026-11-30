import { derive } from '@boardy/core';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { loadBoard, notFound } from './board-io.js';
import { summarize } from './task-view.js';

/** `boardy show <id>`: one task's fields, derived state, acceptance progress and log. */
export function runShow(id: string, file: string | undefined, io: RunIo, reporter: Reporter): void {
  const { board, now } = loadBoard(file, io);
  const task = board.tasks.find((t) => t.id === id);
  if (!task) throw notFound(`task ${id} not found`);
  const state = derive(board, now).get(task.id);
  const data = {
    task: {
      ...summarize(task, state),
      lease: task.lease ?? null,
      depends: [...task.depends],
      priority: task.priority ?? null,
      tags: [...task.tags],
      created: task.created ?? null,
      updated: task.updated ?? null,
      acceptance: {
        done: task.acceptanceProgress.done,
        total: task.acceptanceProgress.total,
        items: task.acceptance.map((a) => ({ text: a.text, checked: a.checked })),
      },
      log: task.log.map((l) => ({ timestamp: l.timestamp, agent: l.agent, message: l.message })),
    },
  };
  const t = data.task;
  const lines = [
    `${t.id} ${t.title}`,
    `state: ${t.state}`,
    `status: ${t.status ?? '-'}`,
    `agent: ${t.agent ?? '-'}`,
    `group: ${t.group ?? '-'}`,
    `lease: ${t.lease ?? '-'}`,
    `depends: ${t.depends.join(', ') || '-'}`,
    `priority: ${t.priority ?? '-'}`,
    `acceptance: ${t.acceptance.done}/${t.acceptance.total}`,
    ...t.acceptance.items.map((a) => `  [${a.checked ? 'x' : ' '}] ${a.text}`),
    ...(t.log.length
      ? ['log:', ...t.log.map((l) => `  ${l.timestamp} ${l.agent}: ${l.message}`)]
      : []),
  ];
  reporter.success('show', data, lines.join('\n'));
}
