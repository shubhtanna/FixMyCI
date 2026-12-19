const { Worker } = require("node:worker_threads");

test("runs a worker", async () => {
  const w = new Worker("require('node:worker_threads').parentPort.postMessage(42)", { eval: true });
  const msg = await new Promise((r) => w.once("message", r));
  await w.terminate();
  expect(msg).toBe(42);
});
