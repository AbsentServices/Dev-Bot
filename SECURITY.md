# Security Policy for Dev-Bot

## 🚨 Exposed Bot Tokens or Secrets
If you accidentally commit or spot a leaked **Discord Bot Token**, **Client Secret**, **API Key**, or `.env` file in the repository or a pull request:

1. **Do not post the token in public issues, pull requests, or chat channels.**
2. **Reset the token immediately** in the [Discord Developer Portal](https://discord.com/developers/applications) under your application's **Bot** tab -> **Reset Token**.
3. **Contact the maintainer privately** using one of the reporting channels below so any exposed commit or PR can be cleaned up or reverted.

---

## 🔒 Reporting a Vulnerability
Please **do not** report security vulnerabilities (such as command injection, privilege bypasses, or token exposure exploits) through public GitHub Issues.

Instead, report them privately:
* **GitHub Private Vulnerability Reporting:** Use the **Security** tab -> **Report a vulnerability** (if enabled on the repository).
* **Direct Message:** Send a direct message to `@AbsentPlays` on GitHub or Discord.

Include as much detail as possible so we can reproduce and fix the issue quickly:
* Affected file(s) or slash command(s)
* Steps to reproduce or proof of concept
* Potential impact on the bot or servers running Dev-Bot

---

## 🛡️ Supported Versions
Only the latest code on the `main` branch is actively maintained and receives security fixes.

| Version / Branch | Supported |
| :--- | :--- |
| `main` (latest) | ✅ Yes |
| Older commits / forks | ❌ No |