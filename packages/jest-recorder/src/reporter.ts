// Writes Jest's results to CI_ONCE_RESULTS_FILE in the shape of `jest --json`.
//
// Why not `--json --outputFile`: `--json` turns on Jest's useStderr, and with `verbose` Jest's
// test console then writes to stderr instead of stdout. Tests that capture stdout (winston's
// std-mocks tests, for example) fail only under CI ONCE. A reporter observes results without
// changing how tests run; it is added next to Jest's `default` reporter.
import fs = require("node:fs");
import path = require("node:path");

interface Assertion {
  ancestorTitles?: string[];
  title?: string;
  status?: string;
  duration?: number | null;
}
interface FileResult {
  testFilePath: string;
  failureMessage?: string | null;
  numFailingTests?: number;
  testExecError?: unknown;
  perfStats?: { runtime?: number; start?: number; end?: number };
  testResults?: Assertion[];
}

class CiOnceResultsReporter {
  onRunComplete(_contexts: unknown, results: { testResults?: FileResult[] }): void {
    const out = process.env.CI_ONCE_RESULTS_FILE;
    if (!out) return;
    const testResults = (results.testResults ?? []).map((f) => ({
      name: f.testFilePath,
      status: (f.numFailingTests ?? 0) > 0 || f.testExecError ? "failed" : "passed",
      message: f.failureMessage ?? "",
      startTime: f.perfStats?.start,
      endTime: f.perfStats?.end,
      perfStats: { runtime: f.perfStats?.runtime },
      testExecError: f.testExecError ?? undefined,
      assertionResults: (f.testResults ?? []).map((a) => ({
        ancestorTitles: a.ancestorTitles ?? [],
        title: a.title ?? "",
        status: a.status,
        duration: a.duration ?? null,
      })),
    }));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify({ testResults }));
  }
}

export = CiOnceResultsReporter;
