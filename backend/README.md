# Self-hosting the encrypted sync backend

xPrivo can sync your chats, experts, settings and files between your devices. Everything is encrypted in your browser before it leaves your device, so the server never sees plaintext.

By default the app uses the hosted sync of xprivo.com. With the file in this folder you can run the same sync on your own server and your own S3 compatible storage.

```
backend/
  auth/
    cloudsync-os.js     Node.js, one file, no dependencies
```

## How it works

The browser asks the sync endpoint for a short-lived presigned URL and then uploads or downloads the encrypted data directly from your S3 bucket. The endpoint never touches the data itself. It only creates the signed URLs, checks the limits and keeps simple usage counters. There is no database and no account system.

Not included: the team features (team storage, team experts, team document template) of the hosted PRO service. The endpoint answers these requests with `team_share_disabled` and the app hides them.

## What you need

- An S3 compatible bucket (AWS S3, MinIO, Bunny Storage, Cloudflare R2, Hetzner, Backblaze B2 and similar) with an access key and a secret key.
- Node.js 18 or newer (or Docker).
- A domain with HTTPS for the endpoint.

## 1. Prepare the bucket

Create a private bucket and add a CORS rule. The browser talks to the bucket directly, so without it syncing fails. Example in the format most providers use:

```json
[
  {
    "AllowedOrigins": ["https://chat.example.com"],
    "AllowedMethods": ["GET", "PUT", "DELETE", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["Content-Length"]
  }
]
```

Replace the origin with the address where your xPrivo web app is served.

## 2. Configure

| Variable | Required | Description |
| --- | --- | --- |
| `S3_BUCKET` | yes | Name of the bucket |
| `S3_ACCESS_KEY` | yes | Access key |
| `S3_SECRET_KEY` | yes | Secret key |
| `S3_ENDPOINT` | yes | Endpoint of your S3 service, for example `https://s3.example.com` |
| `S3_REGION` | no | Region used for signing (default `de`). Use the region of your provider, for example `us-east-1`. |
| `ALLOWED_ORIGIN` | recommended | Address of your web app, for example `https://chat.example.com`. Default is `*`. |
| `PORT` | no | Port to listen on, default `8787` |
| `HOST` | no | Address to listen on, default `127.0.0.1`. Use `0.0.0.0` in Docker. |

Never commit your S3 credentials. Without bucket and keys the endpoint answers with `server_configuration_error`.

## 3. Run it

### Directly with Node.js

```bash
S3_BUCKET=my-bucket S3_ACCESS_KEY=... S3_SECRET_KEY=... S3_ENDPOINT=https://s3.example.com \
ALLOWED_ORIGIN=https://chat.example.com \
node backend/auth/cloudsync-os.js
```

With Docker, without installing anything:

```bash
docker run -d --restart unless-stopped -p 127.0.0.1:8787:8787 \
  -e HOST=0.0.0.0 -e S3_BUCKET=my-bucket -e S3_ACCESS_KEY=... -e S3_SECRET_KEY=... \
  -e S3_ENDPOINT=https://s3.example.com -e ALLOWED_ORIGIN=https://chat.example.com \
  -v "$PWD/backend/auth":/app -w /app node:22-alpine node cloudsync-os.js
```

### Reverse proxy (nginx)

The server listens on plain HTTP. Put HTTPS in front of it:

```nginx
server {
    listen 443 ssl;
    server_name sync.example.com;
    # ssl_certificate / ssl_certificate_key ...

    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_set_header Host $host;
        client_max_body_size 1m;
    }
}
```

## 4. Connect the app

Open the xPrivo web app, go to **Settings** and find **Self-Hosting / Custom Sync**. Enter your endpoint URL, for example `https://sync.example.com`.

To make the endpoint the default for everyone who uses your own build of the app, set it in `src/config/setup.ts`:

```ts
cloudSync: {
  defaultEndpoint: 'https://sync.example.com',
  defaultKey: ''
}
```

`defaultKey` is optional. Every key represents one user in the storage, and each user chooses a password for their encrypted data during the first sync.

## Limits

Each user may store up to 10 GB privately, 10 GB in shared folders and 10 GB in folders shared with them, with at most 50 MB per file. You can change these values at the top of the file.

## Security notes

- There are no accounts. The key sent by the app is only a secret identifier that is hashed before it is used in S3 paths. All stored data is encrypted by the app and cannot be read by the server.
- Anyone who can reach the endpoint can store data up to the limits under a new key. If it is reachable from the internet, protect it with HTTPS and, if you need it, IP restrictions, basic authentication or rate limiting in your web server.
- Set `ALLOWED_ORIGIN` to your own domain and keep the S3 credentials private.
- Put the S3 credentials only in the environment of the server, never in the app.

## License

AGPL-3.0-or-later, see [LICENSE](../LICENSE).
