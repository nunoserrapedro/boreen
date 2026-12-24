import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Play, Radio, Tv, Users } from 'lucide-react';
import { apiFetch } from '../firebase.js';

export default function LiveRoomView({ user, journeys, onRequireSignIn }) {
  const [mode, setMode] = useState('choose'); // 'choose' | 'host' | 'player'
  const [selectedJourneyId, setSelectedJourneyId] = useState('001');
  const [room, setRoom] = useState(null);
  const [joinCode, setJoinCode] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [guess, setGuess] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const esRef = useRef(null);

  // Only non-today journeys can be hosted in live rooms (never spoils today!)
  const hostableJourneys = (journeys || []).filter((j) => !j.isToday);

  useEffect(() => {
    if (hostableJourneys.length > 0 && !hostableJourneys.some((j) => j.id === selectedJourneyId)) {
      setSelectedJourneyId(hostableJourneys[0].id);
    }
  }, [journeys?.length]);

  useEffect(() => {
    if (!room?.roomCode) return;
    esRef.current?.close();
    const es = new EventSource(`/api/live-rooms/${room.roomCode}/stream`);
    es.onmessage = (ev) => {
      try {
        const nextRoom = JSON.parse(ev.data);
        setRoom(nextRoom);
      } catch {
        // ignore parse errors
      }
    };
    esRef.current = es;
    return () => {
      es.close();
      esRef.current = null;
    };
  }, [room?.roomCode]);

  // Reset player guess feedback when moving to a new question
  useEffect(() => {
    setGuess('');
    setFeedback(null);
  }, [room?.currentQuestionIndex, room?.status]);

  async function handleCreateRoom() {
    setError('');
    const activeUser = user || (await onRequireSignIn());
    if (!activeUser) return;
    setBusy(true);
    try {
      const res = await apiFetch('/api/live-rooms', {
        method: 'POST',
        body: JSON.stringify({ journeyId: selectedJourneyId }),
      });
      setRoom(res.room);
      setMode('host');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinRoom(e) {
    e.preventDefault();
    setError('');
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 5 || !playerName.trim()) {
      setError('Escreve o código de 5 letras e o teu nome.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch(`/api/live-rooms/${code}/join`, {
        method: 'POST',
        body: JSON.stringify({ name: playerName.trim() }),
      });
      setPlayerId(res.playerId);
      setRoom(res.room);
      setMode('player');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleHostAdvance(action) {
    if (!room?.roomCode) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/live-rooms/${room.roomCode}/advance`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setRoom(res.room);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitLiveAnswer(rawText) {
    const text = (rawText ?? guess).trim();
    if (!text || !room?.roomCode || !playerId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/live-rooms/${room.roomCode}/answer`, {
        method: 'POST',
        body: JSON.stringify({ playerId, answer: text }),
      });
      if (res.status === 'matched') {
        setFeedback({
          type: 'matched',
          text: `${res.animal.emoji} ${res.canonicalName} (+${res.km} km — ${res.animal.name})!`,
        });
        setGuess('');
      } else if (res.status === 'did_you_mean') {
        setFeedback({ type: 'did_you_mean', suggestions: res.suggestions || [] });
      } else if (res.status === 'near_miss' || res.status === 'disambiguate') {
        setFeedback({ type: 'info', text: res.message });
      } else {
        setFeedback({ type: 'error', text: `"${text}" não está na lista — tenta outra!` });
        setGuess('');
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'choose') {
    return (
      <div className="stack-lg">
        <div>
          <h1 style={{ fontSize: '1.85rem' }}>Jogar ao Vivo</h1>
          <p style={{ color: 'var(--ink-muted)', fontSize: '0.94rem' }}>
            Abre uma sala num ecrã partilhado (portátil ou TV) e os amigos entram no telemóvel com um código de 5 letras — sem precisar de conta!
          </p>
        </div>

        {error && <div className="feedback-box error">{error}</div>}

        <div className="grid-2">
          <div className="card stack-md">
            <div className="row">
              <Tv size={22} color="var(--azulejo)" />
              <h2 style={{ fontSize: '1.25rem' }}>Criar sala (ecrã partilhado)</h2>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
              Escolhe uma jornada anterior ou temática (nunca a de hoje, para não estragar a surpresa!).
            </p>
            <select
              className="select"
              value={selectedJourneyId}
              onChange={(e) => setSelectedJourneyId(e.target.value)}
            >
              {hostableJourneys.map((j) => (
                <option key={j.id} value={j.id}>
                  #{String(j.number).padStart(3, '0')} · {j.theme || j.routeName}
                </option>
              ))}
            </select>
            <button
              id="create-live-room-btn"
              className="btn btn-primary"
              onClick={handleCreateRoom}
              disabled={busy}
            >
              <Radio size={17} />
              {busy ? 'A criar sala…' : 'Abrir sala ao vivo'}
            </button>
          </div>

          <form className="card stack-md" onSubmit={handleJoinRoom}>
            <div className="row">
              <Users size={22} color="var(--terracotta)" />
              <h2 style={{ fontSize: '1.25rem' }}>Entrar numa sala</h2>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
              Insere o código de 5 letras que aparece no ecrã do anfitrião e o teu nome.
            </p>
            <input
              className="input"
              placeholder="Código da sala (5 letras)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={5}
              required
            />
            <input
              className="input"
              placeholder="O teu nome"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={28}
              required
            />
            <button
              id="join-live-room-btn"
              type="submit"
              className="btn btn-terracotta"
              disabled={busy}
            >
              <ArrowRight size={17} />
              Entrar na corrida
            </button>
          </form>
        </div>
      </div>
    );
  }

  // HOST VIEW (Shared Screen)
  if (mode === 'host' && room) {
    return (
      <div className="stack-lg">
        <div className="card stack-md">
          <div className="row-between">
            <div>
              <span className="category-tag">Sala ao Vivo · {room.journeyTitle}</span>
              <h1 style={{ fontSize: '1.6rem', marginTop: '0.2rem' }}>{room.route?.name}</h1>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginBottom: '0.2rem' }}>
                Código para entrar no telemóvel:
              </div>
              <div className="room-code-display">{room.roomCode}</div>
            </div>
          </div>

          {room.status === 'lobby' && (
            <div className="row-between" style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
              <span>
                <strong>{room.players.length}</strong> {room.players.length === 1 ? 'jogador pronto' : 'jogadores prontos'} na sala
              </span>
              <button
                className="btn btn-terracotta btn-lg"
                onClick={() => handleHostAdvance('start')}
                disabled={busy}
              >
                <Play size={18} />
                Começar pergunta 1
              </button>
            </div>
          )}

          {(room.status === 'question' || room.status === 'reveal') && room.currentQuestion && (
            <div className="card-subtle stack-sm">
              <div className="row-between">
                <span className="category-tag">
                  Pergunta {room.currentQuestionIndex + 1} de {room.totalQuestions} · {room.currentQuestion.category}
                </span>
                <div className="row">
                  {room.status === 'question' ? (
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleHostAdvance('reveal')}
                      disabled={busy}
                    >
                      Mostrar respostas desta ronda
                    </button>
                  ) : (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => handleHostAdvance('next')}
                      disabled={busy}
                    >
                      {room.currentQuestionIndex + 1 >= room.totalQuestions ? 'Ver pódio final' : 'Próxima pergunta'}
                      <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              </div>
              <h2 className="question-prompt">{room.currentQuestion.prompt}</h2>
              <p className="question-rule">{room.currentQuestion.ruleNote}</p>

              {room.status === 'reveal' && room.currentQuestion.rarestExamples?.length > 0 && (
                <div style={{ marginTop: '0.4rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '0.35rem' }}>
                    Algumas respostas raríssimas:
                  </div>
                  <div className="answer-tier-grid">
                    {room.currentQuestion.rarestExamples.map((ex) => (
                      <span key={ex.name} className="answer-chip">
                        🐆 {ex.name} ({ex.km} km)
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {room.status === 'finished' && (
            <div className="banner banner-gold">
              <div>
                <strong>Corrida terminada!</strong>{' '}
                {room.players[0]
                  ? `🏆 ${room.players[0].name} venceu com ${room.players[0].totalKm} km!`
                  : ''}
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => { setMode('choose'); setRoom(null); }}>
                Nova sala
              </button>
            </div>
          )}
        </div>

        {/* Live Race Lanes */}
        <div className="card stack-sm">
          <h3 style={{ fontSize: '1.15rem' }}>Corrida pela estrada ({room.players.length} jogadores)</h3>
          {room.players.length === 0 ? (
            <p style={{ color: 'var(--ink-muted)' }}>
              À espera que os jogadores entrem com o código <strong>{room.roomCode}</strong>…
            </p>
          ) : (
            room.players.map((p, idx) => {
              const pct = Math.min(100, (p.totalKm / 700) * 100);
              const cur = p.currentAnswer;
              return (
                <div key={p.id} className="live-lane">
                  <div className="row-between">
                    <span style={{ fontWeight: 700 }}>
                      {idx + 1}. {p.name}{' '}
                      {cur?.matched && (
                        <span style={{ fontWeight: 500, color: 'var(--olive)', fontSize: '0.88rem' }}>
                          · {cur.emoji} {room.status === 'reveal' || room.status === 'finished' ? `${cur.canonicalName} (+${cur.km} km)` : `Respondeu! (+${cur.km} km)`}
                        </span>
                      )}
                    </span>
                    <span style={{ fontWeight: 700, color: 'var(--azulejo)' }}>{p.totalKm} km</span>
                  </div>
                  <div className="live-lane-track">
                    <div className="live-lane-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // PLAYER VIEW (Phone)
  const me = room?.players?.find((p) => p.id === playerId);
  const alreadyAnsweredThisRound = Boolean(me?.currentAnswer?.matched);

  return (
    <div className="card stack-md">
      <div className="row-between">
        <div>
          <span className="category-tag">Sala {room?.roomCode} · {playerName}</span>
          <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{room?.journeyTitle}</div>
        </div>
        <span className="road-km" style={{ fontSize: '1.35rem' }}>{me?.totalKm || 0} km</span>
      </div>

      {room?.status === 'lobby' && (
        <div className="card-subtle" style={{ textAlign: 'center', padding: '1.75rem' }}>
          <h3>Estás na sala!</h3>
          <p style={{ color: 'var(--ink-muted)', marginTop: '0.35rem' }}>
            Olha para o ecrã partilhado — o jogo arranca assim que o anfitrião carregar em Começar.
          </p>
        </div>
      )}

      {room?.status === 'question' && room.currentQuestion && (
        <div className="stack-md">
          <span className="category-tag">
            Pergunta {room.currentQuestionIndex + 1} de {room.totalQuestions} · {room.currentQuestion.category}
          </span>
          <h2 className="question-prompt">{room.currentQuestion.prompt}</h2>
          <p className="question-rule">{room.currentQuestion.ruleNote}</p>

          {alreadyAnsweredThisRound ? (
            <div className="banner banner-blue">
              <span>
                {me.currentAnswer.emoji} <strong>{me.currentAnswer.canonicalName}</strong> (+{me.currentAnswer.km} km)! À espera da próxima ronda…
              </span>
            </div>
          ) : (
            <form
              className="answer-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitLiveAnswer(guess);
              }}
            >
              <input
                className="input answer-input"
                placeholder="A tua resposta…"
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                disabled={busy}
                autoFocus
              />
              <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !guess.trim()}>
                Enviar
              </button>
            </form>
          )}

          {feedback && (
            <div className={`feedback-box ${feedback.type === 'error' ? 'error' : 'info'}`}>
              {feedback.type === 'did_you_mean' ? (
                <div>
                  <strong>Quis dizer…?</strong>
                  <div className="suggestion-pills">
                    {feedback.suggestions.map((s) => (
                      <button key={s} type="button" className="suggestion-pill" onClick={() => handleSubmitLiveAnswer(s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <span>{feedback.text}</span>
              )}
            </div>
          )}
        </div>
      )}

      {room?.status === 'reveal' && (
        <div className="card-subtle" style={{ textAlign: 'center', padding: '1.5rem' }}>
          <h3>Ronda encerrada!</h3>
          <p style={{ color: 'var(--ink-muted)', marginTop: '0.3rem' }}>
            Vê o que todos disseram no ecrã partilhado. A próxima pergunta vai já começar!
          </p>
        </div>
      )}

      {room?.status === 'finished' && (
        <div className="stack-sm" style={{ textAlign: 'center', padding: '1.25rem' }}>
          <h2>Fim da jornada!</h2>
          <p style={{ fontSize: '1.1rem' }}>
            Terminaste com <strong>{me?.totalKm || 0} km</strong>!
          </p>
          <button className="btn btn-secondary" onClick={() => { setMode('choose'); setRoom(null); }}>
            Sair da sala
          </button>
        </div>
      )}
    </div>
  );
}
