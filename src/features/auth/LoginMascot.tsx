import { useEffect, useRef, useState } from 'react';

export type MascotMood = 'idle' | 'identifier' | 'password-hidden' | 'password-visible' | 'error';

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function LoginMascot({
  mood,
  className = '',
}: {
  mood: MascotMood;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const headTrackRef = useRef<SVGGElement>(null);
  const faceTrackRef = useRef<SVGGElement>(null);
  const hairTrackRef = useRef<SVGGElement>(null);
  const leftPupilRef = useRef<SVGGElement>(null);
  const rightPupilRef = useRef<SVGGElement>(null);

  const [blinking, setBlinking] = useState(false);

  const moodRef = useRef<MascotMood>(mood);
  const pointerRef = useRef({ x: 0, y: 0, active: false });
  const currentRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const kickRafRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    moodRef.current = mood;
    kickRafRef.current?.();
  }, [mood]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyTransforms = (x: number, y: number) => {
      const headTx = x * 7.5;
      const headTy = y * 5.5;
      const headRotate = x * 5.5;
      const faceTx = x * 10.5;
      const faceTy = y * 7.0;
      const hairTx = x * 2.4;
      const hairTy = y * 1.6;
      const pupilTx = x * 5.4;
      const pupilTy = y * 4.4;

      if (headTrackRef.current) {
        headTrackRef.current.style.transform = `translate3d(${headTx.toFixed(2)}px, ${headTy.toFixed(2)}px, 0) rotate(${headRotate.toFixed(2)}deg)`;
      }
      if (faceTrackRef.current) {
        faceTrackRef.current.style.transform = `translate3d(${faceTx.toFixed(2)}px, ${faceTy.toFixed(2)}px, 0)`;
      }
      if (hairTrackRef.current) {
        hairTrackRef.current.style.transform = `translate3d(${hairTx.toFixed(2)}px, ${hairTy.toFixed(2)}px, 0)`;
      }
      const pupilTransform = `translate3d(${pupilTx.toFixed(2)}px, ${pupilTy.toFixed(2)}px, 0)`;
      if (leftPupilRef.current) {
        leftPupilRef.current.style.transform = pupilTransform;
      }
      if (rightPupilRef.current) {
        rightPupilRef.current.style.transform = pupilTransform;
      }
      if (shadowRef.current) {
        shadowRef.current.setAttribute('cx', (160 + x * 4.5).toFixed(2));
      }
    };

    const getTarget = () => {
      const m = moodRef.current;
      if (m === 'password-hidden') return { x: -0.25, y: 0.18 };
      if (m === 'password-visible') return { x: 0.78, y: -0.05 };
      if (pointerRef.current.active) return { x: pointerRef.current.x, y: pointerRef.current.y };
      if (m === 'identifier') return { x: 0.48, y: 0.02 };
      return { x: 0, y: 0 };
    };

    const step = (now: number) => {
      const dt = lastTimeRef.current ? Math.min(0.05, (now - lastTimeRef.current) / 1000) : 0.016;
      lastTimeRef.current = now;

      const cur = currentRef.current;
      const tgt = getTarget();
      const dx = tgt.x - cur.x;
      const dy = tgt.y - cur.y;

      if (Math.abs(dx) < 0.0015 && Math.abs(dy) < 0.0015) {
        currentRef.current = { x: tgt.x, y: tgt.y };
        applyTransforms(tgt.x, tgt.y);
        rafRef.current = null;
        lastTimeRef.current = 0;
        return;
      }

      const factor = reducedMotion ? 1 : 1 - Math.exp(-14 * dt);
      const next = {
        x: cur.x + dx * factor,
        y: cur.y + dy * factor,
      };
      currentRef.current = next;
      applyTransforms(next.x, next.y);
      rafRef.current = window.requestAnimationFrame(step);
    };

    const scheduleStep = () => {
      if (reducedMotion) {
        const tgt = getTarget();
        currentRef.current = tgt;
        applyTransforms(tgt.x, tgt.y);
        return;
      }
      if (rafRef.current !== null) return;
      lastTimeRef.current = 0;
      rafRef.current = window.requestAnimationFrame(step);
    };

    kickRafRef.current = scheduleStep;

    const updateFromPoint = (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      pointerRef.current = {
        x: clamp((clientX - cx) / 360, -1, 1),
        y: clamp((clientY - cy) / 280, -1, 1),
        active: true,
      };
      scheduleStep();
    };

    const handlePointerMove = (e: PointerEvent) => {
      updateFromPoint(e.clientX, e.clientY);
    };

    const handleMouseLeave = () => {
      pointerRef.current = { x: 0, y: 0, active: false };
      scheduleStep();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      kickRafRef.current = null;
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || mood === 'password-hidden') return;

    let timeoutId: number;
    const triggerBlink = () => {
      setBlinking(true);
      timeoutId = window.setTimeout(() => setBlinking(false), 140);
    };

    const intervalId = window.setInterval(triggerBlink, 4600);
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [mood]);

  const isPasswordHidden = mood === 'password-hidden';
  const isPasswordVisible = mood === 'password-visible';
  const isIdentifier = mood === 'identifier';
  const isError = mood === 'error';

  const moodHeadTransform = isPasswordHidden
    ? 'translateY(3px) rotate(-4deg)'
    : isError
      ? 'rotate(-3.5deg)'
      : isIdentifier
        ? 'translateY(-2px)'
        : 'translateY(0px)';

  const leftHandTransform = isPasswordHidden
    ? 'translate(22px, -98px) rotate(-14deg)'
    : isPasswordVisible
      ? 'translate(22px, -98px) rotate(-14deg)'
      : isIdentifier
        ? 'translate(4px, -6px) rotate(4deg)'
        : 'translate(0px, 0px) rotate(0deg)';

  const rightHandTransform = isPasswordHidden
    ? 'translate(-22px, -98px) rotate(14deg)'
    : isPasswordVisible
      ? 'translate(-10px, -50px) rotate(8deg)'
      : isIdentifier
        ? 'translate(-4px, -6px) rotate(-4deg)'
        : 'translate(0px, 0px) rotate(0deg)';

  return (
    <div
      ref={containerRef}
      data-testid="login-mascot"
      data-mood={mood}
      className={`ds-mascot-float select-none ${className}`.trim()}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 320 320"
        className="h-full w-full drop-shadow-[0_24px_34px_rgba(48,9,15,0.34)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="sistoHeadGrad" cx="38%" cy="34%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#FBF3F5" />
            <stop offset="100%" stopColor="#EAD7DC" />
          </radialGradient>
          <linearGradient id="sistoHairGrad" x1="120" y1="36" x2="210" y2="140" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B131C" />
            <stop offset="55%" stopColor="#2A0B12" />
            <stop offset="100%" stopColor="#1E070D" />
          </linearGradient>
          <linearGradient id="sistoSuitGrad" x1="160" y1="194" x2="160" y2="294" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#651622" />
            <stop offset="100%" stopColor="#430C15" />
          </linearGradient>
          <linearGradient id="sistoHandGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E9D5DA" />
          </linearGradient>
          <radialGradient id="sistoCheekGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#DFA5B1" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#DFA5B1" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ground Shadow */}
        <ellipse
          ref={shadowRef}
          cx="160"
          cy="298"
          rx="68"
          ry="11"
          fill="rgba(36, 7, 12, 0.34)"
        />

        {/* Tailored Burgundy Torso */}
        <g>
          <path
            d="M92 276 C92 222, 116 198, 160 198 C204 198, 228 222, 228 276 C228 288, 212 293, 160 293 C108 293, 92 288, 92 276 Z"
            fill="url(#sistoSuitGrad)"
          />
          <path
            d="M133 202 L160 229 L187 202"
            stroke="#E7CDD2"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.85"
          />
          <rect x="184" y="234" width="12" height="12" rx="3.5" fill="#E7CDD2" opacity="0.9" />
          <circle cx="190" cy="240" r="2.2" fill="#7B1E2B" />
        </g>

        {/* Discrete Mood Tilt Wrapper (CSS transition only) */}
        <g
          className="ds-mascot-part"
          style={{
            transform: moodHeadTransform,
            transformOrigin: '160px 150px',
          }}
        >
          {/* Real-time Pointer Tracked Head (pure rAF transform, zero CSS transition conflict) */}
          <g ref={headTrackRef} style={{ transformOrigin: '160px 145px', willChange: 'transform' }}>
            {/* Back Hair Crown */}
            <path
              d="M78 138 C73 84, 108 42, 160 42 C212 42, 247 84, 242 138 C242 150, 232 158, 224 156 L96 156 C88 158, 78 150, 78 138 Z"
              fill="url(#sistoHairGrad)"
            />

            {/* Side Acoustic Pods */}
            <rect x="70" y="118" width="20" height="42" rx="10" fill="#54111C" />
            <rect x="75" y="127" width="7" height="24" rx="3.5" fill="#E7CDD2" opacity="0.85" />
            <rect x="230" y="118" width="20" height="42" rx="10" fill="#54111C" />
            <rect x="238" y="127" width="7" height="24" rx="3.5" fill="#E7CDD2" opacity="0.85" />

            {/* Main Porcelain Head Squircle */}
            <rect
              x="84"
              y="66"
              width="152"
              height="140"
              rx="66"
              fill="url(#sistoHeadGrad)"
              stroke="rgba(255,255,255,0.72)"
              strokeWidth="2"
            />

            {/* Face Plane (2.5D parallax via pure rAF) */}
            <g ref={faceTrackRef} style={{ willChange: 'transform' }}>
              {/* Dusty Rose Cheeks */}
              <ellipse cx="111" cy="153" rx="15" ry="9" fill="url(#sistoCheekGrad)" />
              <ellipse cx="209" cy="153" rx="15" ry="9" fill="url(#sistoCheekGrad)" />

              {/* Eyebrows */}
              <path
                d={
                  isError
                    ? 'M118 115 Q131 110 142 116'
                    : isIdentifier
                      ? 'M118 112 Q131 106 142 112'
                      : 'M119 115 Q131 110 142 114'
                }
                stroke="#4D1721"
                strokeWidth="3.4"
                strokeLinecap="round"
              />
              <path
                d={
                  isError
                    ? 'M178 116 Q189 110 202 115'
                    : isIdentifier
                      ? 'M178 112 Q189 106 202 112'
                      : 'M178 114 Q189 110 202 115'
                }
                stroke="#4D1721"
                strokeWidth="3.4"
                strokeLinecap="round"
              />

              {/* Left Eye */}
              {isPasswordHidden ? (
                <path
                  d="M120 136 Q131 144 142 136"
                  stroke="#2B1A1E"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
              ) : (
                <g
                  style={{
                    transform: blinking ? 'scaleY(0.12)' : 'scaleY(1)',
                    transformOrigin: '131px 135px',
                    transition: 'transform 110ms ease',
                  }}
                >
                  <rect x="120" y="121" width="22" height="27" rx="11" fill="#23181B" />
                  <g ref={leftPupilRef} style={{ willChange: 'transform' }}>
                    <circle cx="127.5" cy="129" r="3.6" fill="#FFFFFF" />
                    <circle cx="134.5" cy="138" r="1.5" fill="rgba(255,255,255,0.65)" />
                  </g>
                </g>
              )}

              {/* Right Eye */}
              {isPasswordHidden ? (
                <path
                  d="M178 136 Q189 144 200 136"
                  stroke="#2B1A1E"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
              ) : (
                <g
                  style={{
                    transform: blinking ? 'scaleY(0.12)' : 'scaleY(1)',
                    transformOrigin: '189px 135px',
                    transition: 'transform 110ms ease',
                  }}
                >
                  <rect x="178" y="121" width="22" height="27" rx="11" fill="#23181B" />
                  <g ref={rightPupilRef} style={{ willChange: 'transform' }}>
                    <circle cx="185.5" cy="129" r="3.6" fill="#FFFFFF" />
                    <circle cx="192.5" cy="138" r="1.5" fill="rgba(255,255,255,0.65)" />
                  </g>
                </g>
              )}

              {/* Mouth */}
              {isError ? (
                <path
                  d="M151 165 Q160 160 169 165"
                  stroke="#4D1721"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              ) : isPasswordVisible ? (
                <path
                  d="M153 162 Q161 168 169 161"
                  stroke="#4D1721"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M150 161 Q160 168 170 161"
                  stroke="#4D1721"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              )}
            </g>

            {/* Front Modern Sculpted Hair Fringe (subtle 2.5D depth) */}
            <g ref={hairTrackRef} style={{ willChange: 'transform' }}>
              <path
                d="M84 114 C86 70, 120 46, 160 46 C202 46, 234 70, 236 114 C228 96, 212 84, 194 84 C178 84, 166 96, 152 98 C134 100, 114 86, 98 96 C91 101, 87 107, 84 114 Z"
                fill="url(#sistoHairGrad)"
              />
              {/* Subtle Comma Strand Detail */}
              <path
                d="M156 54 C146 72, 134 92, 120 98"
                stroke="#6D2837"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.7"
              />
              {/* Soft Dusty-Rose Studio Rim Highlight */}
              <path
                d="M114 62 C136 52, 172 52, 196 62"
                stroke="rgba(231, 205, 210, 0.42)"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </g>
          </g>
        </g>

        {/* Interactive Hands (smooth CSS transition on mood change) */}
        <g
          className="ds-mascot-part"
          style={{
            transform: leftHandTransform,
            transformOrigin: '112px 240px',
          }}
        >
          <rect
            x="92"
            y="214"
            width="42"
            height="46"
            rx="21"
            fill="url(#sistoHandGrad)"
            stroke="rgba(123,30,43,0.16)"
            strokeWidth="1.5"
          />
          <rect x="97" y="246" width="32" height="6" rx="3" fill="#E7CDD2" opacity="0.85" />
        </g>

        <g
          className="ds-mascot-part"
          style={{
            transform: rightHandTransform,
            transformOrigin: '208px 240px',
          }}
        >
          <rect
            x="186"
            y="214"
            width="42"
            height="46"
            rx="21"
            fill="url(#sistoHandGrad)"
            stroke="rgba(123,30,43,0.16)"
            strokeWidth="1.5"
          />
          <rect x="191" y="246" width="32" height="6" rx="3" fill="#E7CDD2" opacity="0.85" />
        </g>
      </svg>
    </div>
  );
}
