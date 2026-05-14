export type DogType      = "shiba" | "husky";
export type PlayerNumber = 1 | 2;
export type GameScreen   = "lobby" | "waiting" | "countdown" | "playing" | "result";
export type DogState     = "idle" | "barking" | "max_bark" | "winning" | "losing";
export type GameMode     = "random" | "private_create" | "private_join";
export type CallStatus   = "idle" | "getting_mic" | "connecting" | "connected" | "failed";

export interface GameState {
  screen       : GameScreen;
  roomId       : string | null;
  playerNumber : PlayerNumber | null;
  myDog        : DogType | null;
  opponentDog  : DogType | null;
  progress     : number;
  countdown    : number | null;
  result       : GameResult | null;
  errorMessage : string | null;
  isPrivateRoom: boolean | null;
}

export interface GameResult {
  winner       : PlayerNumber;
  isWinner     : boolean;
  finalProgress: number;
  winnerDog    : DogType;
}

export interface VolumeData {
  volume    : number;
  isBarking : boolean;
  isMaxBark : boolean;
}

// ─── Socket events ───────────────────────────
export interface ServerToClientEvents {
  waiting              : (d: { message: string; queuePosition: number }) => void;
  room_created         : (d: { roomId: string; message: string }) => void;
  room_error           : (d: { message: string }) => void;
  matched              : (d: { roomId: string; playerNumber: PlayerNumber; dogType: DogType; opponentDogType: DogType; isPrivate: boolean }) => void;
  countdown            : (d: { count: number }) => void;
  game_start           : (d: { roomId: string; progress: number }) => void;
  progress_update      : (d: { progress: number; lastBarkerId: string; volume: number }) => void;
  game_over            : (d: GameResult) => void;
  opponent_disconnected: (d: { message: string }) => void;
  opponent_rematch_ready: () => void;
  // WebRTC signaling
  rtc_offer  : (d: { sdp: RTCSessionDescriptionInit }) => void;
  rtc_answer : (d: { sdp: RTCSessionDescriptionInit }) => void;
  rtc_ice    : (d: { candidate: RTCIceCandidateInit }) => void;
}

export interface ClientToServerEvents {
  join_queue      : () => void;
  cancel_queue    : () => void;
  create_room     : () => void;
  join_room       : (d: { roomId: string }) => void;
  bark_volume     : (d: { volume: number }) => void;
  rematch_private : () => void;
  rematch_random  : () => void;
  // WebRTC signaling
  rtc_offer  : (d: { sdp: RTCSessionDescriptionInit | null }) => void;
  rtc_answer : (d: { sdp: RTCSessionDescriptionInit | null }) => void;
  rtc_ice    : (d: { candidate: RTCIceCandidateInit }) => void;
}
