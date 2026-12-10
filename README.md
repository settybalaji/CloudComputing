# Cloud Architecture Outline: QuickTask

A conceptual cloud architecture (compute, storage, networking, identity) plus a small runnable demo that mirrors it locally.

## Contents
- `docs/architecture.md`: the architecture document
- `docs/index.html`: the same document as a web page with a diagram (host it to get a URL)
- `app/`: Node.js (Express) API + web dashboard
- `infra/main.tf`: conceptual Terraform skeleton
- `Dockerfile`, `docker-compose.yml`: optional container run
- `.vscode/`: run/debug tasks for VS Code

## Run on MacBook Air M1 (VS Code)
1. Install Node 18+ if needed: `brew install node` (or download from nodejs.org). Check with `node -v`.
2. Unzip, then in Terminal: `cd cloud-architecture && code .`
3. In the VS Code terminal:
   ```
   cd app
   npm install
   npm run dev
   ```
4. Open http://localhost:3000 and sign in as `alice / alice123` (or `admin / admin123`).
5. In a second terminal: `cd app && npm test` runs the smoke test.
6. Debug: press F5 (Run QuickTask API).

### Optional: Docker
Install Docker Desktop for Apple Silicon, then `docker compose up --build` and open http://localhost:3000.

## Getting a URL for submission
- **GitHub Pages:** push this folder to a GitHub repo, then Settings → Pages → deploy from the `/docs` folder. URL: `https://<username>.github.io/<repo>/`
- **Google Docs / Notion:** paste `docs/architecture.md` and share the view link.
- **GitHub repo link:** the rendered `docs/architecture.md` on GitHub also works.
# CloudComputing
