# Auto-Deploy to GCP VM (`ivm1` / `gcp.josephrayar.me`)

Whenever code is pushed or merged into `main`:
1. **If `ivm1` is ON:** GitHub Actions runs tests + client build, then SSHes into `ivm1` and updates the live app immediately.
2. **If `ivm1` was OFF:** When you turn `ivm1` back ON in Google Cloud, a systemd boot service automatically pulls `main`, builds the React client, and restarts PM2 (`quickcommerce`).

---

## One-time setup on `ivm1`

Click **SSH** next to `ivm1` in Google Cloud Console and run these steps once.

### 1. Create `.env` with your MongoDB Atlas URL (required by `main`)

`main` connects to MongoDB Atlas on startup (`src/server.js`). Replace `<your-mongodb-atlas-uri>` with your real Atlas connection string:

```bash
sudo -u joseph tee /home/joseph/smart-quickcommerce/.env >/dev/null <<'EOF'
MONGO_URI=<your-mongodb-atlas-uri>
PORT=3000
EOF
```

### 2. Create the auto-deploy script (`/home/joseph/deploy-sqgs.sh`)

```bash
sudo -u joseph tee /home/joseph/deploy-sqgs.sh >/dev/null <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

export PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.npm-global/bin:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
fi

APP_DIR="/home/joseph/smart-quickcommerce"
FORCE="${1:-}"

cd "$APP_DIR"
git fetch origin main

LOCAL_SHA=$(git rev-parse HEAD 2>/dev/null || echo "")
REMOTE_SHA=$(git rev-parse origin/main)
if [ "$FORCE" != "--force" ] && [ "$LOCAL_SHA" = "$REMOTE_SHA" ] && [ -d node_modules ] && [ -d client/dist ]; then
  echo "Already up to date at $REMOTE_SHA"
  exit 0
fi

git ls-files --error-unmatch client/package-lock.json >/dev/null 2>&1 || rm -f client/package-lock.json
git checkout -f main 2>/dev/null || git checkout -B main origin/main
git reset --hard origin/main

npm ci --omit=dev
npm --prefix client ci
npm --prefix client run build

if pm2 describe quickcommerce >/dev/null 2>&1; then
  pm2 reload quickcommerce --update-env || pm2 restart quickcommerce --update-env
else
  pm2 start src/server.js --name quickcommerce
fi
pm2 save
EOF

sudo chmod +x /home/joseph/deploy-sqgs.sh
```

### 3. Enable auto-pull on VM startup (handles pushes made while `ivm1` was off)

```bash
sudo tee /etc/systemd/system/sqgs-autodeploy.service >/dev/null <<'EOF'
[Unit]
Description=Pull latest main and build SQGS on boot
After=network-online.target pm2-joseph.service
Wants=network-online.target

[Service]
Type=oneshot
User=joseph
Environment=HOME=/home/joseph
ExecStart=/home/joseph/deploy-sqgs.sh

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable sqgs-autodeploy.service
```

### 4. Create the SSH deploy key for GitHub Actions

```bash
sudo -u joseph mkdir -p /home/joseph/.ssh
sudo -u joseph chmod 700 /home/joseph/.ssh
sudo -u joseph ssh-keygen -t ed25519 -f /home/joseph/.ssh/github_deploy -N "" -C "github-actions-deploy"
sudo -u joseph sh -c 'cat /home/joseph/.ssh/github_deploy.pub >> /home/joseph/.ssh/authorized_keys'
sudo -u joseph chmod 600 /home/joseph/.ssh/authorized_keys
sudo cat /home/joseph/.ssh/github_deploy
```

Copy the **entire private key** output (`-----BEGIN OPENSSH PRIVATE KEY-----` through `-----END OPENSSH PRIVATE KEY-----`).

---

## One-time setup on GitHub

Open **`https://github.com/sumeth02/smart-quickcommerce/settings/secrets/actions`** and add these 3 **Repository secrets**:

| Secret name | Value |
|---|---|
| `VM_HOST` | `34.20.184.187` |
| `VM_USER` | `joseph` |
| `VM_SSH_KEY` | The private key printed in step 4 |

> **Tip:** If you turn `ivm1` off and on often, promote `34.20.184.187` to a **Static external IP** in GCP (**VPC network → IP addresses**) so the IP never changes.
