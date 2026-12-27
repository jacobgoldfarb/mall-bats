export function preference(key: string) {
  try {
    return localStorage.getItem('dropceiling.' + key);
  } catch {
    return null;
  }
}

export function rememberPreference(key: string, value: string) {
  try {
    localStorage.setItem('dropceiling.' + key, value);
  } catch {
    // Settings still work for this session when the browser denies storage.
  }
}

const motion = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function toggle(key: string, fallback: boolean) {
  const saved = preference(key);
  return saved === null ? fallback : saved === 'true';
}

export const options = {
  pauseOnBlur: toggle('pauseOnBlur', true),
  autoCamera: toggle('autoCamera', motion),
  effects: toggle('effects', motion),
};
