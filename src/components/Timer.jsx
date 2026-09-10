import { useGame } from '../context/GameContext';

export default function Timer() {
  const { timeLeft, phase, roundNumber } = useGame();

  if (phase === 'lobby' || phase === 'round_end' || phase === 'game_end') {
    return (
      <div className="timer timer-idle">
        {phase === 'lobby' ? 'Lobby' : phase === 'round_end' ? 'Round over' : 'Game over'}
      </div>
    );
  }

  const urgent = timeLeft <= 10;
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const display = `${minutes}:${seconds.toString().padStart(2, '0')}`;

  return (
    <div className={`timer ${urgent ? 'timer-urgent' : ''}`}>
      <span className="timer-label">Round {roundNumber || 1}</span>
      <span className="timer-value">{display}</span>
    </div>
  );
}
