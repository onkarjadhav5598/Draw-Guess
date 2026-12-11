import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useSocket } from '../socket/useSocket';

const GameContext = createContext(null);

export function GameProvider({ roomCode, children }) {
  const socket = useSocket();
  const playerId = sessionStorage.getItem('playerId');
  const displayName = sessionStorage.getItem('displayName') ?? 'Player';

  const [players, setPlayers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [phase, setPhase] = useState('lobby');
  const [drawerId, setDrawerId] = useState(null);
  const [wordOptions, setWordOptions] = useState([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [roundNumber, setRoundNumber] = useState(0);
  const [roundEnd, setRoundEnd] = useState(null);
  const [gameEnd, setGameEnd] = useState(null);
  const [revealedWord, setRevealedWord] = useState('');
  const [word, setWord] = useState('');
  const [wordLength, setWordLength] = useState(0);
  const [isHost, setIsHost] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [connected, setConnected] = useState(socket.connected);

  const isDrawer = drawerId === playerId;
  const me = players.find((p) => p.id === playerId);
  const hasGuessed = me?.hasGuessed ?? false;

  const addMessage = useCallback((msg) => {
    setMessages((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, ...msg }]);
  }, []);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    const onPlayers = (data) => {
      const list = data.players ?? data;
      setPlayers(Array.isArray(list) ? list : []);
      if (data.hostId !== undefined) {
        setIsHost(data.hostId === playerId);
      }
    };

    const onRoundStart = (data) => {
      setPhase(data.wordOptions?.length ? 'choosing' : 'drawing');
      setDrawerId(data.drawerId ?? null);
      setWordOptions(data.wordOptions ?? []);
      setTimeLeft(data.timeLeft ?? 80);
      setRoundNumber(data.roundNumber ?? 0);
      setRoundEnd(null);
      setRevealedWord('');
      setWord('');
      setWordLength(0);
      setMessages([]);
    };

    const onGuess = (data) => {
      if (data.playerId === playerId) return;
      addMessage({
        type: 'guess',
        playerName: data.playerName ?? data.name ?? 'Player',
        text: data.text ?? data.guess ?? '',
        correct: false,
      });
    };

    const onCorrect = (data) => {
      if (data.playerId === playerId) {
        addMessage({
          type: 'system',
          text: 'You won this round! Next round begins soon.',
        });
      } else {
        addMessage({
          type: 'correct',
          playerName: data.playerName ?? data.name ?? 'Player',
          text: data.text ?? `${data.playerName ?? 'Someone'} guessed the word!`,
        });
      }
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === data.playerId ? { ...p, hasGuessed: true } : p,
        ),
      );
    };

    const onWordInfo = (data) => {
      setWordLength(Number(data.wordLength) || 0);
    };

    const onRoundEnd = (data) => {
      setPhase('round_end');
      setRevealedWord(data.word ?? '');
      setWord('');
      setWordLength(0);
      setRoundEnd(data);
      if (data.scores) {
        setPlayers(data.scores);
      }
    };

    const onGameEnd = (data) => {
      setPhase('game_end');
      setWord('');
      setWordLength(0);
      setGameEnd(data);
      if (data.scores) {
        setPlayers(data.scores);
      }
    };

    const onPlayerJoined = (data) => {
      const name = data.player?.name ?? data.name ?? 'Someone';
      addMessage({ type: 'system', text: `${name} joined the room` });
    };

    const onPlayerLeft = (data) => {
      const name = data.player?.name ?? data.name ?? 'Someone';
      addMessage({ type: 'system', text: `${name} left the room` });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('player_list_update', onPlayers);
    socket.on('round_start', onRoundStart);
    socket.on('word_info', onWordInfo);
    socket.on('send_guess', onGuess);
    socket.on('correct_guess', onCorrect);
    socket.on('round_end', onRoundEnd);
    socket.on('game_end', onGameEnd);
    socket.on('player_joined', onPlayerJoined);
    socket.on('player_left', onPlayerLeft);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('player_list_update', onPlayers);
      socket.off('round_start', onRoundStart);
      socket.off('word_info', onWordInfo);
      socket.off('send_guess', onGuess);
      socket.off('correct_guess', onCorrect);
      socket.off('round_end', onRoundEnd);
      socket.off('game_end', onGameEnd);
      socket.off('player_joined', onPlayerJoined);
      socket.off('player_left', onPlayerLeft);
    };
  }, [socket, playerId, addMessage]);

  useEffect(() => {
    if (phase !== 'drawing' && phase !== 'choosing') return;
    if (timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, timeLeft]);

  const selectWord = useCallback(
    (chosenWord) => {
      socket.emit('word_selected', { roomCode, word: chosenWord });
      setWord(chosenWord);
      setWordLength([...chosenWord].filter((char) => char !== ' ').length);
      setPhase('drawing');
      setWordOptions([]);
    },
    [socket, roomCode],
  );

  const sendGuess = useCallback(
    (text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      socket.emit('send_guess', { roomCode, text: trimmed });
      addMessage({
        type: 'guess',
        playerName: displayName,
        text: trimmed,
        correct: false,
        self: true,
      });
    },
    [socket, roomCode, displayName, addMessage],
  );

  const startGame = useCallback(() => {
    socket.emit('start_game', { roomCode });
  }, [socket, roomCode]);

  const value = {
    roomCode,
    playerId,
    displayName,
    players,
    messages,
    phase,
    drawerId,
    isDrawer,
    hasGuessed,
    wordOptions,
    word,
    wordLength,
    timeLeft,
    roundNumber,
    roundEnd,
    gameEnd,
    revealedWord,
    isHost,
    connected,
    connectionError,
    setConnectionError,
    selectWord,
    sendGuess,
    startGame,
    socket,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
