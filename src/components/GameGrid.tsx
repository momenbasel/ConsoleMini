import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FolderPlus, RefreshCw, Star, SearchX, LibraryBig } from "lucide-react";
import { CONSOLE_BY_ID, type ConsoleId } from "@/lib/emulators";
import { useStore, type Game } from "@/lib/store";
import { playLabel, searchGames, selectGames, type GameFilter, type GameSort } from "@/lib/library";
import { bridge } from "@/lib/ipc";
import { Btn, Pill, GlowDot, paletteFromTitle } from "@/lib/ui";

const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export function GameGrid({ consoleId }: { consoleId?: ConsoleId }) {
  const c = consoleId && CONSOLE_BY_ID[consoleId];
  const { games, romDirs, search, scanFolder, setSearch, setView: navigate, setSelectedConsole } = useStore();
  const [emuOk, setEmuOk] = useState<boolean | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState(false);
  const [sort, setSort] = useState<GameSort>("recent");
  const [filter, setFilter] = useState<GameFilter>("all");
  const [view, setView] = useState<"grid" | "list">("grid");

  useEffect(() => {
    if (consoleId) bridge.checkEmulator(consoleId).then((r) => setEmuOk(r.installed));
  }, [consoleId]);

  const scan = async (existing?: string) => {
    if (!consoleId || scanning) return;
    setScanning(true);
    setScanError(false);
    try {
      const dir = existing ?? await bridge.pickRomDir(consoleId);
      if (dir) await scanFolder(consoleId, dir);
    } catch (error) {
      console.error("Library scan failed", error);
      setScanError(true);
    } finally {
      setScanning(false);
    }
  };

  const matches = useMemo(() => searchGames(games, search, consoleId), [games, consoleId, search]);
  const list = useMemo(() => selectGames(matches, filter, sort), [matches, filter, sort]);
  const totalMb = Math.round(list.reduce((sum, g) => sum + (g.size ?? 0), 0) / (1024 * 1024));
  const systems = new Set(list.map((g) => g.console)).size;
  const counts = {
    all: matches.length,
    favorites: matches.filter((g) => g.favorite).length,
    unplayed: matches.filter((g) => g.lastPlayed == null).length,
  };

  return (
    <div>
      {c && consoleId ? (
        <>
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE }}
            className="flex items-start justify-between gap-6 pb-6 mb-5 relative"
          >
            <div className="flex gap-5 items-center">
              <CartridgeIcon accent={c.accent} short={c.shortName} />
              <div>
                <div className="font-mono text-[10px] tracking-[0.24em] text-white/45 uppercase">
                  {c.vendor} · {c.year}
                </div>
                <h1
                  className="font-display stretch-wide uppercase leading-[1] mt-1.5"
                  style={{ fontSize: 40, fontWeight: 360, letterSpacing: "0.005em" }}
                >
                  {c.name}
                </h1>
                <div className="flex items-center gap-2.5 mt-3">
                  {emuOk ? (
                    <Pill accent="#d3fd50" filled>
                      ● {c.emulator.name.toUpperCase()} READY
                    </Pill>
                  ) : emuOk === false ? (
                    <Pill accent="#ff9f47">⚠ {c.emulator.name.toUpperCase()} MISSING</Pill>
                  ) : (
                    <Pill>CHECKING…</Pill>
                  )}
                  <span className="font-mono text-[10.5px] text-white/50">
                    {list.length} ROMS{list.length ? ` · ~${totalMb} MB` : ""}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              {romDirs[consoleId] && (
                <Btn variant="ghost" onClick={() => scan(romDirs[consoleId])} disabled={scanning}>
                  <RefreshCw className={"size-3 " + (scanning ? "animate-spin" : "")} />
                  {scanning ? "scanning…" : "Rescan"}
                </Btn>
              )}
              <Btn variant="primary" accent={c.accent} onClick={() => scan()} disabled={scanning}>
                <FolderPlus className="size-3.5" />
                Add ROM folder
              </Btn>
            </div>
            <div className="absolute bottom-0 left-0 right-0 hairline-fade" />
          </motion.div>

            {romDirs[consoleId] && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.4 }}
              className="flex items-center gap-2.5 px-[14px] py-2.5 rounded-[10px] mb-6 font-mono text-[11px] text-white/55 surface-deep"
            >
              <span className="text-white/35">ROM_PATH</span>
              <span className="text-white/20">/</span>
              <span className="truncate">{romDirs[consoleId]}</span>
              <span className="flex-1" />
              <span className="flex items-center gap-1.5" style={{ color: c.accent }}>
                <GlowDot color={c.accent} pulse size={5} />
                indexed
              </span>
            </motion.div>
          )}

          {scanError && (
            <p role="alert" className="mb-5 text-sm text-amber-300">
              Could not read that folder. Check drive access and try again. Your previous library is unchanged.
            </p>
          )}
        </>
      ) : (
        <div className="flex items-end justify-between pb-5 mb-5 border-b border-white/10">
          <div>
            <div className="font-mono text-xs text-white/60 uppercase">Across all systems</div>
            <h1 className="font-display stretch-wide uppercase text-4xl mt-2">
              {search.trim() ? "Search results" : "All games"}
            </h1>
          </div>
          <div role="status" className="text-right font-mono text-sm tabular-nums text-white/70">
            <span className="text-[#d3fd50]">{list.length} {list.length === 1 ? "title" : "titles"}</span>
            {list.length > 0 && <span> · {systems} {systems === 1 ? "system" : "systems"} · {totalMb.toLocaleString()} MB</span>}
          </div>
        </div>
      )}

      {matches.length > 0 && (
        <div className="flex flex-wrap gap-3 justify-between items-center mb-5">
          <div className="flex gap-1 items-center">
            {(["all", "favorites", "unplayed"] as const).map((id) => (
              <Chip key={id} active={filter === id} onClick={() => setFilter(id)} group="filter">
                <span className="capitalize">{id}</span>
                <span className="ml-1.5 tabular-nums text-[#d3fd50]">{counts[id]}</span>
              </Chip>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <div className="font-mono text-[10px] text-white/55 mr-1">SORT</div>
            <Chip active={sort === "recent"} onClick={() => setSort("recent")} group="sort">
              Recent
            </Chip>
            <Chip active={sort === "played"} onClick={() => setSort("played")} group="sort">
              Most played
            </Chip>
            <Chip active={sort === "az"} onClick={() => setSort("az")} group="sort">
              A–Z
            </Chip>
            <Chip active={sort === "size"} onClick={() => setSort("size")} group="sort">
              Size
            </Chip>
            <div className="flex items-center gap-0.5 p-[3px] rounded-[9px] surface-deep ml-2">
              <ViewToggle icon="grid" active={view === "grid"} onClick={() => setView("grid")} />
              <ViewToggle icon="list" active={view === "list"} onClick={() => setView("list")} />
            </div>
          </div>
        </div>
      )}

      {scanning && !list.length && c ? (
        <SkeletonGrid accent={c.accent} />
      ) : !list.length ? (
        !search.trim() && !matches.length && c ? (
          <EmptyState consoleName={c.name} accent={c.accent} onPick={() => scan()} />
        ) : (
          <div className="p-12 text-center surface">
            {matches.length || search.trim() ? (
              <>
                <SearchX className="size-7 text-white/60 mx-auto mb-4" />
                <h2 className="font-display uppercase text-xl mb-2">
                  {matches.length ? `No ${filter === "favorites" ? "favorites" : "unplayed games"} here` : "No matching games"}
                </h2>
                <p className="text-sm text-white/60 mb-5">
                  {matches.length && filter === "favorites" ? "Select the star on a game to keep it here." : "Try another title or system."}
                </p>
                <Btn onClick={() => { setFilter("all"); if (!matches.length) setSearch(""); }}>
                  {matches.length ? "Show all games" : "Clear search"}
                </Btn>
              </>
            ) : (
              <>
                <LibraryBig className="size-7 text-[#d3fd50] mx-auto mb-4" />
                <h2 className="font-display uppercase text-xl mb-2">Your library is empty</h2>
                <p className="text-sm text-white/60 mb-5">Choose a system to add your first ROM folder.</p>
                <Btn onClick={() => { setSelectedConsole("all"); navigate("library"); }}>Choose a system</Btn>
              </>
            )}
          </div>
        )
      ) : view === "grid" ? (
        <div className="grid grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-5">
          {list.map((g, i) => (
            <GameCard
              key={g.id}
              g={g}
              accent={CONSOLE_BY_ID[g.console].accent}
              highlight={i === 0 && sort === "recent" && g.lastPlayed != null}
              index={i}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden surface">
          {list.map((g, i) => (
            <GameRow key={g.id} g={g} accent={CONSOLE_BY_ID[g.console].accent} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function Chip({
  children,
  active,
  onClick,
  group,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  group: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      data-focusable
      className="relative inline-flex items-center h-8 px-3 rounded-full text-xs font-medium focus-ring"
      style={{ color: active ? "white" : "rgba(255,255,255,0.7)", transition: "color 0.25s" }}
    >
      {active && (
        <motion.span
          layoutId={`chip-${group}`}
          transition={{ type: "spring", stiffness: 500, damping: 38 }}
          className="absolute inset-0 rounded-full"
          style={{
            background: "rgba(255,255,255,0.09)",
            border: "1px solid rgba(255,255,255,0.13)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.07)",
          }}
        />
      )}
      <span className="relative z-10">{children}</span>
    </button>
  );
}

function ViewToggle({
  icon,
  active,
  onClick,
}: {
  icon: "grid" | "list";
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      data-focusable
      className="relative w-8 h-[24px] rounded-[7px] grid place-items-center focus-ring"
      style={{ color: active ? "white" : "rgba(255,255,255,0.4)", transition: "color 0.25s" }}
      aria-label={`${icon} view`}
      title={icon}
    >
      {active && (
        <motion.span
          layoutId="view-toggle"
          transition={{ type: "spring", stiffness: 500, damping: 38 }}
          className="absolute inset-0 rounded-[7px]"
          style={{ background: "rgba(255,255,255,0.1)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08)" }}
        />
      )}
      <span className="relative z-10">
        {icon === "grid" ? (
          <svg width="11" height="11" viewBox="0 0 10 10" fill="currentColor">
            <rect x="0" y="0" width="4" height="4" rx="0.8" />
            <rect x="6" y="0" width="4" height="4" rx="0.8" />
            <rect x="0" y="6" width="4" height="4" rx="0.8" />
            <rect x="6" y="6" width="4" height="4" rx="0.8" />
          </svg>
        ) : (
          <svg width="11" height="11" viewBox="0 0 10 10" fill="currentColor">
            <rect x="0" y="1" width="10" height="1.5" rx="0.75" />
            <rect x="0" y="4.25" width="10" height="1.5" rx="0.75" />
            <rect x="0" y="7.5" width="10" height="1.5" rx="0.75" />
          </svg>
        )}
      </span>
    </button>
  );
}

function CartridgeIcon({ accent, short }: { accent: string; short: string }) {
  return (
    <motion.div
      className="relative flex-shrink-0"
      whileHover={{ rotate: -2, y: -3 }}
      transition={{ type: "spring", stiffness: 300, damping: 18 }}
      style={{
        width: 74,
        height: 80,
        borderRadius: 10,
        background: `linear-gradient(170deg, ${accent} 0%, ${accent}77 100%)`,
        boxShadow: `0 16px 36px -10px ${accent}55, inset 0 1px 0 rgba(255,255,255,0.35)`,
        border: "1px solid rgba(255,255,255,0.22)",
      }}
    >
      {/* label */}
      <div
        className="absolute grid place-items-center font-display font-black stretch-wide"
        style={{
          top: 9,
          left: 11,
          right: 11,
          bottom: 30,
          borderRadius: 5,
          background: "linear-gradient(180deg, #0d0f15, #090b10)",
          border: "1px solid rgba(0,0,0,0.5)",
          boxShadow: "inset 0 1px 3px rgba(0,0,0,0.6)",
          fontSize: 13,
          color: accent,
          letterSpacing: "0.06em",
          textShadow: `0 0 10px ${accent}`,
        }}
      >
        {short}
      </div>
      {/* grip ridges */}
      <div className="absolute flex gap-[3px]" style={{ bottom: 8, left: "50%", transform: "translateX(-50%)" }}>
        {[0, 1, 2].map((i) => (
          <span key={i} style={{ width: 3, height: 12, borderRadius: 2, background: "rgba(0,0,0,0.3)" }} />
        ))}
      </div>
    </motion.div>
  );
}

function FavoriteButton({ game }: { game: Game }) {
  return (
    <button
      data-focusable
      aria-label={`Favorite ${game.title}`}
      aria-pressed={!!game.favorite}
      title={game.favorite ? "Remove from favorites" : "Add to favorites"}
      className="size-8 grid place-items-center bg-black/70 text-white/80 hover:text-white aria-pressed:text-[#d3fd50] border border-white/20 rounded-full focus-ring"
      onClick={() => useStore.getState().toggleFavorite(game.id)}
    >
      <Star className="size-4" fill={game.favorite ? "currentColor" : "none"} />
    </button>
  );
}

function GameCard({ g, accent, highlight, index }: { g: Game; accent: string; highlight?: boolean; index: number }) {
  const busy = useStore((state) => state.launching === g.id);
  const [hover, setHover] = useState(false);
  const [a, b, cc] = paletteFromTitle(g.title);
  return (
    <div className="min-w-0 relative">
      <motion.button
        aria-label={`Play ${g.title} on ${g.console.toUpperCase()}`}
        title={g.title}
        onClick={() => useStore.getState().launch(g)}
        disabled={busy}
        data-focusable
        initial={{ opacity: 0, y: 22 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.06 + Math.min(index, 11) * 0.04, duration: 0.45, ease: EASE }}
        onHoverStart={() => setHover(true)}
        onHoverEnd={() => setHover(false)}
        whileTap={{ scale: 0.97 }}
        className="group text-left w-full flex flex-col gap-2.5 focus-ring"
        style={{ cursor: busy ? "wait" : "pointer" }}
      >
        <div
          className="relative overflow-hidden w-full"
          style={{
            aspectRatio: "3/4",
            borderRadius: 3,
            background: `linear-gradient(160deg, ${a} 0%, ${cc || b} 100%)`,
            border: `1px solid ${highlight ? accent : hover ? `${accent}70` : "rgba(255,255,255,0.08)"}`,
            boxShadow: highlight
              ? `0 0 0 1px ${accent}55`
              : hover
              ? `0 0 26px ${accent}1e`
              : "none",
            transform: hover ? "translateY(-4px)" : "translateY(0)",
            transition: "transform 0.35s var(--ease-glide), box-shadow 0.35s var(--ease-glide), border-color 0.35s var(--ease-glide)",
          }}
        >
          <div className="absolute inset-0 scanlines-strong" />
          <div className="crt-sweep" style={{ opacity: hover ? 1 : 0.4, transition: "opacity 0.4s" }} />
          <div className="absolute top-2 left-2.5 font-mono text-[8.5px] tracking-[0.18em] text-white/50">
            № {String(index + 1).padStart(3, "0")}
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="font-display font-black stretch-narrow uppercase text-center text-white"
              style={{
                fontSize: 34,
                textShadow: "0 2px 0 rgba(0,0,0,0.3), 0 0 40px rgba(0,0,0,0.5)",
                mixBlendMode: "overlay",
                padding: "0 14px",
                lineHeight: 0.95,
              }}
            >
              {g.title.split(":")[0].slice(0, 14)}
            </div>
          </div>
          <div
            className="absolute left-0 right-0 bottom-0 px-3 py-2.5"
            style={{ background: "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.88) 100%)" }}
          >
            <div className="flex items-center justify-between gap-2 font-mono text-[11px] uppercase">
              <span>{busy ? "Starting…" : "Play"}</span>
              <span className="text-white/80 tabular-nums">{playLabel(g)}</span>
            </div>
          </div>
          {highlight && (
            <div
              className="absolute top-7 left-2.5 font-mono text-[9px] tracking-[0.18em] font-bold px-1.5 py-[2.5px]"
              style={{ color: "#0a0b05", background: accent }}
            >
              LATEST
            </div>
          )}
          <AnimatePresence>
            {busy && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 grid place-items-center"
                style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(2px)" }}
              >
                <div className="flex flex-col items-center gap-2">
                  <motion.div
                    className="w-8 h-8 rounded-full"
                    style={{ border: `2px solid ${accent}40`, borderTopColor: accent }}
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }}
                  />
                  <span className="font-mono text-[9px] tracking-[0.2em] text-white/80">BOOTING</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="w-full">
          <div className="text-[14px] font-medium leading-tight truncate">{g.title}</div>
          <div className="font-mono text-[9.5px] tracking-[0.1em] text-white/40 mt-1 flex items-center gap-1.5">
            <GlowDot color={accent} size={5} />
            <span>{g.console.toUpperCase()}</span>
            <span className="text-white/20">·</span>
            <span>{CONSOLE_BY_ID[g.console].emulator.name}</span>
          </div>
        </div>
      </motion.button>
      <div className="absolute top-2 right-2">
        <FavoriteButton game={g} />
      </div>
    </div>
  );
}

function GameRow({ g, accent, index }: { g: Game; accent: string; index: number }) {
  const busy = useStore((state) => state.launching === g.id);
  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.05 + Math.min(index, 15) * 0.03, duration: 0.35, ease: EASE }}
      className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-white/[0.035]"
      style={{ borderBottom: "1px solid rgba(255,255,255,0.045)" }}
    >
      <GlowDot color={accent} />
      <span className="font-mono text-[10px] text-white/45 w-10 tracking-[0.1em]">{g.console.toUpperCase()}</span>
      <span className="flex-1 text-[13.5px] truncate font-medium">{g.title}</span>
      <span className="font-mono text-xs tabular-nums text-white/65">{playLabel(g)}</span>
      <span className="font-mono text-xs tabular-nums text-white/65 w-24 text-right">
        {g.size ? `${(g.size / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB` : "Unknown"}
      </span>
      <FavoriteButton game={g} />
      <Btn
        variant="primary"
        size="sm"
        accent={accent}
        onClick={() => useStore.getState().launch(g)}
        title={`Play ${g.title}`}
        disabled={busy}
      >
        {busy ? "…" : "Play"}
      </Btn>
    </motion.div>
  );
}

function SkeletonGrid({ accent }: { accent: string }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
      {Array.from({ length: 8 }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: i * 0.05 }}
          className="flex flex-col gap-2.5"
        >
          <div
            className="relative overflow-hidden"
            style={{ aspectRatio: "3/4", borderRadius: 3, background: "rgba(255,255,255,0.035)", border: "1px solid rgba(255,255,255,0.05)" }}
          >
            <motion.div
              className="absolute top-0 bottom-0 w-1/2"
              style={{ background: `linear-gradient(100deg, transparent, ${accent}14, transparent)` }}
              animate={{ x: ["-100%", "220%"] }}
              transition={{ repeat: Infinity, duration: 1.4, delay: i * 0.12, ease: "easeInOut" }}
            />
          </div>
          <div className="h-3 rounded w-3/4" style={{ background: "rgba(255,255,255,0.05)" }} />
          <div className="h-2 rounded w-1/3" style={{ background: "rgba(255,255,255,0.035)" }} />
        </motion.div>
      ))}
    </div>
  );
}

function EmptyState({ consoleName, accent, onPick }: { consoleName: string; accent: string; onPick: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE }}
      className="p-12 text-center relative overflow-hidden surface"
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: `radial-gradient(60% 80% at 50% 0%, ${accent}10 0%, transparent 60%)` }}
      />
      <div
        className="mx-auto w-12 h-12 grid place-items-center mb-5 relative"
        style={{
          border: `1px solid ${accent}35`,
          background: `${accent}0d`,
          boxShadow: `0 0 30px ${accent}18`,
          color: accent,
        }}
      >
        <FolderPlus className="size-5" />
      </div>
      <h3 className="font-display font-black stretch-wide uppercase text-[22px] relative">No {consoleName} yet</h3>
      <p className="text-white/45 mt-2.5 text-[13.5px] max-w-sm mx-auto leading-relaxed relative">
        Point ConsoleMini at a folder of ROMs — we index them and hand the selected title to {consoleName}. We never
        bundle copyrighted content.
      </p>
      <div className="mt-6 relative">
        <Btn variant="primary" size="lg" accent={accent} onClick={onPick}>
          <FolderPlus className="size-4" /> Choose ROM folder
        </Btn>
      </div>
    </motion.div>
  );
}
