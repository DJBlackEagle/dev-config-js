# Agent Guidelines & Engineering Standards: @djblackeagle/dev-config-js

Binding engineering standards, architecture rules, and Git workflows for AI coding assistants working in this repo.

---

## 1. Tech Stack & Runtime

- **Runtime:** Node.js 26 (LTS) in a DevContainer (`22-26` supported; `engines.node >=22.0.0`)
- **Package Manager:** `pnpm` exclusively (never `npm` or `yarn`)
- **Module System:** Pure ESM (`"type": "module"`)
- **Language:** TypeScript 6 (`^6.0.3`, `<6.1.0` for `typescript-eslint` compatibility) with `strict`,
  `verbatimModuleSyntax`, and `exactOptionalPropertyTypes`
- **Target Stacks:** Shared Library (Node.js/Universal), NestJS, Angular
- **Tooling:** `vitest` (V8 coverage), ESLint 10 (Flat Config), `markdownlint-cli2`, Prettier, `husky`, `commitlint`,
  `lint-staged`

---

## 2. Project Structure & Tests

- **Source / Root Separation:** Exported presets live under `src/` (`src/<module>/`, compiled/copied to `dist/`). Root
  config files (`tsconfig*.json`, `eslint.config.js`, `.prettierrc.json`, `.markdownlint-cli2.jsonc`,
  `.lintstagedrc.js`, `commitlint.config.js`, `vitest.config.ts`) belong solely to this repo's self-dogfooding.
- **Co-located Specs:** Unit tests live alongside source files as `*.spec.ts`. Creating `*.test.ts` files in this repo
  is strictly prohibited.
