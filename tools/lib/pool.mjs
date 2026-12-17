import os from 'node:os';
import { Worker } from 'node:worker_threads';

/**
 * 将任务分发给工作线程，按完成顺序回调结果。
 * 工作线程约定：收到 { id, task } 后回传 { id, result }。
 */
export function runPool(workerUrl, tasks, { workerData, onResult, threads = Math.max(2, os.availableParallelism() - 4) }) {
  return new Promise((resolve, reject) => {
    let next = 0;
    let done = 0;
    const workers = Array.from({ length: Math.min(threads, tasks.length) }, () => new Worker(workerUrl, { workerData }));
    const finish = () => Promise.all(workers.map((w) => w.terminate())).then(resolve, reject);
    const feed = (worker) => {
      if (next < tasks.length) worker.postMessage({ id: next, task: tasks[next++] });
    };
    for (const worker of workers) {
      worker.on('error', reject);
      worker.on('message', ({ id, result }) => {
        onResult(result, tasks[id], id);
        if (++done === tasks.length) finish();
        else feed(worker);
      });
      feed(worker);
    }
  });
}
