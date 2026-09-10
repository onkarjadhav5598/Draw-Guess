import { useGame } from '../context/GameContext';

export default function PlayerList() {
  const { players, drawerId, playerId } = useGame();

  const sorted = [...players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  return (
    <div className="player-list card">
      <h2 className="panel-title">Players</h2>
      <ul className="player-items">
        {sorted.length === 0 && (
          <li className="player-empty">Waiting for players…</li>
        )}
        {sorted.map((player, index) => {
          const isMe = player.id === playerId;
          const isDrawing = player.id === drawerId;

          return (
            <li
              key={player.id ?? player.name ?? index}
              className={`player-item ${isMe ? 'is-me' : ''} ${isDrawing ? 'is-drawing' : ''}`}
            >
              <div className="player-rank">{index + 1}</div>
              <div className="player-info">
                <span className="player-name">
                  {player.name ?? player.displayName ?? 'Player'}
                  {isMe && <span className="you-tag">you</span>}
                  {isDrawing && <span className="draw-tag">✏️ drawing</span>}
                </span>
              </div>
              <div className="player-meta">
                {player.hasGuessed && (
                  <span className="guessed-check" title="Guessed correctly">
                    ✓
                  </span>
                )}
                <span className="player-score">{player.score ?? 0}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
