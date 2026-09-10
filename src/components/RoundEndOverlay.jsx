import { useGame } from '../context/GameContext';

export default function RoundEndOverlay() {
  const { phase, roundEnd, revealedWord } = useGame();

  if (phase !== 'round_end' || !roundEnd) return null;

  const scores = roundEnd.scores ?? [];

  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="overlay-card card overlay-leaderboard">
        <div className="overlay-emoji">🎯</div>
        <h2>Round Over!</h2>
        <p className="revealed-word">
          The word was: <strong>{revealedWord || roundEnd.word}</strong>
        </p>

        <ol className="leaderboard">
          {scores.map((player, i) => (
            <li key={player.id ?? player.name ?? i} className="leaderboard-item">
              <span className="lb-rank">{i + 1}</span>
              <span className="lb-name">{player.name ?? player.displayName}</span>
              <span className="lb-score">{player.score ?? 0} pts</span>
            </li>
          ))}
        </ol>

        <p className="overlay-hint">Next round starting soon…</p>
      </div>
    </div>
  );
}
