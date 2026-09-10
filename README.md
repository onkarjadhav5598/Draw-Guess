# Draw & Guess — Frontend

A real-time multiplayer drawing and guessing game frontend (Skribbl.io-style), built with React and Socket.IO.

## Features

- **Home screen** — create or join a room with a display name and room code
- **Drawing canvas** — mouse and touch support, brush size, color palette, eraser, clear (drawer only)
- **Player list** — live scores and "guessed correctly" checkmarks
- **Chat/guess panel** — guesses with distinct styling for correct answers
- **Countdown timer** — round timer with urgent state under 10 seconds
- **Word selection modal** — 3 word options for the current drawer
- **Round-end & game-end overlays** — revealed word and leaderboard

## Setup

**Terminal 1 — mock backend:**

```bash
cd server
npm install
npm run dev
```

**Terminal 2 — React frontend:**

```bash
npm install
cp .env.example .env   # edit VITE_SOCKET_URL if needed
npm run dev
```

Open **http://localhost:5173** in your browser.

## Configuration

Set the backend Socket.IO URL in `.env`:

```
VITE_SOCKET_URL=http://localhost:3001
```

## Socket Events

### Client emits

| Event | Payload |
|---|---|
| `create_room` | `{ displayName }` |
| `join_room` | `{ roomCode, displayName }` |
| `start_game` | `{ roomCode }` |
| `word_selected` | `{ roomCode, word }` |
| `draw_stroke` | `{ roomCode, stroke }` |
| `clear_canvas` | `{ roomCode }` |
| `send_guess` | `{ roomCode, text }` |

### Client listens

| Event | Description |
|---|---|
| `player_list_update` | `{ players, hostId? }` |
| `round_start` | `{ drawerId, wordOptions?, timeLeft, roundNumber }` |
| `send_guess` | `{ playerId, playerName, text }` — broadcast guesses |
| `correct_guess` | `{ playerId, playerName }` |
| `round_end` | `{ word, scores }` |
| `game_end` | `{ scores, winner }` |
| `draw_stroke` | `{ stroke }` |
| `clear_canvas` | `{}` |
| `player_joined` | `{ player }` |
| `player_left` | `{ player }` |

`create_room` and `join_room` use Socket.IO acknowledgements returning `{ roomCode, playerId }` or `{ error }`.

## Scripts

- `npm run dev` — start dev server
- `npm run build` — production build
- `npm run preview` — preview production build
