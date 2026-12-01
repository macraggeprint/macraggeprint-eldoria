export function ASSET(path) {
  const map = (typeof window !== 'undefined' && window.__ASSETS__) || null;
  return (map && map[path]) || path;
}
