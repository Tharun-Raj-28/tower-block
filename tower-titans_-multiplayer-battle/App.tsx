
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GameMode, GameStatus, PlayerState, MultiplayerMessage } from './types';
import { TowerEngine } from './engine/TowerEngine';
import { MODE_CONFIGS, COLORS } from './constants';
import { getGameCommentary } from './services/geminiService';

const App: React.FC = () => {
  const [status, setStatus] = useState<GameStatus>(GameStatus.MENU);
  const [roomID, setRoomID] = useState<string>("");
  const [joinCode, setJoinCode] = useState<string>("");
  const [selectedMode, setSelectedMode] = useState<GameMode>(GameMode.BATTLE_1V1);
  
  // Local Player
  const [player1, setPlayer1] = useState<PlayerState>({
    id: Math.random().toString(36).substr(2, 9),
    name: 'Titan_' + Math.floor(Math.random() * 999),
    score: 0, height: 0, isAlive: true, color: COLORS.PRIMARY
  });

  // Remote Player (from BroadcastChannel)
  const [player2, setPlayer2] = useState<PlayerState | null>(null);
  
  const [lobbyPlayers, setLobbyPlayers] = useState<PlayerState[]>([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [commentary, setCommentary] = useState("Awaiting competitors...");
  
  const p1ContainerRef = useRef<HTMLDivElement>(null);
  const p2ContainerRef = useRef<HTMLDivElement>(null);
  const p1EngineRef = useRef<TowerEngine | null>(null);
  const p2EngineRef = useRef<TowerEngine | null>(null);
  const timerRef = useRef<number | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  // Gemini Commentary
  const triggerCommentary = useCallback(async (event: string) => {
    const p2Score = player2?.score || 0;
    const text = await getGameCommentary(selectedMode, player1.score, p2Score, event);
    setCommentary(text);
  }, [selectedMode, player1.score, player2, player1.name]);

  // Handle Multi-tab sync
  useEffect(() => {
    if (roomID) {
      const channel = new BroadcastChannel(`tower-titans-room-${roomID}`);
      channelRef.current = channel;

      channel.onmessage = (event: MessageEvent<MultiplayerMessage>) => {
        const msg = event.data;
        switch (msg.type) {
          case 'PLAYER_JOINED':
            if (msg.player.id !== player1.id) {
              setPlayer2(msg.player);
              triggerCommentary(`${msg.player.name} joined the arena!`);
              // Send my info back to the newcomer
              channel.postMessage({ type: 'SYNC_LOBBY', players: [player1] });
            }
            break;
          case 'SYNC_LOBBY':
            const other = msg.players.find(p => p.id !== player1.id);
            if (other) setPlayer2(other);
            break;
          case 'SCORE_UPDATE':
            if (msg.playerId !== player1.id) {
              setPlayer2(prev => prev ? { ...prev, score: msg.score } : null);
              if (p2EngineRef.current) p2EngineRef.current.placeBlock(); // Sync visual
            }
            break;
          case 'PLAYER_CRASHED':
            if (msg.playerId !== player1.id) {
              setPlayer2(prev => prev ? { ...prev, isAlive: false } : null);
            }
            break;
          case 'GAME_START':
            if (status !== GameStatus.PLAYING) {
              setSelectedMode(msg.mode);
              startGame(false); // Don't broadcast again
            }
            break;
        }
      };

      // Announce arrival
      channel.postMessage({ type: 'PLAYER_JOINED', player: player1 });

      return () => channel.close();
    }
  }, [roomID]);

  const createRoom = () => {
    const id = Math.random().toString(36).substring(2, 8).toUpperCase();
    setRoomID(id);
    setStatus(GameStatus.LOBBY);
  };

  const joinRoom = () => {
    if (joinCode.length < 3) return;
    setRoomID(joinCode.toUpperCase());
    setStatus(GameStatus.LOBBY);
  };

  const startGame = (shouldBroadcast = true) => {
    const config = MODE_CONFIGS[selectedMode];
    setTimeLeft(config.timeLimit);
    setPlayer1(prev => ({ ...prev, score: 0, isAlive: true }));
    setPlayer2(prev => prev ? { ...prev, score: 0, isAlive: true } : null);
    setStatus(GameStatus.PLAYING);
    
    if (shouldBroadcast && channelRef.current) {
      channelRef.current.postMessage({ type: 'GAME_START', mode: selectedMode, startTime: Date.now() });
    }

    if (config.timeLimit > 0) {
      timerRef.current = window.setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            handleGameOver('Time ran out!');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  };

  const handleGameOver = (reason: string) => {
    setStatus(GameStatus.ENDED);
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    triggerCommentary(`Battle ended: ${reason}`);
  };

  useEffect(() => {
    if (status === GameStatus.PLAYING) {
      if (p1ContainerRef.current) {
        p1EngineRef.current = new TowerEngine(
          p1ContainerRef.current,
          (s) => {
            setPlayer1(prev => ({ ...prev, score: s }));
            channelRef.current?.postMessage({ type: 'SCORE_UPDATE', playerId: player1.id, score: s });
            if (selectedMode === GameMode.BATTLE_1V1 && s >= MODE_CONFIGS[selectedMode].targetHeight) {
              handleGameOver('You reached the peak!');
            }
          },
          () => {
            setPlayer1(prev => ({ ...prev, isAlive: false }));
            channelRef.current?.postMessage({ type: 'PLAYER_CRASHED', playerId: player1.id });
            if (selectedMode === GameMode.SURVIVAL) handleGameOver('Your tower fell!');
          }
        );
      }

      if (p2ContainerRef.current) {
        // Opponent visual engine
        p2EngineRef.current = new TowerEngine(
          p2ContainerRef.current,
          () => {}, // Local listener not needed for remote player
          () => setPlayer2(prev => prev ? { ...prev, isAlive: false } : null)
        );
      }
    }

    return () => {
      p1EngineRef.current?.destroy();
      p2EngineRef.current?.destroy();
    };
  }, [status]);

  const handleAction = () => {
    if (status === GameStatus.PLAYING && p1EngineRef.current && player1.isAlive) {
      p1EngineRef.current.placeBlock();
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleAction();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status, player1.isAlive]);

  return (
    <div className="relative w-full h-screen bg-slate-950 text-white overflow-hidden flex flex-col select-none">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-violet-900/20 via-transparent to-black pointer-events-none" />

      {/* HUD */}
      {status === GameStatus.PLAYING && (
        <div className="absolute top-0 left-0 w-full z-20 flex justify-between items-center p-6 bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex flex-col">
            <span className="text-xs uppercase tracking-[0.2em] text-violet-400 font-bold">{player1.name} (YOU)</span>
            <span className="text-5xl font-bold text-glow">{player1.score}</span>
          </div>
          
          <div className="flex flex-col items-center">
            <span className="text-xs uppercase tracking-widest text-slate-500 font-bold mb-1">ROOM: {roomID}</span>
            <div className="px-6 py-2 bg-violet-600/20 border border-violet-500/30 rounded-full text-sm font-medium backdrop-blur-md">
              {commentary}
            </div>
          </div>

          <div className="flex flex-col items-end">
            <span className="text-xs uppercase tracking-[0.2em] text-pink-400 font-bold">{player2?.name || 'WAITING...'}</span>
            <span className="text-5xl font-bold text-glow text-pink-500">{player2?.score || 0}</span>
          </div>
        </div>
      )}

      {/* Game Screens */}
      {status === GameStatus.MENU && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 backdrop-blur-sm">
          <div className="text-center mb-12 animate-in fade-in zoom-in duration-700">
            <h1 className="text-8xl font-black mb-2 tracking-tighter italic text-transparent bg-clip-text bg-gradient-to-br from-violet-400 to-pink-600">
              TITANS
            </h1>
            <p className="text-slate-400 tracking-[0.8em] uppercase text-sm font-light">Multiplayer Arena</p>
          </div>
          
          <div className="w-full max-w-md space-y-4">
            <button 
              onClick={createRoom}
              className="w-full py-5 bg-gradient-to-r from-violet-600 to-indigo-600 rounded-2xl font-black text-xl hover:scale-[1.02] transition-transform shadow-xl shadow-violet-900/20"
            >
              CREATE NEW ROOM
            </button>
            <div className="flex gap-2">
              <input 
                type="text" 
                placeholder="ENTER ROOM CODE..."
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="flex-1 bg-white/5 border border-white/10 rounded-2xl px-6 font-bold tracking-widest focus:outline-none focus:border-violet-500 transition-colors uppercase"
              />
              <button 
                onClick={joinRoom}
                className="px-8 py-5 bg-white/10 hover:bg-white/20 rounded-2xl font-bold transition-all"
              >
                JOIN
              </button>
            </div>
          </div>
        </div>
      )}

      {status === GameStatus.LOBBY && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 bg-slate-950/90 backdrop-blur-2xl">
          <div className="text-center mb-10">
            <p className="text-violet-400 text-xs uppercase tracking-[0.4em] mb-2 font-bold">Share this code with friends</p>
            <h2 className="text-6xl font-black tracking-widest text-white border-b-4 border-violet-500 inline-block px-4 pb-2">{roomID}</h2>
          </div>

          <div className="w-full max-w-4xl grid grid-cols-2 gap-8 mb-12">
            <div className="p-8 rounded-3xl bg-white/5 border border-violet-500/20 flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-violet-600 mb-4 flex items-center justify-center text-2xl font-bold">YOU</div>
              <span className="text-xl font-bold">{player1.name}</span>
              <span className="text-xs text-green-400 uppercase mt-2">READY</span>
            </div>
            <div className="p-8 rounded-3xl bg-white/5 border border-pink-500/20 flex flex-col items-center justify-center">
              {player2 ? (
                <>
                  <div className="w-16 h-16 rounded-full bg-pink-600 mb-4 flex items-center justify-center text-2xl font-bold">?</div>
                  <span className="text-xl font-bold">{player2.name}</span>
                  <span className="text-xs text-green-400 uppercase mt-2">CONNECTED</span>
                </>
              ) : (
                <div className="animate-pulse flex flex-col items-center">
                  <div className="w-16 h-16 rounded-full bg-white/10 mb-4" />
                  <span className="text-slate-500 font-bold uppercase tracking-widest text-xs">Waiting for rival...</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-6">
            <div className="flex gap-4">
              {Object.values(GameMode).map(m => (
                <button 
                  key={m}
                  onClick={() => setSelectedMode(m)}
                  className={`px-6 py-3 rounded-full border transition-all text-xs font-bold uppercase tracking-widest ${selectedMode === m ? 'border-violet-500 bg-violet-500/20 text-white' : 'border-white/10 text-slate-500'}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <button 
              disabled={!player2}
              onClick={() => startGame(true)}
              className={`px-16 py-5 rounded-full font-black text-2xl transition-all ${player2 ? 'bg-violet-600 hover:bg-violet-500 shadow-xl shadow-violet-900/40' : 'bg-white/5 text-slate-600 cursor-not-allowed'}`}
            >
              BATTLE START
            </button>
          </div>
        </div>
      )}

      {/* Main Gameport */}
      <div 
        className={`flex-1 flex transition-all duration-1000 ${status === GameStatus.PLAYING ? 'scale-100' : 'scale-110 blur-xl opacity-20'}`} 
        onClick={handleAction}
      >
        <div ref={p1ContainerRef} className="flex-1 h-full border-r border-white/5 relative">
          {!player1.isAlive && (
            <div className="absolute inset-0 bg-red-950/60 flex items-center justify-center z-10 backdrop-blur-sm">
              <span className="text-6xl font-black text-red-500 tracking-tighter italic animate-pulse">CRASHED</span>
            </div>
          )}
        </div>
        <div ref={p2ContainerRef} className="flex-1 h-full relative opacity-60">
          {!player2?.isAlive && player2 && (
            <div className="absolute inset-0 bg-red-950/60 flex items-center justify-center z-10 backdrop-blur-sm">
              <span className="text-6xl font-black text-red-500 tracking-tighter italic animate-pulse">CRASHED</span>
            </div>
          )}
        </div>
      </div>

      {/* End Screen */}
      {status === GameStatus.ENDED && (
        <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center bg-slate-950/95 p-6 backdrop-blur-3xl animate-in fade-in duration-500">
          <h2 className="text-7xl font-black mb-8 italic tracking-tighter">
            {player1.score > (player2?.score || 0) ? "VICTORIOUS" : "TITAN FALL"}
          </h2>
          <div className="flex items-center gap-20 mb-12">
            <div className="text-center">
              <p className="text-xs text-violet-400 font-bold uppercase mb-2">Your Score</p>
              <p className="text-8xl font-black">{player1.score}</p>
            </div>
            <div className="w-px h-24 bg-white/10" />
            <div className="text-center">
              <p className="text-xs text-pink-400 font-bold uppercase mb-2">Rival Score</p>
              <p className="text-8xl font-black text-white/20">{player2?.score || 0}</p>
            </div>
          </div>
          <div className="flex gap-4">
             <button onClick={() => setStatus(GameStatus.MENU)} className="px-10 py-4 bg-white/5 rounded-2xl font-bold border border-white/10 hover:bg-white/10">MENU</button>
             <button onClick={() => startGame(true)} className="px-10 py-4 bg-violet-600 rounded-2xl font-bold hover:bg-violet-500 shadow-xl shadow-violet-900/40">REMATCH</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
