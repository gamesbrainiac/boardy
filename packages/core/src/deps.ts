/**
 * Dependency integrity: duplicate task ids (BD030), unknown dependencies (BD031) and
 * dependency cycles (BD032). Cycle detection is iterative (no recursion limit) and
 * deterministic: each cycle is reported once, rotated to start at its lowest task in file
 * order, on that task's `depends` line.
 */

import { createDiagnostic, type Diagnostic } from './diagnostics.js';
import type { Task } from './tasks.js';

interface DependsField {
  line: number;
  column: number;
}

function dependsAt(task: Task): DependsField {
  const f = task.span.fields.find((x) => x.key === 'depends');
  return f
    ? { line: f.line + 1, column: f.valueColumn ?? 1 }
    : { line: task.span.heading + 1, column: 1 };
}

/**
 * Find dependency cycles among task indexes. `edges[i]` lists the indexes task i depends on.
 * Returns each cycle once as indexes starting at its lowest index, in discovery order.
 */
export function findCycles(edges: readonly (readonly number[])[]): number[][] {
  const state = new Uint8Array(edges.length); // 0 unvisited, 1 on stack, 2 done
  const seen = new Set<string>();
  const cycles: number[][] = [];
  for (let root = 0; root < edges.length; root++) {
    if (state[root] !== 0) continue;
    const path: number[] = [root];
    const next: number[] = [0];
    state[root] = 1;
    while (path.length > 0) {
      const node = path[path.length - 1] as number;
      const i = next[next.length - 1] as number;
      const out = edges[node] as readonly number[];
      if (i >= out.length) {
        state[node] = 2;
        path.pop();
        next.pop();
        continue;
      }
      next[next.length - 1] = i + 1;
      const to = out[i] as number;
      if (state[to] === 0) {
        state[to] = 1;
        path.push(to);
        next.push(0);
      } else if (state[to] === 1) {
        const cycle = path.slice(path.indexOf(to));
        const low = cycle.indexOf(Math.min(...cycle));
        const rotated = [...cycle.slice(low), ...cycle.slice(0, low)];
        const key = rotated.join(',');
        if (!seen.has(key)) {
          seen.add(key);
          cycles.push(rotated);
        }
      }
    }
  }
  return cycles;
}

/** BD030, BD031 and BD032 for a board's tasks (in file order). */
export function checkDependencies(tasks: readonly Task[]): Diagnostic[] {
  const out: Diagnostic[] = [];
  const first = new Map<string, number>();
  tasks.forEach((task, i) => {
    const prior = first.get(task.id);
    if (prior === undefined) {
      first.set(task.id, i);
      return;
    }
    const firstTask = tasks[prior] as Task;
    out.push(
      createDiagnostic(
        'BD030',
        { line: task.span.heading + 1, column: 1 },
        { id: task.id, first: String(firstTask.span.heading + 1) },
      ),
    );
  });

  const edges: number[][] = tasks.map(() => []);
  tasks.forEach((task, i) => {
    for (const dep of task.depends) {
      const target = first.get(dep);
      if (target === undefined) {
        out.push(createDiagnostic('BD031', dependsAt(task), { id: task.id, found: dep }));
      } else {
        (edges[i] as number[]).push(target);
      }
    }
  });

  for (const cycle of findCycles(edges)) {
    const names = [...cycle, cycle[0] as number].map((i) => (tasks[i] as Task).id);
    out.push(
      createDiagnostic('BD032', dependsAt(tasks[cycle[0] as number] as Task), {
        path: names.join(' → '),
      }),
    );
  }
  return out;
}
