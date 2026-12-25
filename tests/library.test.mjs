import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => server.close());
const { searchGames, selectGames, playLabel } = await server.ssrLoadModule("/src/lib/library.ts");
const { useStore } = await server.ssrLoadModule("/src/lib/store.ts");
const { bridge } = await server.ssrLoadModule("/src/lib/ipc.ts");
const games = [
  { id: "gba:a", console: "gba", title: "Orbit 10", path: "a", size: 12, playCount: 1, lastPlayed: 4 },
  { id: "ps1:b", console: "ps1", title: "Órbit 2", path: "b", size: 23, favorite: true, playCount: 5, lastPlayed: 1 },
  { id: "gba:c", console: "gba", title: "Cascade", path: "c", size: 7 },
];
const state = useStore.getState;
beforeEach(() => {
  useStore.setState(useStore.getInitialState(), true);
  bridge.saveConfig = async () => {};
  bridge.loadConfig = async () => ({ romDirs: { gba: "/local" }, meta: { "ps1:b": { favorite: true } } });
  bridge.scanRoms = async () => [games[2]];
});

test("global search combines title, accent and system terms in either order", () => {
  assert.deepEqual(searchGames(games, "  pS1   orbit "), [games[1]]);
  assert.deepEqual(searchGames(games, "ORBIT"), games.slice(0, 2));
  assert.deepEqual(searchGames(games, "  ", "gba"), [games[0], games[2]]);
  assert.deepEqual(searchGames(games, "orbit", "ps2"), []);
});

test("filters and stable sorts leave the source library alone", () => {
  assert.deepEqual(selectGames(games, "favorites", "az"), [games[1]]);
  assert.deepEqual(selectGames(games, "unplayed", "recent"), [games[2]]);
  assert.deepEqual(selectGames(games, "all", "recent"), games);
  assert.deepEqual(selectGames(games, "all", "az"), [games[2], games[1], games[0]]);
  assert.deepEqual(selectGames(games, "all", "played"), [games[1], games[0], games[2]]);
  assert.equal(selectGames(games, "all", "size")[0].size, 23);
  assert.equal(games[0].id, "gba:a");
  assert.deepEqual(games.map(playLabel), ["1 launch", "5 launches", "Unplayed"]);
});

test("favorites survive rescans and restart, including metadata for an offline drive", async () => {
  let saved;
  bridge.saveConfig = async (cfg) => { saved = cfg; };
  await state().hydrate();
  state().toggleFavorite("gba:c");
  await state().scanFolder("gba", "/local");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state().games[0].favorite, true);
  assert.equal(saved.meta["ps1:b"].favorite, true);
  useStore.setState(useStore.getInitialState(), true);
  bridge.loadConfig = async () => saved;
  await state().hydrate();
  assert.equal(state().games[0].favorite, true);
  state().toggleFavorite("gba:c");
  assert.equal(state().games[0].favorite, false);
});

test("failed replacement scans preserve the selected directory and games", async () => {
  await state().hydrate();
  const previous = state().games;
  bridge.scanRoms = async () => { throw new Error("offline"); };
  await assert.rejects(state().scanFolder("gba", "/new"), /offline/);
  assert.equal(state().romDirs.gba, "/local");
  assert.equal(state().games, previous);
});

test("only successful starts change history, concurrent launch attempts are ignored", async (t) => {
  t.mock.method(console, "error", () => {});
  await state().hydrate();
  bridge.launch = async () => ({ ok: false, error: "missing" });
  await state().launch(games[2]);
  assert.match(state().message, /Could not start Cascade/);
  assert.equal(state().games[0].lastPlayed, undefined);
  bridge.launch = async () => { throw new Error("IPC error"); };
  await state().launch(games[2]);
  assert.equal(state().launching, null);
  assert.equal(state().games[0].playCount, undefined);
  bridge.launch = async () => ({ ok: true });
  await Promise.all([state().launch(games[2]), state().launch(games[2])]);
  assert.equal(state().games[0].playCount, 1);
  assert.equal(state().message, null);
});

test("a pending restore never overwrites a new folder for the same system", async () => {
  let resolve;
  const old = new Promise((r) => { resolve = r; });
  bridge.scanRoms = async (_, dir) => dir === "/local" ? old : [games[2]];
  const restoring = state().hydrate();
  await new Promise((done) => setImmediate(done));
  await state().scanFolder("gba", "/new");
  resolve([games[0]]);
  await restoring;
  assert.equal(state().romDirs.gba, "/new");
  assert.deepEqual(state().games.map((g) => g.id), ["gba:c"]);
});

test("rapid favorite changes are saved in order without overlapping writes", async () => {
  await state().hydrate();
  const writes = [];
  let writing = false;
  bridge.saveConfig = async (cfg) => {
    if (writing) throw new Error("overlapping save");
    writing = true;
    await Promise.resolve();
    writes.push(cfg.meta["gba:c"].favorite);
    writing = false;
  };
  state().toggleFavorite("gba:c");
  state().toggleFavorite("gba:c");
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(writes, [true, false]);
  assert.equal(state().message, null);
});
