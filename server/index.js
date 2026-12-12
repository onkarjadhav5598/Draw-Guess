import { Server } from 'socket.io';

const PORT = 3001;
const ROUND_TIME = 80;       // seconds
const TOTAL_ROUNDS = 3;
const MAX_PLAYERS = 12;

const WORD_POOL = [
  'cat', 'house', 'tree', 'car', 'sun', 'pizza', 'guitar', 'rainbow',
  'dragon', 'phone', 'beach', 'robot', 'cake', 'rocket', 'flower',
];

const io = new Server(PORT, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

// In-memory game state
const rooms = new Map();
// rooms[code] = {
//   code, hostId, players: Map<socketId, { id, name, score, hasGuessed }>,
//   round: 0, drawerIndex: 0, currentWord: null, timer: null, phase: 'lobby'
// }

function randomCode() {
  return Math.random().toString(36).substring(2, 6).toUpperCase();
}

function generateUniqueRoomCode() {
  let code;
  do {
    code = randomCode();
  } while (rooms.has(code));
  return code;
}

function pickWords(count = 3) {
  const shuffled = [...WORD_POOL].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

function getPlayerList(room) {
  return [...room.players.values()];
}

function broadcastPlayers(room) {
  io.to(room.code).emit('player_list_update', {
    players: getPlayerList(room),
    hostId: room.hostId,
  });
}

function getRoom(roomCode) {
  return rooms.get(roomCode?.toUpperCase());
}

function clearRoundTimer(room) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function endRound(room) {
  clearRoundTimer(room);
  room.phase = 'round_end';

  const word = room.currentWord;
  io.to(room.code).emit('round_end', {
    word,
    scores: getPlayerList(room),
  });

  if (room.round >= TOTAL_ROUNDS) {
    setTimeout(() => endGame(room), 3000);
  } else {
    setTimeout(() => startRound(room), 4000);
  }
}

function endGame(room) {
  clearRoundTimer(room);
  room.phase = 'game_end';
  const scores = getPlayerList(room).sort((a, b) => b.score - a.score);
  io.to(room.code).emit('game_end', {
    scores,
    winner: scores[0] ?? null,
  });
}

function startRound(room) {
  room.round += 1;
  room.currentWord = null;
  room.phase = 'choosing';

  // Reset hasGuessed for all players
  for (const p of room.players.values()) {
    p.hasGuessed = false;
  }

  const playerIds = [...room.players.keys()];
  if (playerIds.length === 0) return;

  room.drawerIndex = (room.drawerIndex + 1) % playerIds.length;
  const drawerId = playerIds[room.drawerIndex];
  const wordOptions = pickWords(3);

  // Drawer sees word choices
  io.to(drawerId).emit('round_start', {
    drawerId,
    wordOptions,
    timeLeft: ROUND_TIME,
    roundNumber: room.round,
  });

  // Everyone else waits
  for (const id of playerIds) {
    if (id !== drawerId) {
      io.to(id).emit('round_start', {
        drawerId,
        timeLeft: ROUND_TIME,
        roundNumber: room.round,
      });
    }
  }

  broadcastPlayers(room);
}

io.on('connection', (socket) => {
  console.log('Connected:', socket.id);

  // ── CREATE ROOM ──
  socket.on('create_room', ({ displayName }, ack) => {
    const code = generateUniqueRoomCode();
    const room = {
      code,
      hostId: socket.id,
      players: new Map(),
      round: 0,
      drawerIndex: -1,
      currentWord: null,
      timer: null,
      phase: 'lobby',
    };

    room.players.set(socket.id, {
      id: socket.id,
      name: displayName,
      score: 0,
      hasGuessed: false,
    });

    rooms.set(code, room);
    socket.data.roomCode = code;
    socket.join(code);

    ack?.({ roomCode: code, playerId: socket.id });
    broadcastPlayers(room);
    console.log(`Room ${code} created by ${displayName}`);
  });

  // ── JOIN ROOM ──
  socket.on('join_room', ({ roomCode, displayName }, ack) => {
    const room = getRoom(roomCode);
    if (!room) return ack?.({ error: 'Room not found' });
    if (room.phase !== 'lobby') return ack?.({ error: 'Game already started' });
    if (room.players.size >= MAX_PLAYERS) return ack?.({ error: 'Room is full' });

    room.players.set(socket.id, {
      id: socket.id,
      name: displayName,
      score: 0,
      hasGuessed: false,
    });

    socket.data.roomCode = room.code;
    socket.join(room.code);
    ack?.({ roomCode: room.code, playerId: socket.id });

    io.to(room.code).emit('player_joined', { player: { name: displayName } });
    broadcastPlayers(room);
    console.log(`${displayName} joined ${room.code}`);
  });

  // ── START GAME ──
  socket.on('start_game', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (!room || socket.id !== room.hostId) return;
    if (room.players.size < 1) return;

    room.round = 0;
    room.drawerIndex = -1;
    startRound(room);
  });

  // ── WORD SELECTED ──
  socket.on('word_selected', ({ roomCode, word }) => {
    const room = getRoom(roomCode);
    if (!room) return;

    const playerIds = [...room.players.keys()];
    const drawerId = playerIds[room.drawerIndex];
    if (socket.id !== drawerId) return;

    room.currentWord = word.toLowerCase();
    room.phase = 'drawing';

    const letterCount = [...room.currentWord].filter((char) => char !== ' ').length;
    io.to(room.code).emit('word_info', { wordLength: letterCount });

    clearRoundTimer(room);
    room.timer = setTimeout(() => endRound(room), ROUND_TIME * 1000);
  });

  // ── DRAW STROKE (relay to others) ──
  socket.on('draw_stroke', ({ roomCode, stroke }) => {
    const room = getRoom(roomCode);
    if (!room) return;
    socket.to(room.code).emit('draw_stroke', { stroke });
  });

  // ── CLEAR CANVAS (relay) ──
  socket.on('clear_canvas', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (!room) return;
    io.to(room.code).emit('clear_canvas', {});
  });

  // ── SEND GUESS ──
  socket.on('send_guess', ({ roomCode, text }) => {
    const room = getRoom(roomCode);
    if (!room || !room.currentWord) return;

    const player = room.players.get(socket.id);
    if (!player || player.hasGuessed) return;

    const playerIds = [...room.players.keys()];
    const drawerId = playerIds[room.drawerIndex];
    if (socket.id === drawerId) return; // drawer can't guess

    const guess = text.trim().toLowerCase();
    const isCorrect = guess === room.currentWord;

    if (isCorrect) {
      player.hasGuessed = true;
      player.score += 100;

      // Bonus points for drawer when someone guesses
      const drawer = room.players.get(drawerId);
      if (drawer) drawer.score += 50;

      io.to(room.code).emit('correct_guess', {
        playerId: socket.id,
        playerName: player.name,
      });
      broadcastPlayers(room);

      // End round early if everyone (except drawer) guessed
      const guessers = [...room.players.values()].filter((p) => p.id !== drawerId);
      if (guessers.every((p) => p.hasGuessed)) {
        endRound(room);
      }
    } else {
      // Broadcast wrong guess to others (sender shows it locally already)
      socket.to(room.code).emit('send_guess', {
        playerId: socket.id,
        playerName: player.name,
        text,
      });
    }
  });

  // ── DISCONNECT ──
  socket.on('disconnect', () => {
    const code = socket.data.roomCode;
    if (!code) return;

    const room = rooms.get(code);
    if (!room || !room.players.has(socket.id)) return;

    const player = room.players.get(socket.id);
    room.players.delete(socket.id);

    io.to(code).emit('player_left', { player: { name: player.name } });

    if (room.players.size === 0) {
      clearRoundTimer(room);
      rooms.delete(code);
      console.log(`Room ${code} deleted (empty)`);
    } else {
      if (room.hostId === socket.id) {
        room.hostId = [...room.players.keys()][0];
      }
      broadcastPlayers(room);
    }
    console.log(`${player.name} disconnected from ${code}`);
  });
});

console.log(`Mock game server running on http://localhost:${PORT}`);