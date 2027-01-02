import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const DOCTOR_STACKS = ['library', 'app', 'nestjs', 'angular'] as const;

type DoctorStackType = (typeof DOCTOR_STACKS)[number];

type DoctorStatus = 'pass' | 'warn' | 'fail';

interface DoctorCheck {
  status: DoctorStatus;
  name: string;
  message: string;
}

interface DoctorOptions {
  cwd?: string;
  stack?: DoctorStackType;
}

interface DoctorReport {
  stack?: DoctorStackType;
  checks: DoctorCheck[];
  passed: number;
  warned: number;
  failed: number;
}

const CORE_CONFIG_FILES = [
  'tsconfig.json',
  'tsconfig.eslint.json',
  'eslint.config.js',
  'prettier.config.mjs',
  '.prettierignore',
  'commitlint.config.js',
  '.lintstagedrc.js',
  '.markdownlint-cli2.jsonc',
  '.editorconfig',
  '.husky/pre-commit',
  '.husky/commit-msg',
  'vitest.config.ts',
] as const;

const RECOMMENDED_CLI_DEPS = [
  'eslint',
  'prettier',
  'vitest',
  '@vitest/coverage-v8',
  'markdownlint-cli2',
  'lint-staged',
  '@commitlint/cli',
  'husky',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJsonObject(filePath: string): Record<string, unknown> | undefined {
  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch {
    return undefined;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }

  return isRecord(parsed) ? parsed : undefined;
}

function extractStringRecord(value: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!isRecord(value)) {
    return result;
  }

  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') {
      result[key] = entry;
    }
  }

  return result;
}

function isDoctorStackType(value: string): value is DoctorStackType {
  return (DOCTOR_STACKS as readonly string[]).includes(value);
}

function detectStack(cwd: string): DoctorStackType | undefined {
  const tsConfig = readJsonObject(path.join(cwd, 'tsconfig.json'));
  const extendsValue = tsConfig?.extends;
  if (typeof extendsValue !== 'string') {
    return undefined;
  }

  const prefix = '@djblackeagle/dev-config-js/tsconfig/';
  const suffix = '.json';
  if (!extendsValue.startsWith(prefix) || !extendsValue.endsWith(suffix)) {
    return undefined;
  }

  const candidate = extendsValue.slice(prefix.length, -suffix.length);
  return isDoctorStackType(candidate) ? candidate : undefined;
}

function checkEnginesNode(enginesNode: string | undefined): DoctorCheck {
  if (enginesNode === undefined) {
    return {
      status: 'warn',
      name: 'engines.node',
      message: 'Not set in package.json (recommended: ">=22.0.0").',
    };
  }

  const match = /\d+/.exec(enginesNode);
  if (match === null) {
    return {
      status: 'warn',
      name: 'engines.node',
      message: `Could not parse engines.node value "${enginesNode}" (recommended: ">=22.0.0").`,
    };
  }

  const major = Number.parseInt(match[0], 10);
  if (major < 22) {
    return {
      status: 'fail',
      name: 'engines.node',
      message: `engines.node "${enginesNode}" allows Node.js < 22 (required: ">=22.0.0").`,
    };
  }

  return {
    status: 'pass',
    name: 'engines.node',
    message: `engines.node is "${enginesNode}".`,
  };
}

function getExpectedConfigFiles(stack: DoctorStackType | undefined): string[] {
  const files: string[] = [...CORE_CONFIG_FILES];
  if (stack === 'library' || stack === 'app' || stack === 'nestjs') {
    files.splice(1, 0, 'tsconfig.build.json');
  }
  return files;
}

function isNodeStack(stack: DoctorStackType | undefined): boolean {
  return stack === 'library' || stack === 'app' || stack === 'nestjs';
}

