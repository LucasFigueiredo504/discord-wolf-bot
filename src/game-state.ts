import { Collection, User } from "discord.js";
import { GameState } from "./types";

class GameStateManager {
  private static instance: GameStateManager;
  private activeGames: Collection<string, GameState>;
  private actionCooldowns: Map<string, number>;

  private constructor() {
    this.activeGames = new Collection();
    this.actionCooldowns = new Map();
  }

  public static getInstance(): GameStateManager {
    if (!GameStateManager.instance) {
      GameStateManager.instance = new GameStateManager();
    }
    return GameStateManager.instance;
  }

  removePlayer(channelId: string, playerId: string): boolean {
    const game = this.activeGames.get(channelId);
    return game?.players.delete(playerId) ?? false;
  }

  getGame(channelId: string): GameState | undefined {
    return this.activeGames.get(channelId);
  }

  setGame(channelId: string, gameState: GameState): void {
    this.activeGames.set(channelId, gameState);
  }

  removeGame(channelId: string): void {
    this.activeGames.delete(channelId);
  }

  hasGame(channelId: string): boolean {
    return this.activeGames.has(channelId);
  }

  tryBeginAction(channelId: string, userId: string, action: string, milliseconds = 1000): boolean {
    const key = `${channelId}:${userId}:${action}`;
    const expiresAt = this.actionCooldowns.get(key);
    const now = Date.now();
    if (expiresAt && expiresAt > now) {
      return false;
    }
    this.actionCooldowns.set(key, now + milliseconds);
    return true;
  }
}

const gameManager = GameStateManager.getInstance();
export default gameManager;
