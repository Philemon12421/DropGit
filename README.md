<div align="center">

<img src="docs/logo.svg" alt="DropGit logo" width="104" height="104" />

# DropGit

<img src="docs/tagline.svg" alt="Paste a GitHub link. Pick the folders and files you need. Download it as a clean ZIP." width="560" />

<br />

**Download any GitHub folder or file as a ZIP. No Git, no cloning, no sign-in.**<br />
Plus a username checker, a year-in-review recap, country leaderboards and a live link preview.

<br />

[**Open the app**](https://dropgit.vercel.app) &nbsp;·&nbsp; [Blog](https://dropgit.vercel.app/blog) &nbsp;·&nbsp; [Report a bug](https://github.com/Philemon12421/DropGit/issues)

<br />

![React](https://img.shields.io/badge/React_19-111111?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-111111?style=flat-square&logo=typescript&logoColor=3178C6)
![Vite](https://img.shields.io/badge/Vite-111111?style=flat-square&logo=vite&logoColor=A78BFA)
![Tailwind](https://img.shields.io/badge/Tailwind_v4-111111?style=flat-square&logo=tailwindcss&logoColor=38BDF8)
![PWA](https://img.shields.io/badge/Installable_PWA-111111?style=flat-square&logo=pwa&logoColor=white)
![License](https://img.shields.io/badge/License-Apache_2.0-111111?style=flat-square)

</div>

<br />

<div align="center">
  <img src="docs/flow.svg" alt="Step 1: paste a link. Step 2: choose files. Step 3: get your ZIP." width="780" />
</div>

<br />

## What's inside

| | Tool | What it does |
| :-: | :-- | :-- |
| ⬇️ | **Downloader** | Paste a repo, folder or file link. Browse the tree, preview files, tick what you need and download a clean ZIP. Works with **private repos** too. |
| 🔎 | **Username checker** | See if a handle is taken, explore the profile, and get **20 nearby usernames** below the result. |
| 🎬 | **Year recap** | Swipeable, shareable slides of a developer's year: contributions, streaks, busiest month, languages, top repos. Save as PNG or ZIP. |
| 🏆 | **Leaderboards** | Top contributors for 67 countries (Ghana and Nigeria first) plus worldwide, for the last 6 and 12 months. Includes **Your rank**. |
| 🔗 | **Link preview** | A clean preview card and a live, device-sized frame for any URL. |
| 📲 | **PWA** | Install it on desktop or phone. Works offline for the shell, with light and dark themes. |

<br />

## Highlights

**Downloader**
- Subfolders, single files, whole repos, any branch or tag
- Multi-select with live filtering and in-browser code and image preview
- **Private repositories**: connect your own GitHub token. It stays in your browser and goes only to GitHub, never to this server

**Leaderboards**
- Ranked by **total contributions** (the same number shown on a GitHub profile)
- Entry bar: **3,000+ contributions in the last 12 months**. No follower or account-age rule
- Countries are detected from the profile location (cities and regions included), local website or e-mail domains such as `.com.gh`, and bio or company
- Automation-like accounts (over 10,000 contributions a year) are left out
- **Your rank**: type any username to see its place, even if it was never scanned for the list

**Recap**
- Animated slides with sound, confetti and a share link: `/?recap=<user>&year=<yyyy>`

**Built to be safe**
- SSRF-hardened proxy: blocks loopback, private ranges and cloud metadata addresses
- No ad pixels, trackers or third-party cookies. History and theme live in local storage

<br />

## Quick start

```bash
git clone https://github.com/Philemon12421/DropGit.git
cd DropGit
npm install
cp .env.example .env     # add your GITHUB_TOKEN (see below)
npm run dev              # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start
```

Requires Node.js 20+ (22 recommended).

<br />

## Configuration

| Variable | Needed for | Notes |
| :-- | :-- | :-- |
| `GITHUB_TOKEN` | Leaderboards, Your rank, Recap, higher rate limits | A classic token **with no scopes** is enough. Create one at [github.com/settings/tokens](https://github.com/settings/tokens). Never commit it. |
| `PORT` | Local server | Defaults to `3000`. |

On Vercel, add `GITHUB_TOKEN` under **Project → Settings → Environment Variables**, then redeploy.

<br />

## Deploying to Vercel

The repo is ready to deploy as is.

- `api/` holds one small file per endpoint that hands the request to the shared Express router in `server/routes/api.ts`.
- `vercel.json` rewrites `/api/*` and gives the API functions a 60 second limit, which the first build of a country leaderboard needs.
- Leaderboards are cached for 6 hours.

<br />

## API

| Method | Endpoint | Description |
| :-- | :-- | :-- |
| `POST` | `/api/analyze` | Parse a GitHub/GitLab URL and return the file tree. |
| `GET` | `/api/file-preview?url=` | Safe text or image preview (up to 2 MB). |
| `POST` | `/api/download-zip` | Stream a ZIP of the given files. |
| `GET` | `/api/download-proxy?url=&filename=` | SSRF-validated download proxy. |
| `GET` | `/api/user-profile?username=` | Profile, achievements and top repos for a username. |
| `GET` | `/api/nearby-users?username=` | 20 accounts with the closest usernames. |
| `GET` | `/api/recap-data?username=&year=` | Raw data behind the year recap. |
| `GET` | `/api/leaderboard?scope=GH` | Country or `world` leaderboard (6 and 12 months). |
| `GET` | `/api/leaderboard?rank=<user>` | Your rank: contributions and detected country. |
| `GET` | `/api/leaderboard/countries` | Supported countries. |
| `GET` | `/api/link-preview?url=` | Title, image and embed policy for a URL. |
| `GET` | `/api/rate-limit` | Remaining GitHub API quota. |

<br />

## Project layout

```text
├── api/                 Vercel function entry points (one per endpoint)
├── docs/                README artwork (animated SVGs)
├── public/              icons, OG image, static page styles
├── scripts/site/        prerendered blog and info pages
├── server/
│   ├── routes/api.ts    all API routes
│   ├── services/        leaderboard, link preview
│   └── utils/           SSRF protection
└── src/
    ├── components/      downloader, recap, leaderboards, sidebar, link preview
    ├── services/        client logic (analyzer, downloader, recap, rank, token)
    └── data/            country list and detection terms
```

<br />

## License

Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for attribution.

<div align="center">
  <br />
  <sub>Made by <a href="https://github.com/Philemon12421">Philemon Osei Kusi</a> · <a href="https://dropgit.vercel.app">dropgit.vercel.app</a></sub>
</div>
