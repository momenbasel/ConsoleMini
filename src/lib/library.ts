import { CONSOLE_BY_ID, type ConsoleId } from "./emulators";
import type { Game } from "./store";

export type GameSort = "recent" | "az" | "size" | "played";
export type GameFilter = "all" | "favorites" | "unplayed";

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function searchGames(games: Game[], search: string, consoleId?: ConsoleId) {
  const terms = normalize(search).split(/\s+/).filter(Boolean);
  return games.filter((g) => {
    if (consoleId && g.console !== consoleId) return false;
    if (!terms.length) return true;
    const c = CONSOLE_BY_ID[g.console];
    const text = normalize(`${g.title} ${c.id} ${c.name} ${c.shortName}`);
    return terms.every((term) => text.includes(term));
  });
}

export function selectGames(games: Game[], filter: GameFilter, sort: GameSort) {
  const selected = games.filter((g) =>
    filter === "favorites" ? g.favorite : filter === "unplayed" ? g.lastPlayed == null : true
  );
  return selected.sort((a, b) => {
    const order =
      sort === "recent" ? (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0) :
      sort === "size" ? (b.size ?? 0) - (a.size ?? 0) :
      sort === "played" ? (b.playCount ?? 0) - (a.playCount ?? 0) : 0;
    return order || a.title.localeCompare(b.title, undefined, { numeric: true }) || a.id.localeCompare(b.id);
  });
}

export function playLabel(game: Game) {
  if (!game.playCount) return game.lastPlayed == null ? "Unplayed" : "Played";
  return game.playCount === 1 ? "1 launch" : `${game.playCount} launches`;
}
