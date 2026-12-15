/** The work's result, or `late` once the deadline passes; the work itself carries on. */
export async function withinDeadline<T>(work: Promise<T>, milliseconds: number, late: T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(late), milliseconds);
        timer.unref();
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}