- **Integration Tests:** End-to-end and smoke tests live under `tests/` (`package-exports.spec.ts`, `smoke.mjs`).
- **Build Isolation:** `tsconfig.build.json` excludes `*.spec.ts` and `tests/` from `dist/`. `**/*.test.ts` is kept in
  `exclude` (and in `src/cli/init.ts`'s build template) solely as a defensive safety net so accidental `*.test.ts` files
  are never emitted into `dist/`.

---

## 3. Commands & Scoped Verification

Run all commands via `pnpm` (see `package.json` `"scripts"` for exact definitions):

- **Checks:** `typecheck`, `lint` (`eslint` + `markdownlint-cli2`), `lint:fix`, `format`, `format:fix`
- **Tests:** `test` (all + V8 text coverage), `test:unit`, `test:coverage`, `test:watch`, `test:smoke` (after `build`)
- **Build & Packaging:** `build` (`tsc` + `build:assets:*`), `build:pack` (tarball to `.tmp/`), `verify:package`
  (`publint --strict` + `verify:types` via `attw`), `clean` (includes `clean:tmp`)

| Change Scope                     | Modified Files                                                         | Required Verification                                                                                                               | Skip                                  |
| :------------------------------- | :--------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------ |
| **Documentation & Config Data**  | `*.md`, `.editorconfig`, `.prettierrc.json`, `.gitignore`, `.vscode/*` | `pnpm format` + `pnpm lint`                                                                                                         | `typecheck`, all `test` suites        |
| **Preset Logic & Specs**         | `src/**/*.ts`, `src/**/*.json`, `src/**/*.jsonc`                       | `pnpm format` + `pnpm lint` + `pnpm typecheck` + `pnpm test:unit`                                                                   | Full `build` unless verifying `dist/` |
| **Dependencies & Build Tooling** | `package.json`, `pnpm-lock.yaml`, `tsconfig*.json`, `eslint.config.js` | Full suite: `pnpm format` + `pnpm lint` + `pnpm typecheck` + `pnpm test` + `pnpm build` + `pnpm verify:package` + `pnpm test:smoke` | —                                     |

---

## 4. TypeScript & Coding Standards

1. **Strict Type Safety:** No `any` (use `unknown` with type guards). Type assertions (`as`) are forbidden unless
   technically unavoidable and justified with JSDoc.
2. **ESM & Node Built-ins:** Standard ESM only. Always use the `node:` prefix (`node:path`, `node:url`). No CommonJS
   (`require`, `module.exports`, `__dirname` — use `import.meta.dirname`).
3. **Repository Language:** Write all code, comments, JSDoc, error messages, docs (`*.md`), issues, commits, and PRs in
   **English**.
4. **Grouped Exports (Revealing Module Pattern):** Declare symbols locally and end each file with a single
   `export { ... };` block (types prefixed with `type`). Use `export default` only where required by external tools.
5. **Public API:** `package.json` `"exports"` and `src/index.ts` define the public API; do not leak internal helpers.

---

## 5. Configuration Package Guidelines

1. **ESLint 10 Flat Config Only:** Use typed `ConfigArray` arrays. Avoid deprecated `tseslint.config(...)` and `.eslintrc`.
2. **Modular & Composable:** Keep presets separated (`base`, `library`, `nestjs`, `angular`, `vitest`, `prettier`).
3. **Zero Import Side Effects:** Importing any module must only construct and return config objects/arrays.
4. **Self-Dogfooding:** Root configs adopt exported presets or verify synchronization via co-located `*.spec.ts` specs.

---

## 6. Git, Issue & Pull Request Workflow

1. **Plan-First:** Present a concrete plan and wait for explicit approval before editing any files. Re-present and wait
   again if the plan changes during discussion.
2. **Issues First:** Create an English GitHub issue matching `.github/ISSUE_TEMPLATE/` and `.github/labels.yml` before
   implementation (via `github` MCP `issue_write` when available and approved, or manually).
3. **Branches:** Do not create a branch while merely planning/filing issues. When starting an approved issue, add
   `in-progress` (remove `needs-triage`), set the native planning status to `In progress` (via `update_issue_status`
   when `github` MCP is available), check `git status -sb` / `git fetch`, and check out the matching branch or create
   `<issue-number>-<slug>` from `origin/main`.
4. **Linear History:** `1 Issue = 1 Branch = 1 PR`. Never push directly to `main`. Rebase onto `main` (no merge
   commits). Integrate via **Squash and merge** with signed commits and passing `All status checks passed`.
5. **Commit Types & Local Signing:** Use English Conventional Commits (`commitlint.config.js`) with `Closes #<number>`.
   Match types to **published package impact** (`release-please-config.json`): use `feat:`, `fix:`, `perf:`, `revert:`,
   `refactor:`, or `docs:` only for `src/`, `package.json`, or user-facing package docs (`README.md`, API/JSDoc). Always
   use `ci:` or `chore:` for internal/CI/template/community files (`.github/*`, `AGENTS.md`, `CONTRIBUTING.md`,
   `SECURITY.md`, `CODE_OF_CONDUCT.md`) — including workflow fixes (`ci(workflows): fix ...`). Always commit locally
   via `git` so commits remain signed; never use GitHub MCP file-write APIs (`create_or_update_file`, `push_files`).
6. **Pull Requests:** Write PR titles (Conventional Commits) and descriptions in English per
   `.github/PULL_REQUEST_TEMPLATE.md`. Open PRs via `create_pull_request` after pushing and user approval.
7. **Handover & Approval:** After implementation and verification, output a ready-to-use **commit message** and
   **PR title + description**, then ask for explicit approval before running `git commit` or `git push`.

---

## 7. Extra Guardrails

- Target **100% test coverage** (at minimum meet thresholds in `vitest.config.ts`) when adding logic or branches.
- Keep `AGENTS.md` and `README.md` synchronized whenever architecture, scripts, or exported presets change.
- Never edit `CHANGELOG.md` manually (auto-generated by Release Please).
- Never modify build, ESLint, or Prettier configs without explicit user consultation.
- Never make unrequested file changes when asked only for a comparison, explanation, or recommendation.
- Never introduce legacy packages (`jest`, `@alanta/*`, `eslint-config-airbnb*`, `ts-node`, CommonJS-only tooling).
