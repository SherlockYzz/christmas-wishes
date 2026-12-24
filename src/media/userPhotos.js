/**
 * 用户自定义上传照片工具（前端压缩 + 云服务器持久化同步，无后端时优雅降级为 localStorage）
 */

export function getCardCode(search = window.location.search) {
  const code = (new URLSearchParams(search).get('c') || '').trim();
  return /^[a-zA-Z0-9_-]{4,32}$/.test(code) ? code : '';
}

function getStorageKey(search = window.location.search) {
  const code = getCardCode(search) || 'default';
  return `christmas_user_photos_${code}`;
}

export function loadSavedUserPhotos(search = window.location.search) {
  try {
    const raw = window.localStorage.getItem(getStorageKey(search));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveUserPhoto(index, dataUrl, search = window.location.search) {
  try {
    const map = loadSavedUserPhotos(search);
    map[String(index)] = dataUrl;
    window.localStorage.setItem(getStorageKey(search), JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedUserPhotos(search = window.location.search) {
  try {
    window.localStorage.removeItem(getStorageKey(search));
  } catch {
    // ignore storage errors
  }
}

/**
 * 上传压缩后的图片到云服务器（仅当访问专属短码 ?c=<code> 且后端在线时生效）。
 * 成功返回 { synced: true, url }；若处于纯静态托管环境则自动降级返回 { synced: false, url: dataUrl }。
 */
export async function uploadUserPhoto(index, dataUrl, search = window.location.search) {
  const code = getCardCode(search);
  if (code) {
    try {
      const res = await fetch('./api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, slot: index, dataUrl }),
      });
      if (res.ok) {
        const payload = await res.json();
        if (payload?.ok && payload?.url) {
          clearSavedUserPhotos(search);
          return { synced: true, url: payload.url };
        }
      }
    } catch {
      // fallback to localStorage on static hosting
    }
  }
  saveUserPhoto(index, dataUrl, search);
  return { synced: false, url: dataUrl };
}

/**
 * 清除云端（如有）与本地保存的上传照片。
 */
export async function resetUserPhotos(search = window.location.search) {
  clearSavedUserPhotos(search);
  const code = getCardCode(search);
  if (!code) return false;
  try {
    const res = await fetch('./api/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * 将用户选择的本地图片等比压缩至最大边 1280px 的 JPEG DataURL，
 * 兼顾高清观感与秒传体积（通常 100~220 KB）。
 */
export function compressImageFile(file, maxSide = 1280, quality = 0.86) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('请选择有效的图片文件'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('解析图片失败'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function applySavedUserPhotosToConfig(config, search = window.location.search) {
  if (!config?.photos || !Array.isArray(config.photos)) return config;
  const saved = loadSavedUserPhotos(search);
  config.photos.forEach((photo, idx) => {
    // 若云端 JSON 已经有上传过的照片 URL，优先显示云端最新照片并标记可恢复默认
    if (photo.src && String(photo.src).includes('/uploads/')) {
      photo._origSrc = '';
      photo._isUserUploaded = true;
      return;
    }
    const dataUrl = saved[String(idx)];
    if (dataUrl) {
      photo._origSrc = photo._origSrc ?? photo.src ?? '';
      photo.src = dataUrl;
      photo._isUserUploaded = true;
    }
  });
  return config;
}
