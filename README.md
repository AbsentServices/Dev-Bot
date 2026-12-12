# 🤖 Dev-Bot

An open-source, community-driven Discord bot built by developers, for developers.

## 💬 Discord Community
- Join our Discord server to chat with contributors, test commands, and get help:
- 👉 **[Join Discord](https://discord.gg/SD5AsvPrZW)**

## ✨ Features
- Modular command and event handler (`src/commands/` and `src/events/`)
- Local setup and slash-command deployment scripts (`npm run deploy` and `npm start`)
- Automated lint/syntax checks on pull requests and contributor tracking


## 🚀 Getting Started (Local Development)

1. **Fork & Clone the repository:**
```
git clone [https://github.com/YOUR-USERNAME/Dev-Bot.git](https://github.com/YOUR-USERNAME/Dev-Bot.git)
cd Dev-Bot
```

---

2. **Install dependencies:**

```npm install```




3. **Configure environment variables:**
* Copy .env.example to .env and fill in your credentials from the [Discord Developer Portal](https://discord.com/developers/applications):

```
DISCORD_TOKEN=your_bot_token_here
CLIENT_ID=your_application_client_id_here
GUILD_ID=your_test_server_id_here
```


4. **Deploy slash commands & run the bot:**

npm run deploy
npm start



## 🤝 How to Contribute

* We welcome pull requests! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) before contributing.
* Fork the repository and create a feature branch (`git checkout -b feature/my-command`).
* Add your command under `src/commands/` and test it locally (`npm run check`, `npm run lint`, and `npm start`).
* Commit your changes and open a Pull Request against `main`.

## 🌟 Contributors

Thanks to everyone who has contributed code to **Dev-Bot**

## 📄 License

Distributed under the MIT License. See `LICENSE` for more details.


* Changed `How to Contribute`, `Contributors`, and `License` from top-level `#` headings to `##` subheadings to match the rest of the document.
