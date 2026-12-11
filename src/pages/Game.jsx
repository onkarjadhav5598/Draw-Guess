import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { GameProvider, useGame } from '../context/GameContext';
import DrawingCanvas from '../components/DrawingCanvas';
import PlayerList from '../components/PlayerList';
import ChatPanel from '../components/ChatPanel';
import Timer from '../components/Timer';
import WordSelectModal from '../components/WordSelectModal';
import RoundEndOverlay from '../components/RoundEndOverlay';
import GameEndOverlay from '../components/GameEndOverlay';
import '../styles/game.css';

function GameContent() {
  const { roomCode, phase, isHost, connected, startGame } = useGame();
  const navigate = useNavigate();
  const [copyStatus, setCopyStatus] = useState('Copy');

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopyStatus('Copied!');
    } catch {
      const input = document.createElement('textarea');
      input.value = roomCode;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopyStatus('Copied!');
    }
    window.setTimeout(() => setCopyStatus('Copy'), 1500);
  };

  return (
    <div className="game">
      <header className="game-header card">
        <div className="game-header-left">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => navigate('/')}
          >
            ← Leave
          </button>
          <div className="room-badge">
            Room <strong>{roomCode}</strong>
            <button
              type="button"
              className="copy-room-btn"
              onClick={copyRoomCode}
              aria-label="Copy room code"
              title="Copy room code"
            >
              {copyStatus}
            </button>
          </div>
        </div>

        <Timer />

        <div className="game-header-right">
          {!connected && <span className="status-pill status-offline">Offline</span>}
          {phase === 'lobby' && isHost && (
            <button type="button" className="btn btn-accent btn-sm" onClick={startGame}>
              Start Game
            </button>
          )}
        </div>
      </header>

      <div className="game-body">
        <section className="game-main card">
          <DrawingCanvas />
        </section>

        <aside className="game-sidebar">
          <PlayerList />
          <ChatPanel />
        </aside>
      </div>

      <WordSelectModal />
      <RoundEndOverlay />
      <GameEndOverlay />
    </div>
  );
}

export default function Game() {
  const { roomCode } = useParams();

  if (!sessionStorage.getItem('playerId')) {
    return (
      <div className="game game-missing">
        <div className="card">
          <h2>Session expired</h2>
          <p>Please join a room from the home screen.</p>
          <Link to="/" className="btn btn-primary">
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <GameProvider roomCode={roomCode}>
      <GameContent />
    </GameProvider>
  );
}
