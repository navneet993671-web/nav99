import React, { useState, useRef, useEffect, memo } from 'react';
import { Send, Clapperboard, Sparkles, User, Bot, Loader2, Star, Clock, Info } from 'lucide-react';

const SUGGESTIONS = [
  "Must-watch Sci-Fi",
  "Christopher Nolan hits",
  "Feel-good comedies",
  "Top rated dramas",
  "Action blockbusters"
];

const MovieSkeleton = () => (
  <div className="movie-grid">
    {[1, 2, 3].map(i => (
      <div key={i} className="movie-card skeleton" style={{ height: '340px' }} />
    ))}
  </div>
);

const TypingText = ({ text, onComplete }) => {
  const [displayedText, setDisplayedText] = useState('');
  const index = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      if (index.current < text.length) {
        setDisplayedText(prev => prev + text.charAt(index.current));
        index.current += 1;
      } else {
        clearInterval(timer);
        onComplete?.();
      }
    }, 15);
    return () => clearInterval(timer);
  }, [text]);

  return <span>{displayedText}</span>;
};

const MovieCard = memo(({ movie }) => (
  <div className="movie-card">
    <div style={{ position: 'relative' }}>
      <img 
        src={movie.poster} 
        alt={movie.title} 
        onError={(e) => e.target.src = 'https://via.placeholder.com/200x300?text=No+Poster'} 
      />
      <div style={{ position: 'absolute', top: '0.5rem', right: '0.5rem', background: 'rgba(0,0,0,0.6)', padding: '0.25rem 0.5rem', borderRadius: '0.5rem', fontSize: '0.7rem', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', gap: '2px' }}>
        <Star size={10} color="#fbbf24" fill="#fbbf24" />
        {movie.rating}
      </div>
    </div>
    <div className="movie-info">
      <div className="movie-title">{movie.title}</div>
      <div className="movie-meta">
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <Clock size={12} /> {movie.year}
        </span>
        <span style={{ fontSize: '0.7rem', color: 'var(--primary)' }}>{movie.genre?.split(',')[0]}</span>
      </div>
    </div>
  </div>
));

function App() {
  const [messages, setMessages] = useState([
    { role: 'bot', content: 'Hello! I am Cinemabot, your personal movie expert. What kind of movies are you in the mood for today?', movies: [], isTyping: false }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const handleSend = async (textOveride) => {
    const messageText = textOveride || input;
    if (!messageText.trim() || loading) return;

    const userMessage = { role: 'user', content: messageText };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('http://localhost:8000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: messageText }),
      });

      if (!response.ok) throw new Error('Failed to fetch response');
      
      const data = await response.json();
      setMessages(prev => [...prev, { 
        role: 'bot', 
        content: data.reply, 
        movies: data.movies || [],
        isTyping: true 
      }]);
    } catch (error) {
      setMessages(prev => [...prev, { 
        role: 'bot', 
        content: "I'm sorry, I'm having trouble connecting to my database right now. Please make sure the backend is running.",
        movies: [],
        isTyping: true 
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">
      <header>
        <div className="logo">
          <Clapperboard size={32} />
          <span>Cinemabot</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <button onClick={() => setMessages([{ role: 'bot', content: 'Chat cleared! What else would you like to find?', movies: [] }])} style={{ background: 'transparent', border: '1px solid var(--border)', padding: '0.6rem 1.2rem', fontSize: '0.8rem', boxShadow: 'none' }}>
            Clear
          </button>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', opacity: 0.8, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Sparkles size={14} /> AI Recommendation Engine
          </div>
        </div>
      </header>

      <main className="chat-wrapper">
        <div className="messages">
          {messages.map((msg, idx) => (
            <div key={idx} className={`message ${msg.role}`}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                {msg.role === 'user' ? <User size={12} /> : <Bot size={12} />}
                {msg.role === 'user' ? 'YOU' : 'CINEMABOT'}
              </div>
              <div className="content">
                {msg.isTyping ? (
                  <TypingText text={msg.content} onComplete={() => setMessages(prev => {
                    const newMsgs = [...prev];
                    newMsgs[idx].isTyping = false;
                    return newMsgs;
                  })} />
                ) : msg.content}
              </div>
              
              {!msg.isTyping && msg.movies && msg.movies.length > 0 && (
                <div className="movie-grid">
                  {msg.movies.map((movie, mIdx) => (
                    <MovieCard key={mIdx} movie={movie} />
                  ))}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="message bot">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Loader2 className="animate-spin" size={18} color="var(--primary)" />
                <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Analyzing database...</span>
              </div>
              <MovieSkeleton />
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="suggestion-chips">
          {SUGGESTIONS.map(s => (
            <div key={s} className="chip" onClick={() => handleSend(s)}>{s}</div>
          ))}
        </div>

        <div className="input-area">
          <input
            type="text"
            placeholder="Search for movies, actors, or genres..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
          />
          <button onClick={() => handleSend()} disabled={loading || !input.trim()}>
            <Send size={18} />
            <span>Search</span>
          </button>
        </div>
      </main>
    </div>
  );
}

export default App;
