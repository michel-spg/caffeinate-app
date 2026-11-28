// In-Memory-Fake der Desktop-API. Pfade in ~/-Schreibweise.
export function createFakeDesktop({ files = {}, execResults = {}, dirs = [] } = {}) {
  const store = new Map(Object.entries(files));
  const folders = new Set(dirs);
  const calls = { exec: [], trash: [] };
  const missing = (path) => new Error(`ENOENT: no such file or directory, '${path}'`);
  const parent = (path) => path.slice(0, path.lastIndexOf('/'));
  const below = (key, path) => key === path || key.startsWith(path + '/');
  const hasDir = (path) => [...folders, ...[...store.keys()].map(parent)].some((d) => below(d, path));

  return {
    files: store,
    calls,
    fs: {
      async readFile(path) {
        if (!store.has(path)) throw missing(path);
        return store.get(path);
      },
      async writeFile(path, data) {
        if (!hasDir(parent(path))) throw missing(path);
        store.set(path, data);
      },
      async exists(path) { return store.has(path) || hasDir(path); },
      async mkdir(path) { folders.add(path); },
      async copyFile(from, to) {
        if (!store.has(from)) throw missing(from);
        store.set(to, store.get(from));
      },
      async rename(from, to) {
        if (!store.has(from)) throw missing(from);
        store.set(to, store.get(from));
        store.delete(from);
      },
    },
    childProcess: {
      async exec(command) {
        calls.exec.push(command);
        return execResults[command] ?? { stdout: '', stderr: '', code: 0 };
      },
    },
    shell: {
      async trashItem(path) {
        if (!store.has(path) && !hasDir(path)) throw missing(path);
        calls.trash.push(path);
        for (const key of [...store.keys()]) if (below(key, path)) store.delete(key);
        for (const dir of [...folders]) if (below(dir, path)) folders.delete(dir);
      },
    },
  };
}