function runDoctor(options: DoctorOptions = {}): DoctorReport {
  const cwd = options.cwd ?? process.cwd();
  const stack = options.stack ?? detectStack(cwd);
  const checks: DoctorCheck[] = [];

  if (stack !== undefined) {
    checks.push({
      status: 'pass',
      name: 'stack',
      message: `Using stack "${stack}".`,
    });
  } else {
    checks.push({
      status: 'warn',
      name: 'stack',
      message:
        'Could not detect stack from tsconfig.json. Pass --stack to run stack-specific checks.',
    });
  }

  const missingFiles = getExpectedConfigFiles(stack).filter(
    (relativePath) => !existsSync(path.join(cwd, relativePath)),
  );
  if (missingFiles.length === 0) {
    checks.push({
      status: 'pass',
      name: 'config files',
      message: 'All expected configuration files are present.',
    });
  } else {
    checks.push({
      status: 'warn',
      name: 'config files',
      message: `Missing: ${missingFiles.join(', ')}.`,
    });
  }

  const pkg = readJsonObject(path.join(cwd, 'package.json'));
  if (pkg === undefined) {
    checks.push({
      status: 'fail',
      name: 'package.json',
      message: 'package.json is missing or invalid JSON object.',
    });
  } else {
    checks.push({
      status: 'pass',
      name: 'package.json',
      message: 'Valid package.json found.',
    });

    if (pkg.type === 'module') {
      checks.push({
        status: 'pass',
        name: 'package.json#type',
        message: '"type" is set to "module".',
      });
    } else {
      checks.push({
        status: 'fail',
        name: 'package.json#type',
        message: 'Expected "type": "module" for ESM support.',
      });
    }

    const engines = isRecord(pkg.engines) ? pkg.engines : undefined;
    const enginesNode = typeof engines?.node === 'string' ? engines.node : undefined;
    checks.push(checkEnginesNode(enginesNode));

    const allDeps = {
      ...extractStringRecord(pkg.dependencies),
      ...extractStringRecord(pkg.devDependencies),
    };

    const requiredDeps: string[] = ['typescript'];
    if (isNodeStack(stack)) {
      requiredDeps.push('@types/node');
    } else if (stack === 'angular') {
      requiredDeps.push('jsdom');
    }

    const missingRequiredDeps = requiredDeps.filter((dep) => !(dep in allDeps));
    if (missingRequiredDeps.length === 0) {
      checks.push({
        status: 'pass',
        name: 'required devDependencies',
        message: `All required dependencies present (${requiredDeps.join(', ')}).`,
      });
    } else {
      checks.push({
        status: 'fail',
        name: 'required devDependencies',
        message: `Missing: ${missingRequiredDeps.join(', ')}.`,
      });
    }

    const missingRecommendedDeps = RECOMMENDED_CLI_DEPS.filter((dep) => !(dep in allDeps));
    if (missingRecommendedDeps.length === 0) {
      checks.push({
        status: 'pass',
        name: 'CLI devDependencies',
        message: 'All recommended direct CLI devDependencies are present.',
      });
    } else {
      checks.push({
        status: 'warn',
        name: 'CLI devDependencies',
        message: `Missing direct devDependencies (recommended under strict pnpm): ${missingRecommendedDeps.join(', ')}.`,
      });
    }

    const scripts = extractStringRecord(pkg.scripts);
    const expectedScripts = ['typecheck', 'lint', 'format', 'test'];
    if (isNodeStack(stack)) {
      expectedScripts.unshift('build');
    }
    const missingScripts = expectedScripts.filter((name) => !(name in scripts));
    if (missingScripts.length === 0) {
      checks.push({
        status: 'pass',
        name: 'scripts',
        message: `All standard scripts present (${expectedScripts.join(', ')}).`,
      });
    } else {
      checks.push({
        status: 'warn',
        name: 'scripts',
        message: `Missing standard scripts: ${missingScripts.join(', ')}.`,
      });
    }
  }

  let passed = 0;
  let warned = 0;
  let failed = 0;
  for (const check of checks) {
    if (check.status === 'pass') {
      passed += 1;
    } else if (check.status === 'warn') {
      warned += 1;
    } else {
      failed += 1;
    }
  }

  if (stack !== undefined) {
    return { stack, checks, passed, warned, failed };
  }
  return { checks, passed, warned, failed };
}

function formatDoctorReport(report: DoctorReport): string[] {
  const lines = report.checks.map(
    (check) => `[${check.status.toUpperCase()}] ${check.name}: ${check.message}`,
  );
  lines.push(
    `Summary: ${String(report.passed)} passed, ${String(report.warned)} warnings, ${String(report.failed)} failed`,
  );
  return lines;
}

export {
  detectStack,
  formatDoctorReport,
  runDoctor,
  type DoctorCheck,
  type DoctorOptions,
  type DoctorReport,
  type DoctorStatus,
};
