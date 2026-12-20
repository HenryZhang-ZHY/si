import type { Pool, WatchlistEntry } from "../../domain/watchlist";
import { renameCode, withEntry, withoutCode, withoutCodes } from "../../domain/watchlist";
import type { PoolRepository, SummaryRepository } from "../ports";
import { resolveName } from "../../domain/symbol-name";

/** 股票池用例：所有读改写串行，避免并发刷新时丢更新。 */
export interface PoolUseCases {
  read(): Promise<Pool>;
  renameSymbol(code: string, name: string): Promise<Pool | null>;
  add(entries: readonly WatchlistEntry[]): Promise<Pool>;
  remove(code: string): Promise<Pool>;
  removeMany(codes: readonly string[]): Promise<Pool>;
  toggle(code: string): Promise<{ pool: Pool; added: boolean }>;
}

function createQueue() {
  let tail: Promise<void> = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(task, task);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

export function createPoolUseCases(deps: {
  repository: PoolRepository;
  summaries: SummaryRepository;
}): PoolUseCases {
  const enqueue = createQueue();

  return {
    read() {
      return enqueue(() => deps.repository.read());
    },

    renameSymbol(code, name) {
      if (name === "" || name === code) return Promise.resolve(null);
      return enqueue(async () => {
        const current = await deps.repository.read();
        const next = renameCode(current, code, name);
        if (next === null) return null;
        await deps.repository.write(next);
        return next;
      });
    },

    add(entries) {
      return enqueue(async () => {
        const current = await deps.repository.read();
        let next = current;
        for (const entry of entries) {
          const added = withEntry(next, entry);
          if (added !== null) next = added;
        }
        if (next !== current) await deps.repository.write(next);
        return next;
      });
    },

    remove(code) {
      return enqueue(async () => {
        const current = await deps.repository.read();
        const next = withoutCode(current, code);
        if (next === null) return current;
        await deps.repository.write(next);
        return next;
      });
    },

    removeMany(codes) {
      return enqueue(async () => {
        const current = await deps.repository.read();
        const next = withoutCodes(current, codes);
        if (next === null) return current;
        await deps.repository.write(next);
        return next;
      });
    },

    toggle(code) {
      return enqueue(async () => {
        const current = await deps.repository.read();
        if (current.some((item) => item.code === code)) {
          const next = withoutCode(current, code) ?? current;
          if (next !== current) await deps.repository.write(next);
          return { pool: next, added: false };
        }
        const summaries = await deps.summaries.readMany([code]);
        const name = resolveName({ code, cachedName: summaries[code]?.name });
        const next = withEntry(current, { code, name }) ?? current;
        await deps.repository.write(next);
        return { pool: next, added: true };
      });
    },
  };
}
