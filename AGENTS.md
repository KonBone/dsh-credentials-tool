# AGENTS.md

Notes for maintainers and agents working on `@konbone/dsh-credentials-tool`.
Read this before changing the Host or Client half; most of it records behaviour
that is easy to break and hard to notice.

## What this repository is

One DSH bundle that implements the `request_secret` tool and its Web card. The
scope is deliberately small: collect one secret from the user, store it in the
Credentials Store, and return only the credential reference to the agent.

Target runtime: DSH `0.2.2-rc.5`, Web client. The bundle is a local,
unpublished package. It builds with `tsc` into `lib/types` and then `tsdown` into
`lib/index.js` and `lib/client.js`; `tests/*.spec.ts` run on `node:test`, and
behavioural verification is still a live run.

## Hard invariants

These are product requirements, not implementation details.

1. The secret value never appears in a tool argument, a tool result, a Remote
   frame, the transcript, the session log, telemetry, console output, an error
   message, or a URL.
2. The value crosses the browser → Host boundary exactly once, inside
   `secretRequests.submit`, and lands in `ctx.credentials.set`.
3. The client never persists the value or a draft in `localStorage`,
   `sessionStorage`, or IndexedDB.
4. The tool result contains only `{ ref }`; the agent learns the name, not the
   value.
5. Masking is visual. Never render the card into a screenshot, preview, or
   telemetry payload.

## Layout

| File | Role |
|------|------|
| `src/index.ts` | Host source (`apply`): tool registration, `SecretRequests` service, queue, validation |
| `src/client/index.ts` | Browser plugin source: mounts the Remote namespace, streams pending requests, renders the card |
| `src/locales/index.ts` | Card copy for English, Chinese, and Russian; one key union checked by the tests |
| `src/validation.ts` | Pure validators and limits, imported by the Host and the tests |
| `src/types.ts` | Value-free wire vocabulary |
| `lib/index.js`, `lib/client.js` | Generated bundles served by DSH; never edited by hand and ignored by Git |
| `lib/types/` | tsc output consumed by tsdown; also ignored |
| `tests/*.spec.ts` | `node:test` suites for validators and dictionaries |
| `tsconfig.json`, `tsdown.config.ts` | TypeScript and bundler configuration |
| `cordis.patch.yml` | Inserts one Host row named `credentials-tool` |
| `package.json` | `dsh.bundle.patch`, `dsh.client`, exports, `files`, scripts, peer dependencies |
| `locale/*.json` | Plugin Manager title and description per locale |
| `README.md` | User-facing documentation |
| `LICENSE` | MIT |

## Architecture

### Host

`src/index.ts` exports `apply(ctx)` with `inject: ['tools', 'credentials']`.

- `SecretRequests extends TypertRemoteService` is constructed inside `apply`.
  The constructor registers the service under the key `secretRequests`, which
  also becomes its wire namespace.
- `watch`, `submit`, and `cancel` are marked with the typert `@Remote` decorator.
  Plain JavaScript has no decorator syntax here, so `remoteMethod()` applies the
  decorator through a synthetic method context and the constructor runs the
  collected initializers. Keep that mechanism intact; the Gateway discovers the
  service through the resulting `typertRemote` binding.
- The tool is registered with `defineTool`. Its `output.schema` must match the
  returned object exactly (`{ ref }`), and `presentCall` supplies the generic
  transcript card.
- `isConcurrencySafe: () => true` is required for the queue to be reachable:
  without it the executor classifies the call as exclusive and starts the second
  request only after the first has settled.
- The per-session queue is a FIFO bounded by `MAX_QUEUED_PER_SESSION` (10).
  Exceeding it fails the new call instead of dropping existing requests.
- A request waits until `submit`, `cancel`, or the tool-call abort settles it.
  `submit` performs the write and the verification `describe`; the tool itself
  only maps the outcome to a result or an error.

### Client

`src/client/index.ts` is a `window.__ModuleLoader__.load({ id, factory })` module
whose factory returns `{ inject, apply }`. It imports the dictionaries from
`src/locales/index.ts`; tsdown bundles both into `lib/client.js`.

- `inject: ['remote', 'remote.credentials', 'uiSession', 'slots', 'locale']`.
  Declare a namespaced Remote service (for example `remote.credentials`) in
  `inject`; reading it off `ctx` otherwise throws "cannot get property ...
  without inject".
- The plugin mounts its own descriptors with `ctx.remote.$mount(contribution)`
  and then resolves its namespace with `ctx.get('remote.secretRequests', ...)`.
  Do **not** add `remote.secretRequests` to `inject`: the plugin provides that
  service itself, and injecting it would wait forever.
- `watch(signal)` streams value-free snapshots. The client keeps only the head of
  each session's queue published as a pending interaction
  (`ctx.uiSession.registerPendingInteraction(() => 3)`), so the composer shows one
  card at a time.
- The composer takeover is a `conversation.composer` slot registration with
  `priority: 2`, `locale: 'credentials-tool'`, and a `select` that matches
  `PendingSecretRequest`. Precedence across domains: approval `0`, question
  `1` (plan review `2`), secret request `3`.
- A card answer calls `submit` / `cancel` on the mounted namespace. When the head
  leaves the snapshot the next request is published and the form remounts with a
  new key, so no draft leaks between requests.
- The watch stream is reopened after two seconds if it ends. Re-enabling the Host
  plugin ends the stream; without the retry the page would report "no client"
  until a manual refresh.
