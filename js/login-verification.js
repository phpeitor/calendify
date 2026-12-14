export function createVerification(React) {
  const h = React.createElement;
  const icon = name => h('i', { className: 'ri-' + name + '-line', 'aria-hidden': true });
  return function Verification({ getRecaptchaToken, onReady }) {
    const [phase, setPhase] = React.useState('idle');
    const timer = React.useRef(null);
    const busy = React.useRef(false);
    const request = React.useRef(null);
    const scene = React.useRef(null);
    const motion = React.useRef(null);
    React.useEffect(() => {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)');
      const node = scene.current;
      let disposed = false;
      function stop() {
        motion.current?.dispose();
        motion.current = null;
      }
      async function setup() {
        if (reduced.matches) return stop();
        if (!window.gsap || navigator.connection?.saveData || navigator.deviceMemory < 4) return;
        try {
          const { mountCalendar } = await import('./login-motion.js');
          if (!disposed && !reduced.matches && node.closest('.idle')) {
            motion.current = mountCalendar(node, window.gsap);
          }
        } catch (error) {
          console.warn('Se usará la animación CSS.', error);
        }
      }
      setup();
      reduced.addEventListener('change', setup);
      return () => {
        disposed = true;
        reduced.removeEventListener('change', setup);
        stop();
      };
    }, []);
    React.useEffect(() => { motion.current?.phase(phase); }, [phase]);

    React.useEffect(() => () => {
      clearTimeout(timer.current);
      request.current?.abort();
    }, []);

    function cancel() {
      if (busy.current || !timer.current) return;
      clearTimeout(timer.current);
      timer.current = null;
      setPhase('idle');
    }

    async function verify() {
      busy.current = true;
      setPhase('checking');
      const controller = new AbortController();
      request.current = controller;
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const recaptchaToken = await Promise.race([
          getRecaptchaToken(),
          new Promise((_, reject) => controller.signal.addEventListener('abort', reject, { once: true }))
        ]);
        const response = await fetch('./php/auth_login.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ verifyOnly: true, recaptchaToken }),
          signal: controller.signal
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error();
        setPhase(result.verified ? 'verified' : 'prepared');
        timer.current = setTimeout(onReady, 950);
      } catch {
        busy.current = false;
        timer.current = null;
        setPhase('error');
      } finally {
        clearTimeout(timeout);
      }
    }

    function start() {
      if (timer.current || busy.current) return;
      setPhase('holding');
      timer.current = setTimeout(verify, 1600);
    }

    const done = phase === 'verified' || phase === 'prepared';
    const labels = {
      idle: 'Mantén presionado para verificar', holding: 'Sigue presionando…',
      checking: 'Verificando…', verified: 'Verificación completada',
      prepared: 'Acceso preparado', error: 'Mantén presionado para reintentar'
    };
    return h('section', { className: 'verify ' + phase },
      h('h1', null, 'Verifica tu acceso'),
      h('p', null, 'Mantén presionado el botón hasta completar la barra.'),
      h('div', { className: 'scene', ref: scene, 'aria-hidden': true },
        h('div', { className: 'appointment' },
          h('strong', null, icon('time'), 'Cita'),
          h('b', null, '09:00'), h('span'), h('span')),
        h('div', { className: 'route' }, h('b', null, icon('send-plane-2'))),
        h('div', { className: 'agenda' },
          h('strong', null, 'Agenda'),
          h('div', null, ...Array.from({ length: 12 }, (_, i) => h('span', { key: i }))),
          h('b', null, icon('check'))),
        h('div', { className: 'seal' }, icon('shield-check'),
          ...Array.from({ length: 12 }, (_, i) => h('span', { key: i, style: { '--angle': i * 30 + 'deg' } })))),
      h('button', {
        type: 'button', className: 'login-btn', disabled: busy.current,
        onPointerDown: e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start();
        },
        onPointerUp: cancel, onPointerCancel: cancel, onLostPointerCapture: cancel,
        onContextMenu: e => e.preventDefault(), onBlur: cancel,
        onKeyDown: e => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            if (!e.repeat) start();
          }
        },
        onKeyUp: e => {
          if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); cancel(); }
        },
        onClick: e => { if (e.detail === 0) start(); }
      }, icon(done ? 'check' : 'fingerprint'), h('span', { 'aria-live': 'polite' }, labels[phase])),
      h('small', { role: 'status', className: 'touch-hint' }, phase === 'error'
        ? 'No se pudo verificar el acceso. Revisa tu conexión e inténtalo de nuevo.'
        : phase === 'checking' ? 'Espera un momento…'
        : done ? 'Abriendo el formulario…'
        : window.matchMedia('(pointer: coarse), (max-width: 850px)').matches
          ? 'Si sueltas antes, vuelve a presionar.'
          : 'También puedes mantener pulsada la tecla Espacio.')
    );
  };
}
