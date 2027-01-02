import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { detectStack, formatDoctorReport, runDoctor } from './doctor.js';
import { runCli, type CliIo } from './init.js';

describe('CLI Doctor (doctor.ts)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  function createTempDir(): string {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'dev-config-js-doctor-test-'));
    tempDirs.push(dir);
    return dir;
  }

  function createMockIo(): { io: CliIo; stdoutMessages: string[]; stderrMessages: string[] } {
    const stdoutMessages: string[] = [];
    const stderrMessages: string[] = [];
    return {
      io: {
        stdout: (message: string) => stdoutMessages.push(message),
        stderr: (message: string) => stderrMessages.push(message),
      },
      stdoutMessages,
      stderrMessages,
    };
  }

  it('should detect stack from tsconfig.json extends', () => {
    const dir = createTempDir();
    expect(detectStack(dir)).toBeUndefined();

    writeFileSync(path.join(dir, 'tsconfig.json'), '{ invalid json', 'utf8');
    expect(detectStack(dir)).toBeUndefined();

    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ extends: './base.json' }));
    expect(detectStack(dir)).toBeUndefined();

    writeFileSync(
      path.join(dir, 'tsconfig.json'),
      JSON.stringify({ extends: '@djblackeagle/dev-config-js/tsconfig/app.json' }),
    );
    expect(detectStack(dir)).toBe('app');
  });

  it('should pass all checks for a complete library setup via runCli', () => {
    const dir = createTempDir();
    const { io, stdoutMessages } = createMockIo();

    writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify(
        {
          name: 'healthy-lib',
          type: 'module',
          engines: { node: '>=22.0.0' },
          devDependencies: {
            typescript: '^6.0.3',
            '@types/node': '^26.0.0',
          },
        },
        null,
        2,
      ),
      'utf8',
    );
    expect(runCli(['init', '--stack', 'library'], io, dir)).toBe(0);

    stdoutMessages.length = 0;
    expect(runCli(['doctor'], io, dir)).toBe(0);
    expect(stdoutMessages).toContain('Summary: 8 passed, 0 warnings, 0 failed');
  });

  it('should require jsdom for angular stack and flag missing requirements', () => {
    const dir = createTempDir();
    writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({
        name: 'angular-app',
        type: 'commonjs',
        engines: { node: '>=20.0.0' },
        devDependencies: {
          typescript: '^6.0.3',
        },
        scripts: {},
      }),
      'utf8',
    );

    const report = runDoctor({ cwd: dir, stack: 'angular' });
    expect(report.stack).toBe('angular');
    expect(report.failed).toBe(3);
    expect(report.checks.some((c) => c.name === 'package.json#type' && c.status === 'fail')).toBe(
      true,
    );
    expect(report.checks.some((c) => c.name === 'engines.node' && c.status === 'fail')).toBe(true);
    expect(
      report.checks.some(
        (c) =>
          c.name === 'required devDependencies' &&
          c.status === 'fail' &&
          c.message.includes('jsdom'),
      ),
    ).toBe(true);

    const formatted = formatDoctorReport(report);
    expect(formatted.some((line) => line.startsWith('[FAIL]'))).toBe(true);
    expect(formatted.some((line) => line.startsWith('[WARN]'))).toBe(true);
    expect(formatted.at(-1)).toBe(
      `Summary: ${String(report.passed)} passed, ${String(report.warned)} warnings, 3 failed`,
    );
  });

  it('should warn on missing/unparseable engines.node and fail when package.json is missing', () => {
    const emptyDir = createTempDir();
    const { io, stdoutMessages, stderrMessages } = createMockIo();

    expect(runCli(['doctor'], io, emptyDir)).toBe(1);
    expect(stdoutMessages.some((msg) => msg.includes('[FAIL] package.json:'))).toBe(true);

    // Unparseable engines.node
    const dir = createTempDir();
    writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({
        name: 'odd-engines',
        type: 'module',
        engines: { node: 'lts/*' },
      }),
      'utf8',
    );
    const oddReport = runDoctor({ cwd: dir });
    expect(oddReport.checks.some((c) => c.name === 'engines.node' && c.status === 'warn')).toBe(
      true,
    );

    // Invalid stack passed to doctor
    stderrMessages.length = 0;
    expect(runCli(['doctor', '--stack', 'react'], io, dir)).toBe(1);
    expect(stderrMessages[0]).toBe(
      'Invalid --stack. Expected one of: library, app, nestjs, angular.',
    );

    // Valid --stack flag passed to doctor
    stdoutMessages.length = 0;
    expect(runCli(['doctor', '--stack', 'app'], io, dir)).toBe(1);
    expect(stdoutMessages[0]).toBe('[PASS] stack: Using stack "app".');
  });
});