- Locale copy lives in `src/locales/index.ts` with `en`, `zh`, and `ru`
  dictionaries, bundled into `lib/client.js`. The locale service requires both
  `en` and `zh` baselines; `tests/locales.spec.ts` keeps keys and placeholders in
  sync.

### Wire contract

```
watch(signal) -> { requests: [{ requestId, sessionId, name, description?,
                                configured, source?, masked? }] }
submit(requestId, ref, value) -> { ok: true, ref } | { ok: false, code, message }
cancel(requestId) -> { ok: true }
```

- `value` appears only in `submit`.
- Frames carry no value and no queue position; the Host order is the queue order.
- The client-side descriptors use handwritten strict codecs (`{ parse }`) because
  the browser module table does not expose a schema library. Result codecs are
  pass-through.

## Development workflow

### Install and reload

```sh
npm install --omit=peer
ln -sfn "$DSH_INSTALL_DIR/../.." node_modules/@deepseek-ai
```

The checkout imports shipped DSH packages, and a linked bundle resolves them
from its own `node_modules`; `typescript` and `tsdown` come from devDependencies.
`.npmrc` pins `omit=peer` so the install never materializes a second Cordis or
Typert copy. Re-point the scope link after a DSH upgrade; it is ignored by Git.

The same caveat applies to installing the plugin: the Web app loads
`lib/index.js`, which imports the Host's own `@deepseek-ai/*` packages, so the
scope link must exist before the bundle is toggled.

Run `npm run build` before installing or toggling: `lib/` is ignored by Git, so a
fresh clone has no bundle and the loader fails on a missing entry. Then install
the directory with **Plugins → Add plugin** or `plugin_manager`
(`action: install_bundle`, `target: <this directory>`). After editing:

- Host changes — edit `src/index.ts`, run `npm run build`, then toggle the
  bundle off and on (`set_bundle`) or restart DSH. DSH serves `lib/index.js`, so
  toggling without a rebuild runs the old code. `application: applied` is the
  signal, not a log line.
- Client changes — edit `src/client/index.ts` or `src/locales/index.ts`, run
  `npm run build`, then refresh the page. The plugin `apply` runs once per page
  load; a Host reload alone does not reload browser code.

### Verify a change

1. `npm run check` (typecheck and tests) and `npm run build`
   before reloading either half.
2. Reinstall/reload as above and confirm `application: applied`.
3. Call the tool from a session and exercise the change in the card.
4. Check the store keys without printing values:

   ```sh
   grep -o '^[A-Za-z_][A-Za-z0-9_]*:' ~/.dsh/.credentials.yaml
   ```

5. Check the session log for leaks:

   ```sh
   zstd -dc ~/.dsh/sessions/*/session-*/session.v4.jsonl.zstd \
     | grep -c 'request_secret'
   ```

   The tool call row must contain `{ name, description }`; the result row must
   contain only `{ ref }`. No Remote frame is logged.
6. Queue changes: emit two `request_secret` calls in one assistant step. They
   must overlap, the first card must show "and 1 more", and the second card must
   appear after the first is answered.

## Pitfalls that already cost time

- **Tool schema**: write `required: true` for required fields and omit the key
  for optional ones. `required: false` fails with
  `JsonSchemaError: ... required must be true when present`.
- **Generated bundles**: `lib/index.js` and `lib/client.js` come from
  `tsc` + `tsdown`. Editing them is lost on the next build; always rebuild before
  toggling or refreshing.
- **Local `CSS` constant**: `const CSS = [...]` in the client factory shadows the
  browser's `CSS` global for the whole factory scope, so reading
  `CSS.supports(...)` before the declaration throws "Cannot access 'CSS' before
  initialization". The styles constant is named `STYLES`; do not rename it back.
- **Mask rendering**: the secret field stays `type="text"` with
  `-webkit-text-security: disc`. Switching to `type="password"` on reveal makes
  the dots a different width from the text and shifts the content. Both inputs
  stay monospace so a mask cell and a character cell have the same width.
- **Nested client services**: property access on `ctx` requires `inject`; a
  namespace the plugin mounts itself must be read with `ctx.get(...)`.
- **Forwarded events**: `API_REMOTE_FORWARDED_EVENTS` in
  `@deepseek-ai/dsh-api-remotes` is static. An approval-style Remote waterfall
  would need a core change, so this bundle owns its Remote service instead. Do
  not "simplify" it back into the approval or question channel.
- **Locale registration**: the client locale service requires `en` and `zh`
  dictionaries; a missing baseline rejects the registration.
- **Queue**: the Host snapshot order is insertion order; do not sort it. The
  client must publish exactly one head per session, or stale head cards shadow
  the next request.
- **Duplicate applies**: several watchers on one page are harmless but wasteful;
  if you add page-level state, make it idempotent instead of relying on `apply`
  running once.

## Change checklist

- [ ] Secret never leaves the Client → Host `submit` path.
- [ ] Tool schema and result unchanged or updated in `README.md`.
- [ ] `npm run check` passes (typecheck and tests) and the bundles were rebuilt.
- [ ] Bundle applied; the card was exercised live.
- [ ] Queue, cancel, overwrite, and error paths still behave.
- [ ] Every locale in `src/locales/index.ts` has the same keys and the bundle
      was rebuilt.
- [ ] Git status contains no generated files (`node_modules`, logs, pasted images).
- [ ] No credentials or secret values were written to any repository file.
