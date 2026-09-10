import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../socket/useSocket';
import '../styles/home.css';

export default function Home() {
  const socket = useSocket();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(
    () => sessionStorage.getItem('displayName') ?? '',
  );
  const [roomCode, setRoomCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (mode) => {
    const name = displayName.trim();
    if (!name) {
      setError('Please enter a display name');
      return;
    }

    setLoading(true);
    setError('');

    const finish = (response) => {
      setLoading(false);
      if (response?.error) {
        setError(response.error);
        return;
      }
      const code = response?.roomCode ?? roomCode.trim().toUpperCase();
      sessionStorage.setItem('playerId', response.playerId);
      sessionStorage.setItem('roomCode', code);
      sessionStorage.setItem('displayName', name);
      navigate(`/game/${code}`);
    };

    const connectAndEmit = () => {
      if (mode === 'join') {
        const code = roomCode.trim().toUpperCase();
        if (!code) {
          setLoading(false);
          setError('Please enter a room code');
          return;
        }
        socket.emit('join_room', { roomCode: code, displayName: name }, finish);
      } else {
        socket.emit('create_room', { displayName: name }, finish);
      }
    };

    if (socket.connected) {
      connectAndEmit();
    } else {
      socket.connect();
      socket.once('connect', connectAndEmit);
      socket.once('connect_error', () => {
        setLoading(false);
        setError('Could not connect to server. Check the socket URL.');
      });
    }
  };

  return (
    <div className="home">
      <div className="home-bg" aria-hidden="true">
        <span className="blob blob-1" />
        <span className="blob blob-2" />
        <span className="blob blob-3" />
      </div>

      <main className="home-card card">
        <div className="home-logo">🎨</div>
        <h1>Draw & Guess</h1>
        <p className="home-subtitle">
          Sketch, guess, and climb the leaderboard with friends!
        </p>

        <label className="field">
          <span>Display name</span>
          <input
            type="text"
            placeholder="Your nickname"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={20}
            autoComplete="nickname"
          />
        </label>

        <label className="field">
          <span>Room code <em>(optional)</em></span>
          <input
            type="text"
            placeholder="Leave empty to create a room"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            maxLength={8}
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        {error && <p className="form-error">{error}</p>}

        <div className="home-actions">
          {roomCode.trim() ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={loading}
              onClick={() => handleSubmit('join')}
            >
              {loading ? 'Joining…' : 'Join Room'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={loading}
              onClick={() => handleSubmit('create')}
            >
              {loading ? 'Creating…' : 'Create Room'}
            </button>
          )}
        </div>

        <p className="home-hint">
          Share the room code with friends so they can join your game.
        </p>
      </main>
    </div>
  );
}
