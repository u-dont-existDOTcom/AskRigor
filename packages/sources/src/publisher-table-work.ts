/** One deterministic allowance shared by every table in a paper. */
export const TABLE_WORK_STEPS = 2_500_000;

export class TableWorkLimit extends Error {
  constructor(readonly detail = "document_work") {
    super(detail);
  }
}

export class TableWork {
  constructor(private remaining = TABLE_WORK_STEPS) {}

  step(units = 1): void {
    this.remaining -= units;
    if (this.remaining < 0) throw new TableWorkLimit();
  }

  *items<T>(values: Iterable<T>): Generator<T> {
    for (const value of values) {
      this.step();
      yield value;
    }
  }

  /** Array operations and sort comparators debit each callback, including callbacks inside another traversal. */
  visit<T, S extends T, A extends unknown[]>(fn: (value: T, ...args: A) => value is S): (value: T, ...args: A) => value is S;
  visit<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R;
  visit<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
    return (...args) => {
      this.step();
      return fn(...args);
    };
  }
}

/** Limits on what one document's tables may hold; past one, a table's status says the limit was reached. */
export const TABLE_LIMITS = Object.freeze({
  htmlCharacters: 1_048_576,
  htmlDepth: 128,
  htmlArticlesPerPage: 32,
  tablesPerDocument: 300,
  cellsPerTable: 20_000,
  cellsPerDocument: 200_000,
  rowsPerTable: 5_000,
  columnsPerTable: 500,
  span: 1_000,
  cellTextCharacters: 2_000,
  captionCharacters: 4_000,
  notesPerTable: 100,
});
