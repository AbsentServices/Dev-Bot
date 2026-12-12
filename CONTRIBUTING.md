# Contributing to Dev-Bot

Thank you for helping build Dev-Bot! To keep the codebase clean and safe, please follow these guidelines.

## Adding a New Slash Command
1. Create a new file in `src/commands/` named after your command (e.g., `src/commands/userinfo.js`).
2. Use `src/commands/ping.js` as your template—every command must export `data` (a `SlashCommandBuilder`) and an `async execute(interaction)` function.
3. Run `npm run deploy` to register your command to your personal test server and verify it works.

## Pull Request Rules
* **One feature per PR:** Keep pull requests focused on a single command, bug fix, or improvement.
* **No secrets:** Never commit `.env` files, API keys, or bot tokens.
* **Clean dependencies:** Do not add new npm packages without discussing it in an Issue first.
* **Test before submitting:** Confirm `npm start` runs with zero console errors.