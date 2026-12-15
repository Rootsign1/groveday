(function () {
  const Grove = (window.Grove = window.Grove || {});

  const CONFIG_KEY = 'groveday_gist_sync_config_v1';
  const GIST_FILENAME = 'groveday-forest-sync.json';
  const GIST_DESCRIPTION = 'GroveDay (森屿) 个人私有同步数据（请保持私密，勿改为公开）';

  function getApiBase() {
    return 'https://api.github.com';
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }

  async function deriveAesKey(passphrase, saltBytes) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: 120000,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptPayload(payloadObj, passphrase) {
    const jsonStr = JSON.stringify(payloadObj);
    if (!passphrase) return jsonStr;

    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('当前页面非 HTTPS/localhost 环境，浏览器不支持端到端加密。请清空“同步暗号”直接用私有 Gist 同步，或在 HTTPS 网址下使用加密。');
    }

    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const enc = new TextEncoder();
    const cipherBuf = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      enc.encode(jsonStr)
    );

    return JSON.stringify({
      format: 'groveday-e2ee-v1',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf))
    }, null, 2);
  }

  async function decryptPayload(rawText, passphrase) {
    if (!rawText || !rawText.trim()) return null;
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      throw new Error('云端 Gist 数据格式损坏，无法解析 JSON。');
    }

    if (parsed && parsed.format === 'groveday-e2ee-v1') {
      if (!passphrase) {
        throw new Error('云端森林已开启加密保护，请填写你设置的「同步暗号」后再试。');
      }
      if (!window.crypto || !window.crypto.subtle) {
        throw new Error('当前环境不支持 Web Crypto 解密，请在 HTTPS 或 localhost 下打开后再试。');
      }
      try {
        const salt = base64ToBytes(parsed.salt);
        const iv = base64ToBytes(parsed.iv);
        const cipherBytes = base64ToBytes(parsed.ciphertext);
        const key = await deriveAesKey(passphrase, salt);
        const plainBuf = await window.crypto.subtle.decrypt(
          { name: 'AES-GCM', iv },
          key,
          cipherBytes
        );
        return JSON.parse(new TextDecoder().decode(plainBuf));
      } catch (err) {
        throw new Error('「同步暗号」不正确，无法解密云端森林数据，请核对后重试。');
      }
    }

    return parsed;
  }

  class GitHubGistSyncAdapter {
    constructor() {
      this.config = this._loadConfig();
      this.status = this.isConfigured() ? 'idle' : 'disconnected';
      this.lastError = '';
      this.isSyncing = false;
      this.pendingResync = false;
      this.debounceTimer = null;
      this.listeners = new Set();
    }

    _loadConfig() {
      try {
        const raw = localStorage.getItem(CONFIG_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return {
        token: '',
        gistId: '',
        gistUrl: '',
        username: '',
        passphrase: '',
        lastSyncedAt: ''
      };
    }

    _saveConfig() {
      try {
        localStorage.setItem(CONFIG_KEY, JSON.stringify(this.config));
      } catch (e) {
        console.warn('[GroveDay Sync] Failed to save config:', e);
      }
    }

    isConfigured() {
      return !!(this.config && this.config.token && this.config.token.trim().length > 0);
    }

    getState() {
      return {
        configured: this.isConfigured(),
        status: this.status,
        lastError: this.lastError,
        username: this.config.username || '',
        gistId: this.config.gistId || '',
        gistUrl: this.config.gistUrl || '',
        encrypted: !!(this.config.passphrase && this.config.passphrase.length > 0),
        lastSyncedAt: this.config.lastSyncedAt || ''
      };
    }

    onStatusChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    _emit(extra) {
      const state = Object.assign(this.getState(), extra || {});
      this.listeners.forEach((fn) => {
        try { fn(state); } catch (e) {}
      });
    }

    async _ghFetch(path, options) {
      const token = (this.config.token || '').trim();
      const url = path.startsWith('http') ? path : `${getApiBase()}${path}`;
      const headers = Object.assign({
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json'
      }, (options && options.headers) || {});

      if (options && options.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }

      let res;
      try {
        res = await fetch(url, Object.assign({}, options, { headers }));
      } catch (networkErr) {
        throw new Error('网络暂不可用，数据已安全保存在本地，联网后将自动同步。');
      }

      if (res.status === 401) {
        throw new Error('GitHub 密钥无效或已过期，请核对是否完整复制了 ghp_ 开头的密钥。');
      }
      if (res.status === 403) {
        throw new Error('GitHub 密钥权限不足或触发频率限制，请确认创建时已勾选 gist 权限。');
      }
      if (res.status === 404) {
        const err = new Error('未找到对应的云端 Gist（可能已在 GitHub 删除）。');
        err.code = 404;
        throw err;
      }
      if (!res.ok) {
        throw new Error(`GitHub 同步请求失败（HTTP ${res.status}），请稍后再试。`);
      }
      return res.json();
    }

    async _findExistingGist() {
      const gists = await this._ghFetch('/gists?per_page=100', { method: 'GET' });
      if (!Array.isArray(gists)) return null;
      const found = gists.find((g) => g && g.files && g.files[GIST_FILENAME]);
      return found || null;
    }

    async _readGistContent(gistObj) {
      const file = gistObj && gistObj.files && gistObj.files[GIST_FILENAME];
      if (!file) return null;
      if (file.truncated && file.raw_url) {
        const res = await fetch(file.raw_url);
        if (!res.ok) throw new Error('读取完整云端备份内容失败。');
        return await res.text();
      }
      return file.content || '';
    }

    async connect({ token, passphrase }) {
      const cleanToken = (token || '').trim();
      if (!cleanToken) {
        throw new Error('请先粘贴你的 GitHub 个人同步密钥（Personal Access Token）。');
      }
      this.config.token = cleanToken;
      this.config.passphrase = (passphrase || '').trim();
      // Reset gistId on fresh connect so we cleanly auto-discover the account's existing Gist
      this.config.gistId = '';
      this.config.gistUrl = '';
      this._saveConfig();

      return await this.syncNow('manual');
    }

    disconnect() {
      clearTimeout(this.debounceTimer);
      this.config = {
        token: '',
        gistId: '',
        gistUrl: '',
        username: '',
        passphrase: '',
        lastSyncedAt: ''
      };
      this._saveConfig();
      this.status = 'disconnected';
      this.lastError = '';
      this._emit({ dataChanged: false });
    }

    scheduleSync() {
      if (!this.isConfigured()) return;
      clearTimeout(this.debounceTimer);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this.status = 'offline';
        this._emit({ dataChanged: false });
        return;
      }
      this.debounceTimer = setTimeout(() => {
        this.syncNow('auto').catch(() => {});
      }, 1600);
    }

    async syncNow(reason) {
      if (!this.isConfigured()) return null;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this.status = 'offline';
        this.lastError = '当前处于离线状态，数据已安全保存在本地，联网后会自动同步。';
        this._emit({ dataChanged: false });
        return null;
      }

      if (this.isSyncing) {
        this.pendingResync = true;
        return null;
      }

      this.isSyncing = true;
      this.status = 'syncing';
      this.lastError = '';
      this._emit({ dataChanged: false });

      try {
        let remoteGist = null;

        // 1. Try known gistId first
        if (this.config.gistId) {
          try {
            remoteGist = await this._ghFetch(`/gists/${this.config.gistId}`, { method: 'GET' });
          } catch (err) {
            if (err.code === 404) {
              this.config.gistId = '';
              remoteGist = null;
            } else {
              throw err;
            }
          }
        }

        // 2. Auto-discover existing GroveDay Gist across account
        if (!remoteGist) {
          const summaryGist = await this._findExistingGist();
          if (summaryGist && summaryGist.id) {
            remoteGist = await this._ghFetch(`/gists/${summaryGist.id}`, { method: 'GET' });
          }
        }

        let mergedPayload;
        let dataChanged = false;

        if (remoteGist) {
          // Read & decrypt remote payload, merge with local state without losing anything
          const beforeLocal = await Grove.Storage.exportPayload();
          const rawText = await this._readGistContent(remoteGist);
          const remotePayload = await decryptPayload(rawText, this.config.passphrase);

          mergedPayload = await Grove.Storage.mergeRemotePayload(remotePayload);
          dataChanged = JSON.stringify(beforeLocal.entries) !== JSON.stringify(mergedPayload.entries)
            || JSON.stringify(beforeLocal.habits) !== JSON.stringify(mergedPayload.habits);

          // Push merged state back to Secret Gist
          const encoded = await encryptPayload(mergedPayload, this.config.passphrase);
          const updated = await this._ghFetch(`/gists/${remoteGist.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              description: GIST_DESCRIPTION,
              files: {
                [GIST_FILENAME]: { content: encoded }
              }
            })
          });

          this.config.gistId = updated.id || remoteGist.id;
          this.config.gistUrl = updated.html_url || remoteGist.html_url || '';
          this.config.username = (updated.owner && updated.owner.login) || (remoteGist.owner && remoteGist.owner.login) || this.config.username;
        } else {
          // Brand-new Secret Gist (public: false) for first-time setup
          mergedPayload = await Grove.Storage.exportPayload();
          const encoded = await encryptPayload(mergedPayload, this.config.passphrase);
          const created = await this._ghFetch('/gists', {
            method: 'POST',
            body: JSON.stringify({
              description: GIST_DESCRIPTION,
              public: false,
              files: {
                [GIST_FILENAME]: { content: encoded }
              }
            })
          });

          this.config.gistId = created.id;
          this.config.gistUrl = created.html_url || '';
          this.config.username = (created.owner && created.owner.login) || '';
        }

        this.config.lastSyncedAt = new Date().toISOString();
        this._saveConfig();
        this.status = 'synced';
        this.lastError = '';
        this._emit({ dataChanged, reason });
        return { mergedPayload, dataChanged };
      } catch (err) {
        this.status = 'error';
        this.lastError = err.message || '同步失败，请稍后重试。';
        this._emit({ dataChanged: false, reason });
        throw err;
      } finally {
        this.isSyncing = false;
        if (this.pendingResync) {
          this.pendingResync = false;
          this.scheduleSync();
        }
      }
    }
  }

  Grove.GistSync = new GitHubGistSyncAdapter();
  if (Grove.Storage && typeof Grove.Storage.registerCloudSyncAdapter === 'function') {
    Grove.Storage.registerCloudSyncAdapter(Grove.GistSync);
  }
})();
