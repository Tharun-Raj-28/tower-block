
export enum GameMode {
  BATTLE_1V1 = '1v1 Live Battle',
  SURVIVAL = 'Survival',
  SPEED_STACK = 'Speed Stack'
}

export enum GameStatus {
  MENU = 'MENU',
  LOBBY = 'LOBBY',
  PLAYING = 'PLAYING',
  ENDED = 'ENDED'
}

export interface PlayerState {
  id: string;
  name: string;
  score: number;
  height: number;
  isAlive: boolean;
  color: string;
}

export type MultiplayerMessage = 
  | { type: 'PLAYER_JOINED'; player: PlayerState }
  | { type: 'SCORE_UPDATE'; playerId: string; score: number }
  | { type: 'PLAYER_CRASHED'; playerId: string }
  | { type: 'GAME_START'; mode: GameMode; startTime: number }
  | { type: 'SYNC_LOBBY'; players: PlayerState[] };
