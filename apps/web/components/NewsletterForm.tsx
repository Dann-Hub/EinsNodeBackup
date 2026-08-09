'use client';

import { useState } from 'react';
import { T } from '@/lib/public-theme';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL || '/api';

type Status = 'idle' | 'sending' | 'subscribed' | 'error';

export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');

  const submit = async () => {
    const trimmed = email.trim();
    if (!trimmed || status === 'sending') return;
    setStatus('sending');
    try {
      const res = await fetch(`${API_BASE}/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      setStatus(res.ok ? 'subscribed' : 'error');
    } catch {
      setStatus('error');
    }
  };

  return (
    <form
      className="g-newsletter-form flex flex-none gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        type="email"
        placeholder="you@email.com"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setStatus('idle');
        }}
        className="w-[300px] rounded-[9px] border bg-[var(--brand-card)] px-[18px] py-[13px] text-[15px] outline-none focus:border-[#6E1423]"
        style={{ borderColor: status === 'error' ? T.maroon : T.lineStrong, color: T.inkStrong }}
      />
      <button
        type="submit"
        disabled={status === 'sending'}
        className="whitespace-nowrap rounded-[9px] px-[26px] py-[13px] text-[15px] font-semibold text-white disabled:opacity-70"
        style={{ background: T.maroon }}
      >
        {status === 'subscribed'
          ? 'Subscribed ✓'
          : status === 'sending'
            ? 'Subscribing…'
            : status === 'error'
              ? 'Try again'
              : 'Subscribe'}
      </button>
    </form>
  );
}
