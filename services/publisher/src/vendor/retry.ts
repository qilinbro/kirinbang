/**
 * RetryWhile 移植自 AiToEarn `commont/utils.ts`（MIT）。
 */
export async function RetryWhile(
  callback: (count: number) => Promise<boolean | undefined>,
  max: number,
  interval: number = 1000,
): Promise<boolean> {
  let count = 0;
  let flag = true;
  while (true) {
    const isEnd = await callback(count);
    if (isEnd === true) break;
    if (count > max) {
      flag = false;
      break;
    }
    count++;
    await new Promise((r) => setTimeout(r, interval));
    console.log(`开始第 ${count} 次重试`);
  }
  return flag;
}
