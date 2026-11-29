---
description: "Secret request tool: an agent asks the user for a secret, the value is stored in the Credentials Store, and only the reference name returns to the model."
kind: "package-reference"
---

# @konbone/dsh-credentials-tool

## Summary

`dsh-credentials-tool` lets an agent ask the user for a secret without ever
seeing the value. The agent calls the `request_secret` tool with a suggested
credential reference and a short description; a card takes over the composer
seat, the user types the secret into a masked field, and the value is written
straight to `ctx.credentials.set`. The tool result carries only the reference
name.

The card is the same composer takeover the question and approval surfaces use.
It follows the application language, handles an already configured reference
with an explicit **Overwrite** action, and queues concurrent requests per
session.

## Table of Contents

- [What the agent sees](#what-the-agent-sees)
- [What the user sees](#what-the-user-sees)
- [Install](#install)
- [Security model](#security-model)
- [Repository layout](#repository-layout)
- [Development](#development)
- [Further exploration](#further-exploration)

## What the agent sees

```jsonc
// request_secret arguments
{
  "name": "GITHUB_TOKEN",                                  // required, suggestion
  "description": "Needed to read the issue list."          // required, shown first in the card
}

// successful result
{ "ref": "GITHUB_TOKEN" }
```

- `name` must be a POSIX environment variable name (`^[A-Za-z_][A-Za-z0-9_]*$`).
  It is shown as the placeholder of the name field and can be edited by the user.
- `description` is one short sentence for the user, up to 300 characters. Empty
  descriptions are rejected before the card opens.
- The result carries only the stored reference. Never the value, its prefix, a
  masked preview, or the source layer.
- Failures are plain errors: invalid reference, not writable, no connected
  client, queue full, user cancelled, store failed. None of them quotes the
  secret.

## What the user sees

- A card in the composer with the agent's description, a name field whose
  placeholder is the suggestion, and a masked secret field with a show/hide eye.
- **Save** stores the value and closes the card. **Cancel**, `Esc`, or closing
  the card refuses the request and writes nothing.
- If the reference is already configured, the card shows its source and a masked
  preview, and the primary action reads **Overwrite**. The check runs when the
  card opens and whenever the name changes.
- A session queues up to 10 requests FIFO. Only the first card is open at a time;
  the strip shows "and N more" and the next request appears as soon as the
  previous one is saved or cancelled. Each tool call waits for its own answer.
- The card follows Settings → General → Language. Dictionaries ship for English,
  Chinese, and Russian, and switching language updates an open card without a
  reload.

## Install

Requirements: DSH `0.2.2-rc.5` and the Web client.

1. Build the bundles first (`npm install --omit=peer`, scope link, then
   `npm run build`); `lib/` is not tracked, so a fresh clone has none.
2. **Plugins → Add plugin** and point it at this directory, or run
   `plugin_manager` with `action: install_bundle` and this absolute path as the
   target.
3. Refresh the Web page. The Host half activates immediately; the browser needs
   the refresh to load `lib/client.js`.
4. Reloading or re-enabling the Host plugin ends the browser's watch stream. The
   client reopens it on its own within two seconds.

### Module resolution

`lib/index.js` imports packages shipped with DSH (`@deepseek-ai/dsh-tools`,
`@deepseek-ai/dsh-credentials`, `@deepseek-ai/dsh-typert-protocol`). A directory
linked from outside the profile resolves those imports from its own
`node_modules`, while the build tools (`typescript`, `tsdown`) are ordinary dev
dependencies. Install once, then point the scope at the running installation:

```sh
npm install --omit=peer
ln -sfn "$DSH_INSTALL_DIR/../.." node_modules/@deepseek-ai
```

`.npmrc` sets `omit=peer` so the install never duplicates Cordis or Typert.
Re-point the scope link after a DSH upgrade; it is ignored by Git.

## Security model

- The value crosses the browser → Host boundary once, inside
  `secretRequests.submit`, and is written with `ctx.credentials.set`.
- The Host validates the value (non-empty, at most 64 KiB) and verifies the write
  with `describe().configured`; it never returns or logs the value.
- The client keeps the value only in component state. Nothing is written to
  `localStorage`, `sessionStorage`, or IndexedDB, so a reload clears the fields.
- Masking is visual: the value is present in the DOM, so the card must not be
  rendered into screenshots or previews.
- The tool protects its own exchange with the model. It does not prevent an agent
  from obtaining a secret by other means, such as a shell that has the variable
  in its environment.

## Repository layout

| Path | Purpose |
|------|---------|
| `src/index.ts` | Host source: `request_secret` tool, `secretRequests` Remote service, per-session queue |
| `src/client/index.ts` | Browser source: Remote namespace mount, pending-request stream, composer card |
| `src/locales/index.ts` | Card copy for English, Chinese, and Russian, bundled into the client |
| `src/validation.ts` | Pure validators and limits shared by the tool and its tests |
| `src/types.ts` | Value-free wire vocabulary |
| `lib/index.js`, `lib/client.js` | Generated bundles served by DSH; ignored by Git and rebuilt before use |
| `tests/*.spec.ts` | `node:test` checks for the validators and the dictionaries |
| `tsconfig.json`, `tsdown.config.ts` | TypeScript and bundler configuration |
| `cordis.patch.yml` | Bundle patch inserting the Host row |
| `package.json` | Manifest with `dsh.bundle`, `dsh.client`, exports, and peers |
| `locale/*.json` | Plugin Manager title and description per locale |
| `icon.svg` | Plugin icon |
| `AGENTS.md` | Maintainer and agent notes for working in this repository |

## Development

```sh
npm run build                        # tsc to lib/types, tsdown to lib/index.js and lib/client.js
npm test                             # node:test over tests/*.spec.ts
npm run check                        # typecheck + tests
```

Edit `src/`, run the build, then refresh the page. See [AGENTS.md](AGENTS.md)
for the architecture, the wire contract, the change checklist, and the pitfalls
that cost time before.

## Further exploration

- `packages/credentials/credentials` — the credential seam and `CredentialRef`.
- `packages/credentials/credentials-local` — the file-backed store behind
  `~/.dsh/.credentials.yaml`.
- `packages/client/ui-approval` — the composer takeover and Remote waterfall this
  card's mechanics follow.
