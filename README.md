<p align="center">
  <img src="docs/images/banner.png" alt="Murr: a black cat working on a laptop under the full moon">
</p>

<h3 align="center">One place for the coding agents on all your machines</h3>

<p align="center">
  Claude Code and Codex on your workstation, home server and WSL,<br>
  in the browser or a desktop app.
</p>

<p align="center">
  <a href="https://github.com/ekalkutin/murr/releases/latest"><img src="https://img.shields.io/github/v/release/ekalkutin/murr?color=8b6fc9" alt="Latest release"></a>
</p>

<p align="center">
  <a href="https://app.murr.run"><b>Open Murr</b></a> ·
  <a href="https://github.com/ekalkutin/murr/releases/latest"><b>Download for desktop</b></a> ·
  <a href="#self-hosting"><b>Self-host</b></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/machines-dark.png">
  <img src="docs/images/machines-light.png" alt="The Machines page: three computers, their status, and the versions of Claude Code and Codex on each">
</picture>

## Features

- **All machines in one list.** See which are online and whether Claude Code and Codex are ready, outdated or signed out.
- **One command to add a machine.** No open ports, and updates are automatic.
- **Your own subscriptions.** Murr uses the Claude Code and Codex you already have and never reads their token files.
- **Self-hosted if you want.** The whole stack runs with Docker Compose.

## Get started

1. Sign up at [app.murr.run](https://app.murr.run) or in the [desktop app](https://github.com/ekalkutin/murr/releases/latest) for Windows and Linux.
2. In **Machines**, choose **Add machine** and run the command it shows on Ubuntu or [WSL with systemd](https://learn.microsoft.com/windows/wsl/systemd).

<details>
<summary>Remove Murr from a machine</summary>

Unpair it in **Machines**, then run:

```sh
murr service uninstall
rm -rf ~/.local/share/murr ~/.local/bin/murr ~/.murr
```

</details>

## Self-hosting

```sh
git clone https://github.com/ekalkutin/murr.git && cd murr
cp .env.example .env
```

In `.env`, set `JWT_SECRET` to the output of `openssl rand -hex 32` and change `POSTGRES_PASSWORD`, then:

```sh
docker compose -f docker-compose.yml up -d
```

Murr opens at <http://localhost:8080>. Other devices need HTTPS, so put it behind a reverse proxy with WebSocket support. The images are x64 only, and the desktop app connects only to `app.murr.run`.

## Development

[Development guide](docs/development.md) · [Architecture](docs/architecture.md) · [Glossary](docs/glossary.md) (in Russian)
