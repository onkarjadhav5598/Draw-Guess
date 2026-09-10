import { useGame } from '../context/GameContext';

export default function WordSelectModal() {
  const { phase, isDrawer, wordOptions, selectWord } = useGame();

  if (phase !== 'choosing' || !isDrawer || wordOptions.length === 0) {
    return null;
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="word-modal-title">
      <div className="overlay-card card word-modal">
        <h2 id="word-modal-title">Choose your word</h2>
        <p>Pick one of these words to draw:</p>
        <div className="word-options">
          {wordOptions.map((word) => (
            <button
              key={word}
              type="button"
              className="btn btn-word"
              onClick={() => selectWord(word)}
            >
              {word}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
