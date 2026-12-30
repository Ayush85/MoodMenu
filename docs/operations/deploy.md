# Deploying menuor.com

GitHub builds the app. The server only downloads it, because a build needs more memory than the server has.

1. Merge to `main`. The `CI` workflow runs the checks, builds the image, starts it against an empty database, and stores it as `ghcr.io/ayush85/moodmenu:<commit>`.
2. When that run is green, on the server:

   ```bash
   cd ~/MoodMenu && git pull --ff-only && ./scripts/deploy-vps.sh
   ```

   This downloads the image for the checked-out commit, backs up the database, restarts the app and waits until it is healthy. If it doesn't become healthy, the version from before is started again.

To go back to the version before this one:

```bash
cd ~/MoodMenu && ./scripts/deploy-vps.sh --back
```

This changes the app only. Migrations that already ran stay in place.

Don't run `docker compose build` on the server.

## Settings

- `MENUOR_PUBLIC_ENV` (repository secret): the `NEXT_PUBLIC_` lines of the server's `.env`. They are compiled into the browser code, so after changing one in `.env`, change it here too and run the workflow again. Nothing else from `.env` belongs in it.
- Everything else is read from `.env` on the server when the app starts, and never reaches GitHub.

Local development is unchanged: `docker compose up` still builds from the `Dockerfile`.
