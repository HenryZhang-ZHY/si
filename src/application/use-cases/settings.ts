import type { Settings } from "../dto";
import type { HomeTab } from "../dto";
import type { SettingsRepository } from "../ports";
import { DEFAULT_MA_PERIODS, normalisePeriods, withPeriod, withoutPeriod } from "../../domain/ma-periods";

/** 设置用例：读、改、落盘；所有改动串行，避免并发读改写互相覆盖。 */
export interface SettingsUseCases {
  read(): Promise<Settings>;
  setPeriods(values: readonly number[]): Promise<Settings>;
  addPeriod(value: number): Promise<Settings>;
  removePeriod(value: number): Promise<Settings>;
  setCancelOnReclaim(value: boolean): Promise<Settings>;
  setHomeTab(tab: HomeTab): Promise<Settings>;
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

export function createSettingsUseCases(deps: { repository: SettingsRepository }): SettingsUseCases {
  const enqueue = createQueue();

  function update(mutate: (current: Settings) => Settings): Promise<Settings> {
    return enqueue(async () => {
      const next = mutate(await deps.repository.read());
      await deps.repository.write(next);
      return next;
    });
  }

  return {
    read() {
      return enqueue(() => deps.repository.read());
    },
    setPeriods(values) {
      const periods = normalisePeriods(values, DEFAULT_MA_PERIODS);
      return update((current) => ({ ...current, periods }));
    },
    addPeriod(value) {
      return update((current) => ({ ...current, periods: withPeriod(current.periods, value) }));
    },
    removePeriod(value) {
      return update((current) => ({ ...current, periods: withoutPeriod(current.periods, value) }));
    },
    setCancelOnReclaim(value) {
      return update((current) => ({ ...current, cancelOnReclaim: value }));
    },
    setHomeTab(tab) {
      return update((current) => ({ ...current, homeTab: tab }));
    },
  };
}
