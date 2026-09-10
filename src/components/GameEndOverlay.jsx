import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/GameContext';

export default function GameEndOverlay() {
  const { phase, gameEnd } = useGame();
  const navigate = useNavigate();

  if (phase !== 'game_end' || !gameEnd) return null;

  const scores = [...(gameEnd.scores ?? [])].sort(
    (a, b) => (b.score ?? 0) - (a.score ?? 0),
  );
  const winner = gameEnd.winner ?? scores[0];

  return (
    <div className="overlay overlay-game-end" role="dialog" aria-modal="true">
      <div className="overlay-card card overlay-leaderboard">
        <div className="overlay-emoji">🏆</div>
        <h2>Game Over!</h2>
        {winner && (
          <p className="winner-line">
            Winner: <strong>{winner.name ?? winner.displayName ?? 'Unknown'}</strong>
          </p>
        )}

        <ol className="leaderboard">
          {scores.map((player, i) => (
            <li
              key={player.id ?? player.name ?? i}
              className={`leaderboard-item ${i === 0 ? 'lb-winner' : ''}`}
            >
              <span className="lb-rank">{i + 1}</span>
              <span className="lb-name">{player.name ?? player.displayName}</span>
              <span className="lb-score">{player.score ?? 0} pts</span>
            </li>
          ))}
        </ol>

        <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
          Back to Home
        </button>
      </div>
    </div>
  );
}
