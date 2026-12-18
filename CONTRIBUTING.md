# Contributing

Thanks for helping to improve MultiMessageCopy. Every change comes in through a **pull request**.

## How it works

1. Fork this repository.
2. Create a branch, for example `feature/new-format` or `fix/shift-scroll`.
3. Put the files in `src/userplugins/MultiMessageCopy` of a Vencord source folder, make your change and test it in Discord.
4. Open a pull request and describe:
   - **what** you changed and **why**
   - how to test it
   - screenshots if something looks different
5. The change is reviewed and merged once everything fits.

For bigger ideas, please open an issue first.

## Rules

- **No comments in the code**, except the short header at the top of each file.
- **Use Discord's theme colors.** The plugin must look right in every theme, so no browser default controls such as `<select>`.
- **No new external services.** Messages must never leave the user's computer.
- **Keep exports complete.** A new format must include replies, forwards, stickers, attachments and edits.
- Leave the version number alone. It is raised with each release.

## Before you open the pull request

Run these in the Vencord folder:

```bash
pnpm test:ts
pnpm build --dev
```

Then try Shift+click, Copy and one export in a dark and a light theme.

## License of your contribution

By opening a pull request you agree that your contribution is published under the Apache License 2.0 of this project (see section 5 of the license).
