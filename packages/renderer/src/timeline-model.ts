/** Pure timeline derivation: all valid log entries, newest first. No DOM, no Lit. */
import type { Board } from '@boardy/core';

export const TIMELINE_CAP = 500;

export interface TimelineEntry {
  taskId: string;
  agent: string;
  message: string;
  /** Raw timestamp text from the log line. */
  timestamp: string;
  /** UTC wall-clock time, `HH:MM:SS`. */
  time: string;
  relative: string;
}

export interface TimelineDay {
  /** UTC day, `YYYY-MM-DD`. */
  day: string;
  entries: TimelineEntry[];
}

export interface Timeline {
  days: TimelineDay[];
  /** Entries matching the filters, before the cap. */
  total: number;
  hasMore: boolean;
  /** All agents and groups on the board, sorted, for the filter controls. */
  agents: string[];
  groups: string[];
}

export interface TimelineFilter {
  agent?: string | undefined;
  group?: string | undefined;
}

/** Compact age: `30s ago`, `30m ago`, `5h ago`, `3d ago`. Future times clamp to `0s ago`. */
export function relativeTime(ms: number, now: Date): string {
  const s = Math.max(0, Math.floor((now.getTime() - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function toTimeline(
  board: Board,
  now: Date,
  filter: TimelineFilter = {},
  limit: number = TIMELINE_CAP,
): Timeline {
  const agents = new Set<string>();
  const groups = new Set<string>();
  const all: {
    ms: number;
    line: number;
    taskId: string;
    agent: string;
    message: string;
    timestamp: string;
  }[] = [];
  for (const task of board.tasks) {
    if (task.group !== undefined) groups.add(task.group);
    for (const e of task.log) {
      const ms = Date.parse(e.timestamp);
      if (Number.isNaN(ms)) continue;
      agents.add(e.agent);
      if (filter.agent !== undefined && e.agent !== filter.agent) continue;
      if (filter.group !== undefined && task.group !== filter.group) continue;
      all.push({
        ms,
        line: e.line,
        taskId: task.id,
        agent: e.agent,
        message: e.message,
        timestamp: e.timestamp,
      });
    }
  }
  all.sort((a, b) => b.ms - a.ms || a.line - b.line);
  const days: TimelineDay[] = [];
  for (const e of all.slice(0, limit)) {
    const iso = new Date(e.ms).toISOString();
    const day = iso.slice(0, 10);
    const entry: TimelineEntry = {
      taskId: e.taskId,
      agent: e.agent,
      message: e.message,
      timestamp: e.timestamp,
      time: iso.slice(11, 19),
      relative: relativeTime(e.ms, now),
    };
    const last = days[days.length - 1];
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return {
    days,
    total: all.length,
    hasMore: all.length > limit,
    agents: [...agents].sort(),
    groups: [...groups].sort(),
  };
}
