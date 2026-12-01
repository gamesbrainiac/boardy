/**
 * `@boardy/core`: the `.board.md` format. Browser-safe (no Node built-ins).
 *
 * - `parse(text)` builds a {@link Board} over a line-based CST and never throws.
 * - `serialize(board)` reproduces the source byte-for-byte for an unmodified board.
 */

export { type AgentInput, removeAgent, setAgent } from './agents.js';
export {
  type AgentInfo,
  type Board,
  COLUMN_KINDS,
  type Column,
  type ColumnKind,
  DEFAULT_COLUMNS,
  parse,
  serialize,
  type Task,
} from './board.js';
export type {
  Cst,
  FenceSpan,
  FieldLineSpan,
  FrontmatterSpan,
  HeadingLine,
  ListItemSpan,
  ListSectionSpan,
  SectionSpan,
  TaskSpan,
} from './cst.js';
export { type DerivedState, derive } from './derive.js';
export {
  DIAGNOSTICS,
  type Diagnostic,
  type DiagnosticCode,
  type DiagnosticDefinition,
  type Severity,
} from './diagnostics.js';
export { FORMAT_VERSION, type Frontmatter } from './frontmatter.js';
export {
  type BoardHistory,
  type HistoryEvent,
  type HistoryKind,
  history,
} from './history.js';
export {
  type AgentModel,
  type BoardMetaModel,
  type BoardModel,
  type ColumnModel,
  MODEL_VERSION,
  type TaskLinesModel,
  type TaskModel,
  toJSON,
} from './json.js';
export type { Line, LineEnding, LineRange } from './lines.js';
export {
  addTask,
  appendLog,
  CANONICAL_FIELD_ORDER,
  type LogEntryInput,
  MutationError,
  type MutationErrorCode,
  type NewTask,
  removeField,
  setField,
  toggleAcceptance,
} from './mutate.js';
export { validate } from './validate.js';
