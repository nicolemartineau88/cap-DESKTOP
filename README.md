# Crypto Auto Publisher 🚀
### Enterprise Cryptocurrency Technical Analysis Auto-Generator & Blockchain Publisher

Crypto Auto Publisher is a professional-grade Windows desktop application designed to automate the end-to-end pipeline of market data aggregation, multi-provider AI analysis generation, and high-fidelity publishing to Web3 blockchains (Hive/Blurt) and object storages (Supabase). 

---

## 📋 Table of Contents
1. [Installation Guide](#-installation-guide)
2. [User Guide & Core Workflows](#-user-guide--core-workflows)
3. [Configuration Guide](#%EF%B8%8F-configuration-guide)
   - [API Providers Setup (Market Data)](#1-api-providers-setup-market-data)
   - [AI Providers Setup (Generative Content)](#2-ai-providers-setup-generative-content)
   - [Blurt / Hive Blockchain Setup](#3-blurt--hive-blockchain-setup)
   - [Supabase Storage Setup](#4-supabase-storage-setup)
4. [Publishing Guide](#-publishing-guide)
5. [Scheduler Guide](#-scheduler-guide)
6. [Backup & Restore Guide](#-backup--restore-guide)
7. [Troubleshooting Guide & FAQ](#-troubleshooting-guide--faq)

---

## 📦 Installation Guide

Crypto Auto Publisher is bundled as a self-contained, high-performance Windows desktop application. You do **not** need Node.js, Git, or command-line tools to install and run the application.

### Windows Installation Steps
1. **Download the Setup Wizard**: Obtain the latest production installer file (`Crypto Auto Publisher Setup 1.0.0.exe`).
2. **Execute Installer**: Double-click the installer file.
3. **Set Custom Directory**: If prompted, choose your preferred installation folder (defaults to `C:\Program Files\Crypto Auto Publisher` or the local User AppData path).
4. **Desktop & Start Menu Shortcuts**: Check the boxes to automatically generate desktop icons and Start Menu programs.
5. **Launch Application**: The system installs in seconds, boots up a beautiful custom dark splash screen, launches the fast background database engine, and opens the main terminal dashboard.

---

## 🎮 User Guide & Core Workflows

The application coordinates an active pipeline through four simple visual steps:
1. **Bootstrap & Verify Connections**: Confirm that your chosen API providers (Binance, Gate.io) and AI Providers (Gemini, OpenAI, Anthropic, xAI, DeepSeek) are loaded with keys and verified "Online".
2. **Design System Prompts**: Configure structure templates under the **Prompt Manager**.
3. **Execute Content Generation**: Choose a target coin (e.g., BTC, ETH, SOL), fetch real-time candlestick volume metrics, and run generator streams.
4. **Schedule & Publish**: Set auto-publishing cadences for continuous background operation or manually review, preview, and broadcast with a single click.

---

## ⚙️ Configuration Guide

### 1. API Providers Setup (Market Data)
To ensure real-time price action metrics, configure key feeds:
* **Binance**: Paste your public read-only API Key (if required for custom endpoints) or use the default public endpoint.
* **Gate.io**: Input your trade keys or secret hashes to pull spot-order book spreads, volumes, and market caps.
* **CoinMarketCap**: Optional. Paste your developer API key to fetch global ranking stats and active circulation data.

### 2. AI Providers Setup (Generative Content)
The application fully supports dynamic model query routing. No models are hardcoded.
* **Google Gemini**: Obtain your API key from Google AI Studio. Models: `gemini-3.5-flash`, `gemini-2.5-pro`.
* **OpenAI**: Retrieve an API key from your OpenAI dashboard. Models: `gpt-4o`, `gpt-4o-mini`.
* **Anthropic Claude**: Input your key. Models: `claude-3-5-sonnet-latest`, `claude-3-5-haiku-latest`.
* **Grok (xAI)**: Provide your xAI developer key. Models: `grok-2`.
* **DeepSeek**: Enter your DeepSeek platform key. Models: `deepseek-chat`.
* **OpenRouter**: Enter your key to map custom open-weights models (e.g., Llama-3.1).

### 3. Blurt / Hive Blockchain Setup
* **Account Username**: Enter your lower-case registration profile name (e.g., `@cryptoking`). Do **not** prefix with `@`.
* **Posting Key**: Enter your private posting key (typically starts with `5`). Your posting key is safely **AES-256 encrypted locally** in SQLite.
* **Communities**: Dynamically detect communities (e.g., `hive-123456`) or custom tag sets.

### 4. Supabase Storage Setup
Configure decentralized static asset hosting for Cover and Inline images:
* **Project URL**: Obtain your host domain from the Supabase settings page (e.g., `https://yourproj.supabase.co`).
* **Service Role Secret Key**: Necessary to handle direct uploads and bucket permissions safely.
* **Bucket Name**: Name the target bucket (defaults to `crypto-digests`). Make sure public read access is enabled on your Supabase bucket settings!

---

## 📝 Publishing Guide

1. Navigate to the **Article Generator** page.
2. Select a targeted coin asset and the writing style template.
3. Click **Generate Article**. The engine streams results, outputs token counts, estimates reading time, and structures sections with tables.
4. View the **Preview** tab. The markdown renderer matches the final layout of Hive/Blurt exactly.
5. Click **Publish Draft** to instantly push live with the corresponding account.

---

## ⏰ Scheduler Guide

* Toggle the **Auto-Publish Scheduler** active.
* Set the hour interval (e.g., `Every 4 Hours`).
* Set inter-account delay staggers (e.g., `15 Minutes`) to prevent blockchain rate-limiting or anti-spam rules.
* The scheduler runs silently in the background, automatically cycling through your active coin metrics and scheduled queues.

---

## 💾 Backup & Restore Guide

The platform uses a reliable, high-speed **SQLite engine with WAL (Write-Ahead Logging) mode enabled** for maximum concurrency.
* **Manual Backups**: Navigate to **Settings**, specify a custom label (e.g., `before-major-upgrade`), and click **Back Up**.
* **Automatic Restorations**: To roll back to a clean capture state, find your desired backup file and click **Restore**. The database immediately locks, detaches safely, swaps raw database file binaries, and reloads the interface cleanly.

---

## ❓ Troubleshooting Guide & FAQ

#### Q1: Why does my article fail to publish?
* **A**: Check the **System Logs** page. If you see a `dhive transaction signature mismatch` or `private key verification failure`, check that your **Posting Key** is correct, active, and belongs to that specific user profile.

#### Q2: Where is my database stored?
* **A**: To protect your data, when running in packaged production mode, the application stores all databases, configurations, and system logs inside the secure system AppData folder (`%APPDATA%/Crypto Auto Publisher/data`), protecting it against folder corruption or administrative access lockdowns.

#### Q3: Does the app work offline?
* **A**: Core database repositories, prompt editors, draft saves, and local scheduling layouts are completely functional offline. Generating new AI articles and broadcasting transactions to the blockchain require a standard network connection.

#### Q4: Are my keys safe?
* **A**: Yes. All API, Posting, and Supabase keys are fully encrypted on disk using standard AES-256 symmetric algorithms. No plaintext keys are ever exposed in any log file, output screen, or external network telemetry request.
