'use client';

import type { Message } from '@charger/api-client';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, API_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function Chat({ bookingId, meIsHost }: { bookingId: string; meIsHost: boolean }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.bookings.messages(bookingId).then(setMessages);
    const raw = window.localStorage.getItem('charger.tokens');
    const token = raw ? JSON.parse(raw).accessToken : '';
    const socket = io(`${API_URL}/live`, { auth: { token }, transports: ['websocket'] });
    socket.on('connect', () => socket.emit('join', bookingId));
    socket.on('message', (m: Message) => setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m])));
    return () => {
      socket.disconnect();
    };
  }, [bookingId]);

  useEffect(() => bottom.current?.scrollIntoView({ behavior: 'smooth' }), [messages]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const m = await api.bookings.sendMessage(bookingId, text.trim());
    setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
    setText('');
  }

  return (
    <div className="card flex h-96 flex-col p-4">
      <h2 className="font-semibold">Messages with the {meIsHost ? 'driver' : 'host'}</h2>
      <div className="mt-3 flex-1 space-y-2 overflow-y-auto">
        {!messages.length && <p className="text-sm text-ink-faint">No messages yet. Phone numbers and emails are hidden — keep everything in the app.</p>}
        {messages.map((m) => (
          <div key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.senderId === user?.id ? 'ml-auto bg-brand-700 text-white' : 'bg-brand-50'}`}>
            {m.body}
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input className="input" placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-primary">Send</button>
      </form>
    </div>
  );
}
