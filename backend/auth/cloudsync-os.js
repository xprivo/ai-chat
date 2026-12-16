/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Cloud Sync Endpoint - Community Edition for Node.js (standalone, zero-knowledge)
 *
 * For self-hosters who prefer Node.js.
 * One file, no dependencies, Node.js 18 or newer.
 *
 * It is an S3 presigned URL broker for the xPrivo web app (encrypted multi-device
 * sync and shared folders). The server never sees plaintext: it only hands out
 * short-lived presigned URLs for opaque encrypted objects and keeps simple usage
 * counters. It needs NO database, NO licence validation and NO proprietary code.
 * Team features (team storage, team experts, team template) are part of the hosted
 * PRO service and are not available here.
 *
 * Start:
 *   S3_BUCKET=my-bucket S3_ACCESS_KEY=... S3_SECRET_KEY=... S3_ENDPOINT=https://s3.example.com \
 *   ALLOWED_ORIGIN=https://chat.example.com node cloudsync-os.js
 *
 * Docker (no installation needed):
 *   docker run --rm -p 8787:8787 -e HOST=0.0.0.0 -e S3_BUCKET=... -e S3_ACCESS_KEY=... \
 *     -e S3_SECRET_KEY=... -e S3_ENDPOINT=... -v "$PWD":/app -w /app node:22-alpine node cloudsync-os.js
 *
 * Configuration (environment variables):
 *   S3_BUCKET       name of the bucket
 *   S3_ACCESS_KEY   access key
 *   S3_SECRET_KEY   secret key
 *   S3_REGION       region used for signing (default: de)
 *   S3_ENDPOINT     S3 endpoint (default: https://de-s3.storage.examplecdn.com)
 *   ALLOWED_ORIGIN  origin of your web app, for example https://chat.example.com
 *                   (default: * = every website may call this endpoint, set it in production)
 *   PORT            port to listen on (default: 8787)
 *   HOST            address to listen on (default: 127.0.0.1, use 0.0.0.0 in Docker)
 *
 * Without bucket and keys the endpoint answers with "server_configuration_error".
 *
 * Connect the app: the endpoint answers on every path. Put it behind a reverse proxy with
 * HTTPS and set its public URL as cloudSync.defaultEndpoint in src/config/setup.ts of the app
 * (or as custom_cloud_endpoint in the app storage).
 *
 * S3 bucket CORS: the browser uploads and downloads directly from the bucket with the
 * presigned URLs this file creates. Add a CORS rule to your bucket that allows the origin
 * of your web app and the methods GET, PUT, DELETE and HEAD, otherwise sync fails in the browser.
 *
 * Security notes:
 *   - There is no account system. The key sent by the app is only used as a secret
 *     identifier (it is hashed before it is used in S3 paths). Everything stored is
 *     encrypted by the app, the server cannot read it.
 *   - Anyone who can reach this endpoint can store up to the limits below under a new key.
 *     Protect it if it is reachable from the internet (HTTPS, IP restriction or basic
 *     authentication in your reverse proxy, rate limiting) and keep the S3 credentials private.
 */

// Dynamic imports work with and without "type": "module" in the nearest package.json.
(async () => {
  const { createServer } = await import('node:http');
  const { createHash, createHmac, timingSafeEqual } = await import('node:crypto');

  // Limits per user. Adjust them to your needs.
  const MAX_PRIVATE_BYTES = 10737418240; // 10 GB
  const MAX_SHARED_BYTES = 10737418240;
  const MAX_SHARED_WITH_ME_BYTES = 10737418240;
  const MAX_FILE_SIZE = 52428800; // 50 MB
  const MAX_REQUEST_BYTES = 1048576; // request bodies are small JSON documents
  const S3_TIMEOUT_MS = 10000;

  const config = {
    bucket: process.env.S3_BUCKET || '',
    region: process.env.S3_REGION || 'de',
    accessKey: process.env.S3_ACCESS_KEY || '',
    secretKey: process.env.S3_SECRET_KEY || '',
    endpoint: (process.env.S3_ENDPOINT || 'https://de-s3.storage.examplecdn.com').replace(/\/+$/, ''),
    allowedOrigin: process.env.ALLOWED_ORIGIN || '',
    port: Number(process.env.PORT) || 8787,
    listenHost: process.env.HOST || '127.0.0.1',
  };

  let s3Host = '';
  try {
    s3Host = new URL(config.endpoint).host;
  } catch (e) {
    s3Host = '';
  }
  const configured = config.bucket !== '' && config.accessKey !== '' && config.secretKey !== '' && s3Host !== '';

  class HttpError extends Error {
    constructor(status, code) {
      super(code);
      this.status = status;
      this.code = code;
    }
  }

  const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
  const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
  const rfc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isSet = (v) => v !== undefined && v !== null;
  const isNumeric = (v) => (typeof v === 'number' && Number.isFinite(v)) ||
    (typeof v === 'string' && /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(v));

  function safeEqual(a, b) {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
  }

  function generatePresignedUrl(method, s3Key, signedHeaders, canonicalHeaders) {
    const service = 's3';
    const amzDate = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const datestamp = amzDate.slice(0, 8);
    const credentialScope = `${datestamp}/${config.region}/${service}/aws4_request`;

    const params = {
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${config.accessKey}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': '300',
      'X-Amz-SignedHeaders': signedHeaders,
    };
    const canonicalQuerystring = Object.keys(params).sort()
      .map((k) => `${rfc3986(k)}=${rfc3986(params[k])}`).join('&');

    // Path-style addressing works with most S3 compatible services
    const canonicalUri = '/' + `${config.bucket}/${s3Key}`.split('/').map(rfc3986).join('/');
    const canonicalRequest = [method, canonicalUri, canonicalQuerystring, canonicalHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

    const kDate = hmac(`AWS4${config.secretKey}`, datestamp);
    const kRegion = hmac(kDate, config.region);
    const kService = hmac(kRegion, service);
    const kSigning = hmac(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    return `${config.endpoint}/${config.bucket}/${s3Key}?${canonicalQuerystring}&X-Amz-Signature=${signature}`;
  }

  const urlGet = (key) => generatePresignedUrl('GET', key, 'host', `host:${s3Host}\n`);
  const urlDelete = (key) => generatePresignedUrl('DELETE', key, 'host', `host:${s3Host}\n`);
  const urlHead = (key) => generatePresignedUrl('HEAD', key, 'host', `host:${s3Host}\n`);
  const urlPut = (key, length, contentType) => generatePresignedUrl(
    'PUT', key, 'content-length;content-type;host',
    `content-length:${length}\ncontent-type:${contentType}\nhost:${s3Host}\n`
  );

  async function s3Request(method, url, headers = {}, body = null) {
    try {
      const res = await fetch(url, {
        method,
        headers,
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(S3_TIMEOUT_MS),
      });
      const text = method === 'HEAD' ? '' : await res.text();
      const length = res.headers.get('content-length');
      return { code: res.status, response: text, contentLength: length === null ? -1 : parseInt(length, 10) };
    } catch (e) {
      throw new HttpError(502, 's3_network_error');
    }
  }

  async function getObjectSize(s3Key) {
    const res = await s3Request('HEAD', urlHead(s3Key));
    return (res.code === 200 && res.contentLength >= 0) ? res.contentLength : -1;
  }

  async function putJson(s3Key, json) {
    const length = Buffer.byteLength(json);
    await s3Request('PUT', urlPut(s3Key, length, 'application/json'), { 'Content-Type': 'application/json' }, json);
  }

  async function readUsageFromS3(usageKey) {
    const res = await s3Request('GET', urlGet(usageKey));

    // A storage outage must not look like "no usage yet" (it would reset the counters)
    if (res.code >= 500) {
      throw new HttpError(502, 's3_read_failed');
    }

    if (res.code === 200 && res.response) {
      try {
        const decoded = JSON.parse(res.response);
        if (isObject(decoded)) return decoded;
      } catch (e) {
        // fall through to defaults
      }
    }
    return { private_bytes: 0, shared_bytes: 0, shared_with_me_bytes: 0, private_incremental: 0, shared_incremental: 0 };
  }

  const writeUsageToS3 = (usage, usageKey) => putJson(usageKey, JSON.stringify(usage));
  const cleanPermission = (value) => (value === 'everyone' ? 'everyone' : 'only_me');

  // Requests of the same user run one after the other, so the usage counters stay correct.
  const locks = new Map();
  async function withLock(key, fn) {
    const previous = locks.get(key) || Promise.resolve();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const tail = previous.then(() => gate);
    locks.set(key, tail);
    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (locks.get(key) === tail) locks.delete(key);
    }
  }

  const SHARED_ACTIONS = ['shared_upload', 'shared_download', 'shared_delete', 'shared_blob_upload', 'shared_blob_download', 'shared_blob_delete'];
  const BLOB_ACTIONS = ['shared_blob_upload', 'shared_blob_download', 'shared_blob_delete'];
  const TEAM_ACTIONS = [
    'team_state_get', 'team_setup', 'team_admin_put', 'team_offers_put', 'team_template_get', 'team_template_put',
    'team_experts_get', 'team_experts_put', 'team_remove_ref',
  ];
  const ALLOWED_ACTIONS = ['upload', 'download', 'delete', 'get_usage', 'reset_usage', ...SHARED_ACTIONS];

  async function handleRequest(input) {
    if (!isSet(input.action) || !isSet(input.pro_key) || typeof input.action !== 'string' || typeof input.pro_key !== 'string') {
      throw new HttpError(400, 'missing_parameters');
    }

    const action = input.action;
    const proKey = input.pro_key;
    const objectKey = input.object_key ?? '';
    const storageType = input.storage_type ?? 'private';
    const shareKey = input.share_key ?? null;
    const blobId = input.blob_id ?? null;
    const contentLength = isNumeric(input.content_length) ? Math.trunc(Number(input.content_length)) : null;

    if (typeof objectKey !== 'string' || typeof storageType !== 'string' ||
        (shareKey !== null && typeof shareKey !== 'string') || (blobId !== null && typeof blobId !== 'string')) {
      throw new HttpError(400, 'missing_parameters');
    }

    // Team features belong to the hosted PRO service. The app treats this answer as "not in a team".
    if (TEAM_ACTIONS.includes(action)) {
      throw new HttpError(403, 'team_share_disabled');
    }

    if (!ALLOWED_ACTIONS.includes(action)) {
      throw new HttpError(400, 'invalid_action');
    }

    // VALIDATION
    if (SHARED_ACTIONS.includes(action)) {
      if (!shareKey || !/^[a-f0-9]{32}$/.test(shareKey)) {
        throw new HttpError(400, 'invalid_share_key');
      }
      if (BLOB_ACTIONS.includes(action)) {
        if (!blobId || !/^[a-zA-Z0-9_-]+$/.test(blobId)) {
          throw new HttpError(400, 'invalid_blob_id');
        }
      }
    } else if (action !== 'get_usage' && action !== 'reset_usage') {
      // Zero-knowledge layout: only the manifest and randomised blobs are allowed
      if (!/^(manifest\.bin|blobs\/[a-f0-9]{32}\.bin)$/.test(objectKey)) {
        throw new HttpError(400, 'invalid_object_key');
      }
    }

    // Prevents empty or absurd keys from creating shared S3 paths
    const keyLength = Buffer.byteLength(proKey);
    if (keyLength < 8 || keyLength > 250) {
      throw new HttpError(400, 'invalid_pro_key');
    }

    if (['upload', 'shared_upload', 'shared_blob_upload'].includes(action)) {
      if (!contentLength || contentLength < 1 || contentLength > MAX_FILE_SIZE) {
        throw new HttpError(400, 'invalid_content_length');
      }
    }

    // Hashing the user supplied key isolates every user in its own S3 namespace
    const userHash = sha256Hex(proKey);

    return withLock(userHash, () => route({ input, action, proKey, objectKey, storageType, shareKey, blobId, contentLength, userHash }));
  }

  async function route(ctx) {
    const { input, action, proKey, objectKey, storageType, shareKey, blobId, contentLength, userHash } = ctx;
    const usageKey = `users/${userHash}/_usage.json`;

    if (action === 'get_usage') {
      const usage = await readUsageFromS3(usageKey);
      return {
        private_bytes: usage.private_bytes ?? 0,
        shared_bytes: usage.shared_bytes ?? 0,
        shared_with_me_bytes: usage.shared_with_me_bytes ?? 0,
        private_incremental: usage.private_incremental ?? 0,
        shared_incremental: usage.shared_incremental ?? 0,
        max_private_bytes: MAX_PRIVATE_BYTES,
        max_shared_bytes: MAX_SHARED_BYTES,
        max_shared_with_me_bytes: MAX_SHARED_WITH_ME_BYTES,
      };
    }

    if (action === 'reset_usage') {
      const usage = await readUsageFromS3(usageKey);
      usage.private_bytes = 0;
      usage.shared_bytes = 0;
      usage.shared_with_me_bytes = 0;
      await writeUsageToS3(usage, usageKey);
      return {};
    }

    // SHARED FOLDERS / BLOBS
    if (SHARED_ACTIONS.includes(action)) {
      const shareHash = sha256Hex(shareKey);
      const ownerKey = `shared_folders/${shareHash}/_owner.json`;

      // The client proves that it knows both secrets without sending the owner id itself
      const callerHash = createHmac('sha256', proKey).update(shareKey).digest('hex');
      const isBlob = BLOB_ACTIONS.includes(action);
      const publishing = action === 'shared_upload' && isSet(input.owner_hash);

      const ownerRes = await s3Request('GET', urlGet(ownerKey));

      // A storage outage must never look like "folder has no owner" (that would allow taking it over)
      if (ownerRes.code >= 500) {
        throw new HttpError(502, 's3_read_failed');
      }

      let ownerData = null;
      if (ownerRes.code === 200 && ownerRes.response) {
        try {
          const decoded = JSON.parse(ownerRes.response);
          if (isObject(decoded) && typeof decoded.owner_hash === 'string' && decoded.owner_hash !== '' && decoded.owner_hash !== '0') {
            ownerData = decoded;
          }
        } catch (e) {
          ownerData = null;
        }
      }

      if (ownerData === null) {
        // No (valid) owner record: only a publishing upload may create it
        if (publishing) {
          await putJson(ownerKey, JSON.stringify({
            owner_hash: callerHash,
            team_only: 0,
            team_id: null,
            can_add_files: cleanPermission(input.can_add_files ?? 'only_me'),
            can_delete: cleanPermission(input.can_delete ?? 'only_me'),
          }));
        } else if (['shared_upload', 'shared_delete', 'shared_blob_upload', 'shared_blob_delete'].includes(action)) {
          throw new HttpError(403, 'not_owner');
        }
      } else {
        const isOwner = safeEqual(ownerData.owner_hash, callerHash);
        let canAddFiles = (ownerData.can_add_files ?? 'only_me') === 'everyone';
        let canDelete = (ownerData.can_delete ?? 'only_me') === 'everyone';

        // Only the real owner may change the folder settings
        if (publishing && isOwner) {
          const newAdd = cleanPermission(input.can_add_files ?? (ownerData.can_add_files ?? 'only_me'));
          const newDelete = cleanPermission(input.can_delete ?? (ownerData.can_delete ?? 'only_me'));
          await putJson(ownerKey, JSON.stringify({
            owner_hash: callerHash,
            team_only: 0,
            team_id: null,
            can_add_files: newAdd,
            can_delete: newDelete,
          }));
          canAddFiles = newAdd === 'everyone';
          canDelete = newDelete === 'everyone';
        }

        if (action === 'shared_delete' && !isOwner) {
          throw new HttpError(403, 'not_owner');
        }
        // Manifest update: owner always, others only if they may add or delete files
        if (action === 'shared_upload' && !isOwner && !canAddFiles && !canDelete) {
          throw new HttpError(403, 'not_owner');
        }
        if (action === 'shared_blob_upload' && !isOwner && !canAddFiles) {
          throw new HttpError(403, 'not_allowed');
        }
        if (action === 'shared_blob_delete' && !isOwner && !canDelete) {
          throw new HttpError(403, 'not_allowed');
        }
      }

      // Execute shared action
      const targetS3Key = isBlob ? `shared_folders/${shareHash}/blob_${blobId}.bin` : `shared_folders/${shareHash}/data.bin`;
      const sharedStorageType = storageType === 'shared_with_me' ? 'shared_with_me' : 'shared';
      const bytesKey = sharedStorageType === 'shared_with_me' ? 'shared_with_me_bytes' : 'shared_bytes';

      if (action.includes('upload')) {
        const maxBytes = sharedStorageType === 'shared_with_me' ? MAX_SHARED_WITH_ME_BYTES : MAX_SHARED_BYTES;

        const existingSize = await getObjectSize(targetS3Key);
        const sizeDelta = existingSize >= 0 ? contentLength - existingSize : contentLength;

        const usage = await readUsageFromS3(usageKey);
        if (sizeDelta > 0 && (usage[bytesKey] ?? 0) + sizeDelta > maxBytes) {
          throw new HttpError(400, `${sharedStorageType}_storage_limit_reached`);
        }

        const uploadUrl = urlPut(targetS3Key, contentLength, 'application/octet-stream');

        usage[bytesKey] = Math.max(0, (usage[bytesKey] ?? 0) + sizeDelta);
        if (sizeDelta > 0 && sharedStorageType === 'shared') {
          usage.shared_incremental = (usage.shared_incremental ?? 0) + sizeDelta;
        }
        await writeUsageToS3(usage, usageKey);
        return { upload_url: uploadUrl };
      }

      if (action.includes('download')) {
        return { download_url: urlGet(targetS3Key) };
      }

      if (action.includes('delete')) {
        if (!isBlob) {
          await s3Request('DELETE', urlDelete(ownerKey));
        }

        const actualSize = await getObjectSize(targetS3Key);
        const deleteUrl = urlDelete(targetS3Key);

        if (actualSize > 0) {
          const usage = await readUsageFromS3(usageKey);
          usage[bytesKey] = Math.max(0, (usage[bytesKey] ?? 0) - actualSize);
          await writeUsageToS3(usage, usageKey);
        }
        return { delete_url: deleteUrl };
      }
    }

    // PRIVATE SYNC
    const s3Key = `users/${userHash}/${objectKey}`;

    if (action === 'upload') {
      const existingSize = await getObjectSize(s3Key);
      const uploadSizeDelta = existingSize >= 0 ? contentLength - existingSize : contentLength;

      if (uploadSizeDelta > 0) {
        const usage = await readUsageFromS3(usageKey);
        if ((usage.private_bytes ?? 0) + uploadSizeDelta > MAX_PRIVATE_BYTES) {
          throw new HttpError(400, 'private_storage_limit_reached');
        }
      }

      const uploadUrl = urlPut(s3Key, contentLength, 'application/octet-stream');
      if (uploadSizeDelta !== 0) {
        const usage = await readUsageFromS3(usageKey);
        usage.private_bytes = Math.max(0, (usage.private_bytes ?? 0) + uploadSizeDelta);
        if (uploadSizeDelta > 0) {
          usage.private_incremental = (usage.private_incremental ?? 0) + uploadSizeDelta;
        }
        await writeUsageToS3(usage, usageKey);
      }
      return { upload_url: uploadUrl };
    }

    if (action === 'download') {
      return { download_url: urlGet(s3Key) };
    }

    // action === 'delete'
    const deleteUrl = urlDelete(s3Key);
    const actualDeleteSize = await getObjectSize(s3Key);
    if (actualDeleteSize > 0) {
      const usage = await readUsageFromS3(usageKey);
      usage.private_bytes = Math.max(0, (usage.private_bytes ?? 0) - actualDeleteSize);
      await writeUsageToS3(usage, usageKey);
    }
    return { delete_url: deleteUrl };
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      let tooLarge = false;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_REQUEST_BYTES) {
          tooLarge = true;
        } else {
          chunks.push(chunk);
        }
      });
      req.on('end', () => (tooLarge ? reject(new HttpError(413, 'payload_too_large')) : resolve(Buffer.concat(chunks).toString('utf8'))));
      req.on('error', () => reject(new HttpError(400, 'invalid_request')));
    });
  }

  const server = createServer(async (req, res) => {
    const headers = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': config.allowedOrigin || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };
    if (config.allowedOrigin) headers.Vary = 'Origin';

    const send = (status, payload) => {
      res.writeHead(status, headers);
      res.end(payload === undefined ? undefined : JSON.stringify(payload));
    };

    if (req.method === 'OPTIONS') return send(200);
    if (req.method !== 'POST') return send(405, { success: false, error: 'method_not_allowed' });

    try {
      const raw = await readBody(req);
      if (!configured) throw new HttpError(500, 'server_configuration_error');

      let input = {};
      try {
        const parsed = JSON.parse(raw);
        if (isObject(parsed)) input = parsed;
      } catch (e) {
        input = {};
      }

      const data = await handleRequest(input);
      send(200, { ...data, success: true });
    } catch (e) {
      if (e instanceof HttpError) {
        send(e.status, { success: false, error: e.code });
      } else {
        console.error('cloudsync-os: unexpected error:', e && e.message);
        send(500, { success: false, error: 'internal_error' });
      }
    }
  });

  server.listen(config.port, config.listenHost, () => {
    if (!configured) {
      console.warn('cloudsync-os: S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY and a valid S3_ENDPOINT are required. Requests will fail until they are set.');
    }
    console.log(`cloudsync-os listening on http://${config.listenHost}:${config.port}`);
  });

  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})();
