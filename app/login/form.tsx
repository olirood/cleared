'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signInNoRedirect } from '../actions';
// Prueba de Liquid Glass: el botón muestra "Entrando… → Listo" y la página gira hacia el inicio
import { GlassActionButton } from '../components/liquid-glass';

// La banda que cruza la pantalla al entrar, en los grises de Cleared (de atrás hacia el frente)
const BAND = ['#111113', '#3C3C40', '#C8C8CB', '#FDFDFD'] as const;

export default function LoginForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState('');
  // La vuelta termina cuando el inicio ya está en pantalla (esta forma se desmonta)
  const arrived = useRef<(() => void) | null>(null);
  useEffect(() => () => arrived.current?.(), []);

  const signIn = async () => {
    const f = form.current!;
    if (!f.reportValidity()) throw new Error('incompleto');
    setError('');
    const r = await signInNoRedirect(new FormData(f));
    if (r?.error) { setError(r.error); throw new Error(r.error); }
  };

  return (
    <form ref={form} className="login-form" onSubmit={(e) => e.preventDefault() /* Enter pulsa el botón Entrar */}>
      <label className="f">Correo
        <input type="email" name="email" autoComplete="email" required autoFocus />
      </label>
      <label className="f">Contraseña
        <input type="password" name="password" autoComplete="current-password" required />
      </label>
      {error && <p className="form-msg crit" role="alert">{error}</p>}
      <div className="flex justify-center pt-1">
        <GlassActionButton
          type="submit"
          size="lg"
          material="tinted"
          className="bg-[var(--accent)] text-[var(--accent-ink)]"
          pendingLabel="Entrando"
          successLabel="Listo"
          errorLabel="Intenta de nuevo"
          onAction={signIn}
          sweep={{
            colors: BAND,
            change: () => new Promise<void>((done) => {
              arrived.current = done;
              router.replace('/');
              setTimeout(done, 6000);   // por si la navegación tarda
            }),
          }}
        >
          Entrar
        </GlassActionButton>
      </div>
    </form>
  );
}
