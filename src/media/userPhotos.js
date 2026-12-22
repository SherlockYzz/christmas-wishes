/**
 * 用户本地自定义上传照片工具（前端压缩 + localStorage 按短码隔离持久化）
 * 所有上传的照片仅保存在访问者自己的浏览器本地，不上传服务器，兼顾速度与隐私。
 */

function getStorageKey(search = window.location.search) {
  const code = (new URLSearchParams(search).get('c') || 'default').trim();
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
 * 将用户选择的本地图片等比压缩至最大边 1280px 的 JPEG DataURL，
 * 既保持高清观感，又确保能顺畅存入 localStorage。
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
  const saved = loadSavedUserPhotos(search);
  if (!config?.photos || !Array.isArray(config.photos)) return config;
  config.photos.forEach((photo, idx) => {
    const dataUrl = saved[String(idx)];
    if (dataUrl) {
      photo._origSrc = photo._origSrc ?? photo.src ?? '';
      photo.src = dataUrl;
      photo._isUserUploaded = true;
    }
  });
  return config;
}
