import { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';

export default function ChatPanel() {
  const { messages, sendGuess, isDrawer, hasGuessed, phase } = useGame();
  const [text, setText] = useState('');
  const listRef = useRef(null);

  const canGuess =
    !isDrawer &&
    !hasGuessed &&
    (phase === 'drawing' || phase === 'choosing');

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canGuess || !text.trim()) return;
    sendGuess(text);
    setText('');
  };

  return (
    <div className="chat-panel card">
      <h2 className="panel-title">Guesses</h2>

      <div className="chat-messages" ref={listRef}>
        {messages.length === 0 && (
          <p className="chat-empty">Guesses will appear here…</p>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`chat-message chat-${msg.type}${msg.self ? ' chat-self' : ''}`}
          >
            {msg.type === 'system' ? (
              <span className="chat-system">{msg.text}</span>
            ) : msg.type === 'correct' ? (
              <>
                <span className="chat-correct-icon">✓</span>
                <strong>{msg.playerName}</strong> guessed the word!
              </>
            ) : (
              <>
                <strong>{msg.playerName}:</strong> {msg.text}
              </>
            )}
          </div>
        ))}
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder={
            isDrawer
              ? "You're drawing — no guessing!"
              : hasGuessed
                ? 'You already guessed correctly!'
                : phase === 'lobby'
                  ? 'Game not started yet'
                  : 'Type your guess…'
          }
          value={text}
          disabled={!canGuess}
          onChange={(e) => setText(e.target.value)}
          maxLength={64}
          autoComplete="off"
        />
        <button type="submit" className="btn btn-accent btn-sm" disabled={!canGuess}>
          Send
        </button>
      </form>
    </div>
  );
}
