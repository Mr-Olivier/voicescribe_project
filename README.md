<h1 align="center">Voice → Text</h1>

<p align="center">
  <strong>AI-powered speech transcription in the browser — built with Next.js and Groq Whisper</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-14-black?logo=next.js&logoColor=white" alt="Next.js 14" />
  <img src="https://img.shields.io/badge/TypeScript-5-blue?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3-38bdf8?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Groq-Whisper-orange?logo=groq&logoColor=white" alt="Groq Whisper" />
  <img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

---

## Overview

Voice → Text lets users record audio directly in the browser and receive an accurate transcript in seconds. Audio is captured via the Web `MediaRecorder` API, forwarded to a server-side Next.js route, and transcribed by [Groq's Whisper API](https://console.groq.com). The resulting text can be edited, copied, or downloaded — all from a clean, minimal interface.

The API key stays on the server and is never exposed to the client.

---

## Features

- **One-click recording** — tap to start, tap again to stop
- **Instant transcription** — powered by `whisper-large-v3-turbo` for near-real-time results
- **Editable output** — correct the transcript inline before copying or saving
- **Copy & download** — export as plain `.txt` with a single click
- **Secure by design** — `GROQ_API_KEY` only lives inside the server-side API route
- **Docker-ready** — single `docker compose up` command for production
- **HTTPS-compatible** — works behind Nginx with Certbot for free SSL

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript 5 |
| Styling | Tailwind CSS 3 |
| AI / Transcription | Groq Whisper API |
| Containerization | Docker + Docker Compose |

---

## Architecture

```
Browser (MediaRecorder API)
   │
   │  audio Blob (webm)
   ▼
POST /api/transcribe        ← Next.js API Route (server-side only)
   │
   │  multipart/form-data
   ▼
Groq Whisper API            ← GROQ_API_KEY never leaves the server
   │
   │  { text: "..." }
   ▼
UI — display / edit / copy / download
```

---

## Project Structure

```
voice-to-text/
├── app/
│   ├── page.tsx                  # Main UI — recording controls + transcript panel
│   ├── layout.tsx                # Root layout, fonts, and page metadata
│   ├── globals.css               # Tailwind base + custom animations (pulse, equalizer)
│   └── api/
│       └── transcribe/
│           └── route.ts          # Server-side Groq Whisper call
├── hooks/
│   └── useMediaRecorder.ts       # Encapsulates MediaRecorder state and lifecycle
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── next.config.mjs               # output: "standalone" — required for Docker
```

---

## Getting Started

### Prerequisites

- **Node.js** 20 or later
- A free **Groq API key** — get one at [console.groq.com/keys](https://console.groq.com/keys)

### Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Open .env.local and replace the placeholder with your real key:
# GROQ_API_KEY=gsk_...

# 3. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), click the mic button, allow microphone access, speak, then click again to stop. The transcript will appear automatically.

> **Note:** The browser's `getUserMedia` API requires either `localhost` or a secure `https://` origin. It will not work over plain HTTP on a remote IP address.

---

## Docker

### Running Locally with Docker

```bash
# 1. Set up the environment file
cp .env.example .env.production
# Edit .env.production and add your GROQ_API_KEY

# 2. Build and start the container
docker compose up -d --build

# Application is available at http://localhost:3000
```

```bash
# Stop and remove the container
docker compose down
```

---

## Deployment (VPS + Nginx + HTTPS)

### Step 1 — Push to GitHub

```bash
git init
git add .
git commit -m "feat: initial voice-to-text app"
git branch -M main
git remote add origin <your-repo-url>
git push -u origin main
```

### Step 2 — Set Up the VPS

```bash
# Install Docker
curl -fsSL https://get.docker.com | sh

# Clone the repository
git clone <your-repo-url>
cd voice-to-text

# Configure environment variables
cp .env.example .env.production
nano .env.production   # paste your GROQ_API_KEY

# Build and run
docker compose up -d --build
```

### Step 3 — Nginx Reverse Proxy + SSL

Install Nginx and Certbot:

```bash
sudo apt update && sudo apt install nginx certbot python3-certbot-nginx -y
```

Create `/etc/nginx/sites-available/voice-to-text`:

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass         http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

Enable the site and provision a free SSL certificate:

```bash
sudo ln -s /etc/nginx/sites-available/voice-to-text /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d yourdomain.com
```

> **HTTPS is required** for microphone access on a real domain. Certbot handles certificate issuance and renewal automatically.

---

## Configuration

### Switching Whisper Models

In `app/api/transcribe/route.ts`, change the `model` field:

| Model | Characteristics |
|---|---|
| `whisper-large-v3-turbo` | Fastest, excellent for most use cases (**default**) |
| `whisper-large-v3` | Highest accuracy, slightly slower |

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GROQ_API_KEY` | Yes | Server-side Groq API key — never sent to the browser |

---

## Potential Enhancements

- **Language selector** — Groq Whisper supports 50+ languages out of the box
- **AI polish pass** — send the transcript to `llama-3.1` (also on Groq) to fix grammar and punctuation
- **Transcript history** — persist sessions with `localStorage` or a lightweight database
- **Real-time streaming** — stream partial results as the user speaks
- **Theme toggle** — light / dark mode switcher

---

## License

This project is open source and available under the [MIT License](LICENSE).
