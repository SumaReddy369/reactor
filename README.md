# PR Reactor

**AI-Powered PR Reviewer Judgement** — Judges code reviewers, not the code.

Built for **Hackathon 2026 — Track 2: Designing AI that improves judgement, not just productivity.**

---

## What It Does

PR Reactor takes a GitHub Pull Request URL and evaluates the **reviewer's judgement** — not the code. Three AI lenses analyze the review:

- **The Bias Hunter** — Detects confirmation bias, anchoring, blind spots
- **The Fairness Judge** — Evaluates consistency, rigor, objectivity
- **The Evidence Analyst** — Checks if feedback is backed by code evidence

**Verdict:** VETO | PAUSE | CLEAR

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Add your Groq API key

Copy `.env.example` to `.env` and add your key:

```bash
cp .env.example .env
```

Edit `.env`:

```
GROQ_API_KEY=gsk_your_key_here
```

Get a key at [console.groq.com/keys](https://console.groq.com/keys) (free tier available)

### 3. Run the server

```bash
npm start
```

### 4. Open in browser

Go to **http://localhost:3000**

Paste a public GitHub PR URL and click **Put My Review On Trial**.

---

## Flow

1. **File your case** — Paste PR URL → fetches PR + review comments from GitHub
2. **Self-testimony** — Rate your own review (thoroughness, evidence-based, consistency)
3. **AI judgement** — Three lenses analyze your review
4. **The verdict** — VETO / PAUSE / CLEAR with full breakdown

---

## Optional: GitHub token

For higher rate limits (60 → 5000 req/hr), add a GitHub token to `.env`:

```
GITHUB_TOKEN=ghp_your_token_here
```

---

## Deploy (Free)

### Vercel (Recommended)

1. Push repo to GitHub
2. Go to [vercel.com](https://vercel.com) → **Add New** → **Project**
3. Import your GitHub repo (`SumaReddy369/PRreactor`)
4. **Environment Variables** — Add:
   - `GROQ_API_KEY` = your Groq key
   - `GITHUB_TOKEN` = your GitHub token (optional)
5. Click **Deploy**
6. Your app will be live at `https://your-project.vercel.app`

### Render.com

1. Push repo to GitHub
2. Go to [render.com](https://render.com) → New → Web Service
3. Connect repo, use defaults (build: `npm install`, start: `npm start`)
4. Add env vars: `GROQ_API_KEY`, `GITHUB_TOKEN`
5. Deploy

### Railway

1. Push repo to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Add env vars in Variables tab
4. Deploy

---

## Tech Stack

- **Frontend:** HTML, CSS, vanilla JS
- **Backend:** Node.js, Express
- **AI:** Groq (Llama 3.3 70B)
- **Data:** GitHub REST API (public PRs)

---

## Hackathon Checklist

See **[HACKATHON.md](HACKATHON.md)** for:
- What to enter in `.env`
- PRs to test with
- 60-second pitch
- Demo fallback tips

---

## Tagline

*"It doesn't review your code. It judges whether you are qualified to."*
