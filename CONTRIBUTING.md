# Contributing

Thanks for helping to improve MultiMessageCopy. Every change comes in through a **pull request**.

## How it works

1. Fork this repository.
2. Create a branch, for example `feature/new-format` or `fix/shift-scroll`.
3. Set up [Vencord or Equicord](#development-setup), make your change and test it in Discord.
4. Open a pull request and describe:
   - **what** you changed and **why**
   - how to test it
   - whether you tested it on Vencord, Equicord or both
   - screenshots if something looks different
5. The change is reviewed and merged once everything fits.

For bigger ideas, please open an issue first.

## Rules

- **Vencord and Equicord.** Every change must keep working on Vencord Classic and Equicord Classic. There is one code base, not one version for each.
- **No comments in the code**, except the short header at the top of each file.
- **Use Discord's theme colors.** The plugin must look right in every theme, so no browser default controls such as `<select>`.
- **No new external services.** Messages must never leave the user's computer.
- **Keep exports complete.** A new format must include replies, forwards, stickers, attachments and edits.
- Leave the version number alone. It is raised with each release.

## Development setup

You need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22 or newer and pnpm. The `packageManager` line in the `package.json` of Vencord or Equicord names the pnpm version.

Vencord:

```bash
git clone https://github.com/Vendicated/Vencord
cd Vencord
```

Equicord:

```bash
git clone https://github.com/Equicord/Equicord
cd Equicord
```

Then, for both:

```bash
pnpm install --frozen-lockfile
```

Clone your fork **next to** the Vencord or Equicord folder, not into `src/userplugins`. The repository holds the installer, the scripts and the tests, and none of them belongs into a plugin folder. The Rust build of the installer alone can take several gigabytes, and Vencord and Equicord would look through all of it.

```bash
git clone https://github.com/tsx-awtns/MultiMessageCopy
cd MultiMessageCopy
node scripts/sync-package.mjs ../Equicord
```

`sync-package.mjs` writes exactly the plugin package into `src/userplugins/MultiMessageCopy` of that folder, with `package-manifest.json` and a marker file. Run it again after each change, then `pnpm build` in the Vencord or Equicord folder. It refuses to overwrite a folder that it did not make, and it never copies anything else. Use it for both Vencord and Equicord to check both platforms. Discord can only load one of them at a time.

The README explains how to [connect Discord](README.md#connect-discord). Discord Phoenix is not supported. Restart Discord after each build.

The tests need `esbuild` and `fflate` from a Vencord or Equicord folder with installed dependencies. They look for one next to the repository, in `../Equicord` or `../Vencord`. For another place, set `MMC_MOD_FOLDER`.

## How the plugin is built

| Place | What belongs there |
| --- | --- |
| `index.tsx` | Menus, buttons, start and stop |
| `native.ts` | Desktop helpers: update check, media, PDF, images, starting the updater |
| `src/client.ts` | The platform adapter: which app and client mod run, and which functions they offer |
| `src/nativeBridge.ts` | Typed access to the desktop helpers, `undefined` in the browser |
| `src/vencord.ts` | The only imports from Vencord, Equicord and Discord |
| `src/platform.ts` | The only code that reads Discord's data |
| `src/core` | Selection, history, copy formats, hidden names. No Discord and no interface. |
| `src/export` | Export formats, media, ZIP and image books |
| `src/ui` | Everything you see |
| `src/i18n` | Texts of the plugin. A new text needs all languages. |
| `privacy/` | The privacy documents. See [below](#privacy-documents). |
| `scripts/src` | Source of the PowerShell scripts |
| `tests` | Automated tests |

### One plugin for every platform

There is one codebase, one version and one release. The Discord desktop app, Vesktop, Equibop and the browser all build the same files. Never create a copy of the plugin for one platform.

| Platform | Client mod | Build command | Desktop helpers |
| --- | --- | --- | --- |
| Discord desktop app | Vencord, Equicord | `pnpm build` | yes |
| Vesktop | Vencord | `pnpm build` (`dist/vencordDesktop*`) | yes |
| Equibop | Equicord | `pnpm build` (`dist/equibop`) | yes |
| Browser | Vencord, Equicord | `pnpm buildWeb` | no |

- Equicord is based on Vencord and offers the same functions to this plugin. Import only what both have, and only in `src/vencord.ts`.
- Do not use functions that only one of them has, unless there is no other way. If you need one, explain why in the pull request, keep it in one place, give the other platform the same result, and test both.
- Do not ask for the platform in the rest of the code. Ask `getCapabilities()` in `src/client.ts` whether a function is available, and `getClient()` only for what is shown to the user.
- Decide by what is available, not by the name of the app. If a function is missing, turn off only that function and say why, with a text in all languages.
- Write "Vencord" and "Discord" in texts. The plugin shows "Equicord", "Vesktop" or "Equibop" there by itself where it fits.

### TypeScript

- Give functions and shared data clear types. Discord's raw data may be `any`, but it should stay in `src/platform.ts` and `src/core/normalize.ts`. Everything after that uses `ChatMessage` from `src/types.ts`.
- Discord's data differs between its API and the running app, for example for reactions. Handle both and test both.
- Prefer clear names and small functions, since there are no comments.

### Desktop helpers

`native.ts` has full access to the computer, and the rest of the plugin does not. So:

- Treat every argument as untrusted and check it.
- Return `{ ok: true, value }` or `{ ok: false, error }` instead of throwing.
- Only download from the hosts that are already allowed.
- Never run text that comes from a message.
- The plugin must still start in a browser, where `Native` does not exist. Check `getCapabilities()` before you offer a function that needs it.

### The installer

`installer/` is the Rust program `MultiMessageCopy-Setup.exe`. It needs the Rust toolchain (`cargo`), nothing else. Its engine is used by the window, the command line and the plugin; [installer/ARCHITECTURE.md](installer/ARCHITECTURE.md) explains the parts.

```bash
cd installer
cargo fmt
cargo clippy --all-targets
cargo test
cargo build --release
```

`cargo clippy` must report nothing. The same safety rules as for the scripts below apply. In addition:

- A change without `--silent` must open the window and wait for a yes.
- Child programs run with an argument list and without a window, never through a shell.
- `native.ts` only accepts the fixed installer actions and checks the installer against the release checksum before it starts it.

### The plugin package

Which files belong to the plugin is decided by the package rules in `scripts/definitions.json`: a short list of files in the main folder (`index.tsx`, `native.ts`, `styles.css`, `README.md`, `LICENSE`, `NOTICE`) and the folder `src` with `.ts`, `.tsx` and `.css` files only. Tests (`.test.`, `.spec.`), type declarations (`.d.ts`), hidden files and everything else stay out. The rules have a version, `manifestVersion`. Raise it only if old installers cannot read the new package.

`scripts/package.mjs` applies these rules for the release build, for `sync-package.mjs` and for the tests. `installer/src/package.rs` and `scripts/src/common.ps1` apply the same rules when they install. Each package has a `package-manifest.json` with every file and its SHA-256. Installing copies exactly those files into an empty plugin folder, and a release with any other file is refused. Never copy a folder of the repository by itself.

If a new kind of file must be part of the plugin, change the rules and the tests in `tests/repository.test.mjs` and `installer/src/package.rs` together.

### Privacy documents

`privacy/document.json` (version and date) and one file per language are the only source for the Privacy Policy in the plugin, the installer and `PRIVACY.md`. After a change, run this and commit the result:

```bash
node scripts/build-privacy.mjs
```

- The text must describe what the code really does. If you add a connection, a stored file or a new kind of data, change the documents in the same pull request.
- Raise the version if the meaning changes. A translation with an older `basedOn` is not shown; the plugin shows the English text with a note instead.
- A new language is a new file with the same structure. The build stops if a section is missing.
- No links to external fonts, scripts or pictures, and no HTML.

### Texts of the installer

`installer/languages/en.json` lists the English texts, and one file per language translates them. A new or changed text in `installer/src` needs an entry in every file; `cargo test` stops if one is missing or a placeholder does not match.

### Shared install rules

`scripts/definitions.json` also holds the runtime files, mod files, build files, mods, targets, apps, Discord channels and the private copies of Node.js and Git with their addresses and checksums. To use a newer Node.js or Git, change version, address, size and SHA-256 there and compare the checksum with the one the project publishes. The installer reads it at build time, and `scripts/build-scripts.mjs` writes it into the PowerShell scripts. Change install rules there, not in the code. It also holds test vectors for the installation IDs, which both sides must compute the same way.

### Setup, update and uninstall scripts

Users download each script on its own, so each one must be complete. The shared part is only written once:

- `scripts/definitions.json`: the install rules, shared with the installer
- `scripts/src/common.ps1`: targets, finding folders and apps, private tools, releases, pnpm, backup, build, rollback, Discord, Vesktop, Equibop and the browser steps
- `scripts/src/setup.ps1`, `update.ps1`, `uninstall.ps1`: the steps of each script
- `setup.ps1`, `update.ps1`, `uninstall.ps1` in the main folder are **generated**. Never edit them.

After a change, run this in the plugin folder and commit the result:

```bash
node scripts/build-scripts.mjs
```

The scripts must run in Windows PowerShell 5.1 and contain plain ASCII only. These rules protect users and must stay:

- Change nothing before the folder, the release and its checksum are checked.
- Back up first, and bring everything back if a step fails.
- Never inject without a clear yes, always name the classic Discord folder, and never touch Discord Phoenix. If something is unclear, stop.
- A target only changes and restarts its own app. The desktop target never touches Vesktop or Equibop, the app target never touches Discord, and the browser target changes no app at all.
- Change a Vesktop or Equibop setting only after a yes, with a backup, and only the one setting that names the folder.
- Browsers are never changed by a script. Show the steps instead.
- Never install or change software globally, and never use winget or administrator rights. A missing pnpm is loaded for one run only. Missing Node.js or Git become private copies in the MultiMessageCopy folder, after a yes.
- Show every planned step before the first change, and remove what a failed or cancelled setup had added.
- Never swap Vencord and Equicord in Discord without a clear yes.
- Never replace a plugin folder that is a Git repository.

## Tests

Run these in the Vencord or Equicord folder:

| Check | Vencord | Equicord |
| --- | --- | --- |
| Types | `pnpm test:ts` | `pnpm testTsc` |
| Build | `pnpm build` | `pnpm build` |

Run these in the repository (see [Development setup](#development-setup) for where it finds Vencord or Equicord):

```bash
node scripts/build-scripts.mjs --check
node scripts/build-privacy.mjs --check
node --test tests/*.test.mjs
```

| File | What it tests |
| --- | --- |
| `tests/plugin.test.mjs` | Reactions, all eleven export formats, copy formats, history, hidden names, image books, languages |
| `tests/client.test.mjs` | The platform adapter: Discord, Vesktop, Equibop, extension and userscript, and which functions each one offers |
| `tests/web.test.mjs` | The plugin as the browser build sees it: no desktop helpers, ten export formats as downloads, PDF turned off with a hint |
| `tests/native.test.mjs` | Update check, allowed downloads, which folder and app the updater gets, the fixed installer actions, the installer checksum and job files |
| `tests/updater.test.mjs` | The real PowerShell scripts with made-up Vencord, Equicord, Discord, Vesktop and Equibop folders and a local server: the three targets, a first setup without any tools, independent updates and restarts, shared folders, rollback, pnpm, checksums, Phoenix. Windows only. |
| `tests/updateState.test.mjs` | The loaded, installed and newest version, restart notes, failed and outside changes |
| `tests/privacy.test.mjs` | The privacy documents, both windows, deleting data, languages and the fallback, no connections |
| `tests/repository.test.mjs` | Generated scripts, versions, links, private paths, the shared install rules and IDs, the package rules, unknown files that must stay out, and a release check that fails on files that are not allowed |
| `installer`: `cargo test` | The installer engine: IDs, versions, release sources, checksums, unsafe archives, loader paths, arguments |

The tests never change your Discord, your settings or your source folders.

**Lint.** Vencord and Equicord leave `src/userplugins` out of `pnpm lint`. To check the plugin, remove the line `src/userplugins` from their `.gitignore` for a moment, run `pnpm lint`, and put it back. Ignore the rule about the file header, this project has its own.

**In Discord.** The tests cannot replace this. Try Shift+click, Copy and one export in a dark and a light theme. For changes to PDF or images, try those too. If your change affects one platform, try it there: the desktop app, Vesktop or Equibop, or the browser extension.

## What a pull request needs

**Every pull request**

- The type check, the build and all tests pass.
- It contains one topic and no unrelated changes.
- It says what you tested in Discord and on which platform. If you could only test one, say so.

**New functions**

- A test, and a line in the README if users can see it.
- Texts in all languages. Say which ones you are not sure about.
- Existing settings and exports keep working. New settings have a default that changes nothing for existing users.

**Fixes**

- Explain the cause, not only the symptom.
- Add a test that fails without your fix.

## Security and privacy

- Never commit tokens, API keys, real messages, names, user IDs or private folder paths. Use made-up people in tests and pictures.
- Never read or store Discord tokens.
- No tracking. The plugin only contacts Discord and GitHub. If that changes, the [privacy documents](#privacy-documents) must change too.
- Text from messages is untrusted. Escape it in every format.
- If you find a security problem, do not post the details in public. Open an issue that only asks for a private contact.

## Versions

Versions follow `major.minor.patch`: patch for fixes, minor for new functions, major for changes that break something. Only the maintainer raises the version, in `src/constants.ts`, `version.json` and `CHANGELOG.md`. `installer/Cargo.toml`, `installer/Cargo.lock` and `installer/assets/setup.manifest` have the same version. A test checks that they match.

For a release, the tag is the version, for example `6.3.0`, and points to the commit the files come from. Build the files with:

```bash
node scripts/build-release.mjs
```

This checks the versions, the generated scripts and the privacy documents, builds the installer without folder paths of your computer in it, builds the plugin package from the package rules, checks the finished zip against the allowlist and its manifest, and stops if anything else is in it. It also stops if any release file, or a file in the zip, contains a folder path of your computer, an e-mail address or a key. It writes `release/<version>/`: `MultiMessageCopy-Setup.exe`, `MultiMessageCopy.zip`, `setup.ps1`, `update.ps1`, `uninstall.ps1` and `SHA256SUMS.txt`. Upload all six. The installer, the scripts and the plugin check downloads against these checksums. Never point users to the **Source code** archives that GitHub adds; they are not a plugin package.

To check any zip against the rules:

```bash
node scripts/build-release.mjs --verify path/to/MultiMessageCopy.zip
```

## License of your contribution

By opening a pull request you agree that your contribution is published under the Apache License 2.0 of this project (see section 5 of the license).
