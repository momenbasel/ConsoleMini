import { create } from "zustand";
import { CONSOLE_BY_ID, type ConsoleId } from "./emulators";
import { bridge } from "./ipc";

interface GameMeta {
  lastPlayed?: number;
  playCount?: number;
  favorite?: boolean;
}

export interface Game extends GameMeta {
  id: string;
  console: ConsoleId;
  title: string;
  path: string;
  size?: number;
  cover?: string;
}

interface UIState {
  selectedConsole: ConsoleId | "all";
  setSelectedConsole: (c: ConsoleId | "all") => void;
  search: string;
  setSearch: (s: string) => void;
  games: Game[];
  meta: Record<string, GameMeta>;
  scanFolder: (c: ConsoleId, dir: string) => Promise<void>;
  toggleFavorite: (id: string) => void;
  romDirs: Record<ConsoleId, string | undefined>;
  hydrate: () => Promise<void>;
  launch: (game: Game) => Promise<void>;
  launching: string | null;
  message: string | null;
  dismissMessage: () => void;
  controllerConnected: boolean;
  setControllerConnected: (b: boolean) => void;
  view: "library" | "games" | "settings" | "recent";
  setView: (v: "library" | "games" | "settings" | "recent") => void;
}

let saving = Promise.resolve();

function persist() {
  const { romDirs, meta } = useStore.getState();
  saving = saving.then(() => bridge.saveConfig({ romDirs, meta })).catch((error) => {
    console.error("saveConfig failed", error);
    useStore.setState({ message: "Could not save your library. Check disk space and folder permissions." });
  });
}

function updateMeta(id: string, change: GameMeta) {
  useStore.setState((state) => ({
    games: state.games.map((game) => game.id === id ? { ...game, ...change } : game),
    meta: { ...state.meta, [id]: { ...state.meta[id], ...change } },
  }));
  persist();
}

function indexGames(consoleId: ConsoleId, files: Awaited<ReturnType<typeof bridge.scanRoms>>, meta: UIState["meta"]) {
  return files.map((file) => ({
    ...file,
    console: consoleId,
    lastPlayed: meta[file.id]?.lastPlayed,
    playCount: meta[file.id]?.playCount,
    favorite: meta[file.id]?.favorite === true,
  }));
}

export const useStore = create<UIState>((set, get) => ({
  selectedConsole: "all",
  setSelectedConsole: (c) => set({ selectedConsole: c, search: "" }),
  search: "",
  setSearch: (s) => set({ search: s }),
  games: [],
  meta: {},
  romDirs: {} as UIState["romDirs"],
  scanFolder: async (consoleId, dir) => {
    const files = await bridge.scanRoms(consoleId, dir);
    set((state) => ({
      romDirs: { ...state.romDirs, [consoleId]: dir },
      games: [
        ...state.games.filter((game) => game.console !== consoleId),
        ...indexGames(consoleId, files, state.meta),
      ],
    }));
    persist();
  },
  toggleFavorite: (id) => updateMeta(id, { favorite: !get().meta[id]?.favorite }),
  hydrate: async () => {
    let cfg: Record<string, unknown> = {};
    try {
      cfg = await bridge.loadConfig();
    } catch (e) {
      console.error("loadConfig failed", e);
    }
    const saved = (cfg.romDirs as Record<string, string | undefined>) || {};
    // Only keep entries for known consoles - a hand-edited or corrupted config
    // could carry bogus IDs that would crash scanRoms in the main process.
    const dirs = Object.entries(saved).filter(
      ([id, dir]) => typeof dir === "string" && dir.length > 0 && Object.hasOwn(CONSOLE_BY_ID, id)
    ) as [ConsoleId, string][];
    const romDirs = Object.fromEntries(dirs) as Record<ConsoleId, string | undefined>;
    set((state) => ({
      romDirs: { ...romDirs, ...state.romDirs },
      meta: { ...(cfg.meta as UIState["meta"]), ...state.meta },
    }));
    for (const [consoleId, dir] of dirs) {
      try {
        const files = await bridge.scanRoms(consoleId, dir);
        set((state) => {
          if (state.romDirs[consoleId] !== dir || state.games.some((g) => g.console === consoleId)) return state;
          return { games: [...state.games, ...indexGames(consoleId, files, state.meta)] };
        });
      } catch (e) {
        console.error("rescan failed for", consoleId, e);
        set({ message: `Could not read the ${CONSOLE_BY_ID[consoleId].name} folder. Reconnect the drive and rescan.` });
      }
    }
  },
  launching: null,
  message: null,
  dismissMessage: () => set({ message: null }),
  launch: async (game) => {
    if (get().launching) return;
    set({ launching: game.id, message: null });
    try {
      const result = await bridge.launch(game.console, game.path);
      if (!result.ok) throw new Error(result.error || "Failed to start emulator");
      updateMeta(game.id, { lastPlayed: Date.now(), playCount: (get().meta[game.id]?.playCount ?? 0) + 1 });
    } catch (error) {
      console.error("Launch failed", error);
      const emulator = CONSOLE_BY_ID[game.console].emulator.name;
      set({ message: `Could not start ${game.title}. Check ${emulator} in Settings and confirm the ROM is available.` });
    } finally {
      set({ launching: null });
    }
  },
  controllerConnected: false,
  setControllerConnected: (b) => set({ controllerConnected: b }),
  view: "library",
  setView: (v) => set({ view: v, search: "" }),
}));
