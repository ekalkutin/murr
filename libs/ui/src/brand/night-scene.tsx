import type React from 'react';
import { useEffect, useId, useRef } from 'react';

import styles from './night-scene.module.css';

type Props = {
  label: string;
  className?: string;
  pose?: 'idle' | 'password' | 'work';
};

export const NightScene: React.FC<Props> = (props) => {
  const { pose = 'idle', className, label } = props;

  const skyId = useId();
  const starsId = useId();
  const cityId = useId();
  const deskId = useId();
  const caseId = useId();
  const rimId = useId();
  const screenLightId = useId();
  const shadowId = useId();
  const furId = useId();
  const glowId = useId();
  const grainId = useId();
  const lidsId = useId();
  const eyesRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const eyes = eyesRef.current;
    if (!eyes) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;

    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      eyes?.removeAttribute('data-tracking');
      eyes?.style.removeProperty('--gaze');
    };

    const follow = (event: PointerEvent) => {
      if (motion.matches || event.pointerType !== 'mouse' || !eyes) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const { left, top, width, height } = eyes.getBoundingClientRect();
        if (!width) return;
        const dx = event.clientX - left - width / 2;
        const dy = event.clientY - top - height / 2;
        // Ease into the limits of the eye shape, in local SVG units.
        const distance = Math.hypot(dx, dy, width);
        eyes.dataset.tracking = 'true';
        eyes.style.setProperty(
          '--gaze',
          `${(dx / distance) * 15}px ${(dy / distance) * 9}px`,
        );
      });
    };

    window.addEventListener('pointermove', follow);
    document.documentElement.addEventListener('pointerleave', reset);
    window.addEventListener('blur', reset);
    motion.addEventListener('change', reset);
    return () => {
      reset();
      window.removeEventListener('pointermove', follow);
      document.documentElement.removeEventListener('pointerleave', reset);
      window.removeEventListener('blur', reset);
      motion.removeEventListener('change', reset);
    };
  }, []);

  return (
    <div
      className={`relative overflow-clip [container-type:size] ${className ?? ''}`}
    >
      <svg
        className={styles.scene}
        data-pose={pose}
        role='img'
        aria-label={label}
        viewBox='-18 0 476 444'
        preserveAspectRatio='xMidYMid meet'
      >
        <defs>
          <linearGradient
            id={skyId}
            gradientUnits='userSpaceOnUse'
            y1='-110'
            x2='0'
            y2='310'
          >
            <stop stopColor='var(--murr-zenith)' />
            <stop offset='.52' stopColor='var(--murr-sky)' />
            <stop offset='.81' stopColor='var(--murr-mist)' />
            <stop offset='1' stopColor='var(--murr-horizon)' />
          </linearGradient>
          <radialGradient id={glowId}>
            <stop stopColor='var(--murr-moon)' stopOpacity='.65' />
            <stop offset='1' stopColor='var(--murr-moon)' stopOpacity='0' />
          </radialGradient>
          <linearGradient
            id={deskId}
            x2='0'
            gradientUnits='userSpaceOnUse'
            y1='315'
            y2='480'
          >
            <stop stopColor='var(--murr-sill)' />
            <stop offset='.34' stopColor='var(--murr-desk)' />
            <stop offset='1' stopColor='var(--murr-desk-edge)' />
          </linearGradient>
          <linearGradient id={rimId} x2='.5' y2='.5'>
            <stop stopColor='var(--murr-laptop)' />
            <stop
              offset='.55'
              stopColor='var(--murr-laptop)'
              stopOpacity='.78'
            />
            <stop offset='.94' stopColor='var(--murr-laptop)' stopOpacity='0' />
          </linearGradient>
          <linearGradient id={caseId} x1='.25' y1='0' x2='.65' y2='1'>
            <stop stopColor='var(--murr-laptop)' />
            <stop offset='.42' stopColor='var(--murr-hinge)' />
            <stop offset='.94' stopColor='var(--murr-sky)' />
            <stop offset='1' stopColor='var(--murr-skyline)' />
          </linearGradient>
          <radialGradient id={screenLightId}>
            <stop stopColor='var(--murr-text)' stopOpacity='.48' />
            <stop offset='1' stopColor='var(--murr-lilac)' stopOpacity='0' />
          </radialGradient>
          <linearGradient id={shadowId} x2='0' y2='1'>
            <stop stopColor='var(--murr-laptop-shadow)' stopOpacity='.9' />
            <stop
              offset='1'
              stopColor='var(--murr-laptop-shadow)'
              stopOpacity='0'
            />
          </linearGradient>
          <linearGradient id={furId} x1='0' y1='.8' x2='1' y2='.2'>
            <stop stopColor='var(--murr-ear)' />
            <stop offset='.68' stopColor='var(--murr-graphite)' />
            <stop offset='1' stopColor='var(--murr-skyline)' />
          </linearGradient>
          <pattern
            id={starsId}
            width='440'
            height='280'
            patternUnits='userSpaceOnUse'
          >
            <g className={styles.stars} fill='var(--murr-star)'>
              <path
                stroke='var(--murr-star)'
                strokeLinecap='round'
                strokeWidth='1.4'
                d='M18 24h0M53 74h0M130 6h0M80 113h0M106 52h0M181 93h0M215 7h0M142 125h0M287 85h0M334 42h0M390 98h0M421 12h0M31 199h0M233 127h0M94 232h0M57 177h0M378 214h0M183 207h0M256 249h0M302 176h0M19 261h0M416 253h0M348 222h0M145 260h0M211 189h0M102 140h0M249 31h0M312 118h0M403 142h0'
              />
              <circle cx='42' cy='54' r='1.35' />
              <circle cx='126' cy='176' r='1.2' />
              <circle cx='172' cy='29' r='1.6' />
              <circle cx='243' cy='78' r='1.2' />
              <circle cx='348' cy='12' r='1.1' />
              <circle cx='81' cy='215' r='1.3' />
              <circle cx='427' cy='167' r='1.4' />
              <circle cx='309' cy='231' r='1.3' />
              <circle cx='97' cy='86' r='1.1' />
              <circle cx='202' cy='146' r='1.25' />
              <circle cx='286' cy='36' r='1.15' />
              <circle cx='393' cy='62' r='1.45' />
              <circle cx='18' cy='137' r='1.1' />
            </g>
          </pattern>
          <pattern
            id={cityId}
            x='-9'
            width='468'
            height='340'
            patternUnits='userSpaceOnUse'
          >
            {Array.from({ length: 12 }, (_, i) => (
              <g
                key={i}
                transform={`translate(${i * 39} ${215 + ((i * 37) % 83)})`}
              >
                <rect width='39' height='125' fill='var(--murr-skyline)' />
                <path
                  d='M0 0h12v125H0z'
                  fill='var(--murr-rooftops)'
                  opacity='.5'
                />
                <path d='M7 0v-7h15v7' fill='var(--murr-skyline)' />
                {Array.from({ length: 15 }, (_, j) => (
                  <rect
                    key={j}
                    x={5 + (j % 3) * 11}
                    y={8 + Math.floor(j / 3) * 15}
                    width='5'
                    height='8'
                    rx='1'
                    fill='var(--murr-window)'
                    opacity={(j * 7 + i * 3) % 11 < 5 ? 0.9 : 0.1}
                  />
                ))}
              </g>
            ))}
          </pattern>
        </defs>
        {/* The viewBox fits the subjects. Only the surrounding landscape bleeds past it. */}
        <rect
          x='-800'
          y='-800'
          width='2040'
          height='1120'
          fill={`url(#${skyId})`}
        />
        <rect
          className={styles.starField}
          x='-800'
          y='-800'
          width='2480'
          height='1000'
          fill={`url(#${starsId})`}
        />
        <g className={styles.moon}>
          <circle fill={`url(#${glowId})`} cx='342' cy='102' r='172' />
          <circle cx='342' cy='102' r='57' fill='var(--murr-moon)' />
        </g>
        <g className={styles.mist} fill='var(--murr-mist)' opacity='.76'>
          <path d='M270 153Q289 147 319 145Q345 121 370 140Q400 127 427 148L501 156Z' />
          <path d='M-70 125L12 116Q45 92 72 110Q90 105 113 117L154 125Z' />
        </g>
        <path
          fill='var(--murr-sky)'
          opacity='.4'
          d='M-800 220H-110L-34 181L58 216L129 177L262 238L370 190L440 218L540 166L658 220H1240V320H-800Z'
        />
        <rect
          x='-800'
          y='200'
          width='2040'
          height='120'
          fill={`url(#${cityId})`}
        />
        <path
          fill='var(--murr-rooftops)'
          d='M-800 297H-60L18 273L98 305L159 279L319 302L396 267L458 293H1240V320H-800Z'
        />
        <rect
          x='-800'
          y='307'
          width='2040'
          height='10'
          fill='var(--murr-frame)'
        />
        <rect
          x='-800'
          y='317'
          width='2040'
          height='930'
          fill={`url(#${deskId})`}
        />
        <ellipse
          cx='195'
          cy='370'
          rx='110'
          ry='12'
          fill='var(--murr-cat-shadow)'
          opacity='.7'
        />
        <g transform='translate(-33 -5) scale(.39)'>
          <defs>
            <clipPath id={lidsId}>
              <path d='M531 391Q585 391 607 441Q549 445 531 391M708 391Q654 391 632 441Q690 445 708 391' />
            </clipPath>
          </defs>
          <g fill={`url(#${furId})`}>
            <path
              className={styles.tail}
              d='M409 973C163 906 154 563 355 537C469 518 492 644 401 628C259 595 271 831 389 901L440 923Z'
            />
            <g className={styles.body}>
              <path d='M398 967C334 867 361 722 450 635C522 563 550 516 550 458L686 451C676 516 730 581 706 698C690 779 663 911 688 961Z' />
              <g className={styles.portrait}>
                <path d='M550 477Q498 427 515 361L520 284Q521 258 534 274L591 342Q615 339 642 342L698 274Q713 257 713 285L716 363Q734 432 685 478Q651 501 617 505Q581 501 550 477Z' />
                <path
                  fill='var(--murr-ear)'
                  d='M538 308L572 352L534 365ZM697 308L661 352L701 365Z'
                />
                <path
                  fill='var(--murr-mist)'
                  d='M608 449Q618 445 628 449L618 458Z'
                />
                <path
                  fill='none'
                  stroke='var(--murr-lilac)'
                  strokeWidth='2.8'
                  strokeLinecap='round'
                  opacity='.58'
                  d='M567 452L478 441M565 463L484 474M669 452L758 441M671 463L752 474'
                />
                <g ref={eyesRef} className={styles.eyes}>
                  <g clipPath={`url(#${lidsId})`}>
                    <rect
                      x='525'
                      y='380'
                      width='190'
                      height='80'
                      fill='var(--murr-emerald)'
                    />
                    <g className={styles.gaze} fill='var(--murr-pupil)'>
                      <ellipse cx='574' cy='415' rx='8' ry='20' />
                      <ellipse cx='668' cy='415' rx='8' ry='20' />
                    </g>
                  </g>
                </g>
                <path
                  className={styles.closed}
                  opacity='0'
                  d='M539 411Q561 442 600 425M638 425Q677 442 699 411'
                  stroke='var(--murr-emerald)'
                  fill='none'
                  strokeWidth='6'
                  strokeLinecap='round'
                />
              </g>
            </g>
          </g>
        </g>
        <g transform='translate(-7 -4) scale(.96)'>
          <ellipse
            cx='63'
            cy='396'
            rx='38'
            ry='5'
            fill='var(--murr-cup-shadow)'
          />
          <path fill='var(--murr-mug)' d='M41 365H83L77 395H46Z' />
          <path
            fill='none'
            stroke='var(--murr-mug)'
            strokeWidth='5'
            d='M44 370Q23 364 34 381L46 389'
          />
          <ellipse cx='62' cy='365' rx='21' ry='2' fill='var(--murr-tea)' />
          <path
            className={styles.steam}
            fill='var(--murr-steam)'
            d='M62 364C36 340 92 333 60 309C78 331 25 341 62 364'
          />
        </g>
        {/* Light spills toward the cat. The rear hinge faces the viewer. */}
        <ellipse
          cx='237'
          cy='351'
          rx='102'
          ry='62'
          fill={`url(#${screenLightId})`}
        />
        <path
          fill={`url(#${shadowId})`}
          d='M157 372L388 390L332 417H132L98 404Z'
        />
        <path
          fill='var(--murr-frame)'
          opacity='.75'
          d='M157 373L389 388L373 397L236 403Z'
        />
        <path
          fill='var(--murr-skyline)'
          d='M157 366L239 389L390 383V386Q390 393 383 393L244 399Q239 399 234 397L163 375Q157 373 157 366Z'
        />
        <path
          fill='var(--murr-hinge)'
          d='M157 366L239 389L241 399L234 397L163 375Q157 373 157 366Z'
        />
        <path fill='var(--murr-laptop)' d='M157 366L306 360L378 382L239 391Z' />
        <g transform='matrix(1 -.04 3.28 1 177 369)' fill='var(--murr-sky)'>
          {[0, 1, 2, 3].map((row) => (
            <rect key={row} y={row * 5} width='62' height='3.5' rx='.8' />
          ))}
          <path
            stroke='var(--murr-laptop)'
            strokeWidth='1.5'
            d='M12 0V19M24 0V19M36 0V19M48 0V19'
          />
        </g>
        <path
          d='M202 384L209 386M215 388L222 390'
          stroke='var(--murr-frame)'
          strokeWidth='2.4'
          strokeLinecap='round'
        />
        <path fill='var(--murr-frame)' d='M251 388L378 383V390L251 395Z' />
        <path
          fill='var(--murr-text)'
          d='M233 389L264 273Q267 265 275 265L407 259Q414 258.7 419 263L375 378L246 387L241 390.5Q237 391 233 389Z'
        />
        <path
          fill={`url(#${caseId})`}
          d='M239.9 387.6L270 275Q272 267.36 280 267L413 261Q424 260.5 421 272L391 382Q390.2 385 387 385.12L243 390.84Q239 391 239.9 387.6Z'
        />
        <path
          fill='none'
          stroke={`url(#${rimId})`}
          strokeWidth='1.2'
          d='M241.15 387.9L271.25 275.3Q273 268.6 280 268.3L413 262.3Q422.3 261.8 419.75 271.7L390 381'
        />
        <g
          transform='translate(307 300) scale(.50) skewX(-15) skewY(-2.3)'
          fill='none'
          stroke='var(--murr-emblem)'
          strokeWidth='13'
          strokeLinecap='round'
        >
          <path className={styles.rod} d='M40 72V25' />
          <path className={styles.rod} d='M66 79V18' />
          <path className={styles.rod} d='M92 72V25' />
        </g>
      </svg>
      <svg
        aria-hidden='true'
        className={styles.grain}
        width='100%'
        height='100%'
      >
        <filter id={grainId}>
          <feTurbulence
            type='fractalNoise'
            baseFrequency='.82'
            numOctaves='3'
            stitchTiles='stitch'
          />
        </filter>
        <rect width='100%' height='100%' filter={`url(#${grainId})`} />
      </svg>
    </div>
  );
};
