import { useId } from 'react';

import styles from './night-scene.module.css';

type Props = {
  className?: string;
  pose?: 'idle' | 'password' | 'work' | 'done';
};

export const NightScene = ({ pose = 'idle', className }: Props) => {
  const lidsId = useId();
  return (
    <div className={`@container relative overflow-hidden ${className ?? ''}`}>
      <svg
        className={styles.scene}
        data-pose={pose}
        role='img'
        aria-label='Кошка за ноутбуком в лунном свете'
        viewBox='0 0 440 480'
        preserveAspectRatio='xMidYMid slice'
      >
        <path fill='#625985' d='M0 0H440V480H0Z' />
        <circle fill='#fff3d6' cx='0' cy='0' r='0.7' />
        <circle fill='#fff3d6' cx='157' cy='41' r='1.15' />
        <circle fill='#fff3d6' cx='314' cy='82' r='1.6' />
        <circle fill='#fff3d6' cx='31' cy='123' r='0.7' />
        <circle fill='#fff3d6' cx='188' cy='164' r='1.15' />
        <circle fill='#fff3d6' cx='345' cy='205' r='1.6' />
        <circle fill='#fff3d6' cx='62' cy='246' r='0.7' />
        <circle fill='#fff3d6' cx='219' cy='10' r='1.15' />
        <circle fill='#fff3d6' cx='376' cy='51' r='1.6' />
        <circle fill='#fff3d6' cx='93' cy='92' r='0.7' />
        <circle fill='#fff3d6' cx='250' cy='133' r='1.15' />
        <circle fill='#fff3d6' cx='407' cy='174' r='1.6' />
        <circle fill='#fff3d6' cx='124' cy='215' r='0.7' />
        <circle fill='#fff3d6' cx='281' cy='256' r='1.15' />
        <circle fill='#fff3d6' cx='438' cy='20' r='1.6' />
        <circle fill='#fff3d6' cx='155' cy='61' r='0.7' />
        <circle fill='#fff3d6' cx='312' cy='102' r='1.15' />
        <circle fill='#fff3d6' cx='29' cy='143' r='1.6' />
        <circle fill='#fff3d6' cx='186' cy='184' r='0.7' />
        <circle fill='#fff3d6' cx='343' cy='225' r='1.15' />
        <circle fill='#fff3d6' cx='60' cy='266' r='1.6' />
        <circle fill='#fff3d6' cx='217' cy='30' r='0.7' />
        <circle fill='#fff3d6' cx='374' cy='71' r='1.15' />
        <circle fill='#fff3d6' cx='91' cy='112' r='1.6' />
        <circle fill='#fff3d6' cx='248' cy='153' r='0.7' />
        <circle fill='#fff3d6' cx='405' cy='194' r='1.15' />
        <circle fill='#fff3d6' cx='122' cy='235' r='1.6' />
        <circle fill='#fff3d6' cx='279' cy='276' r='0.7' />
        <circle fill='#fff3d6' cx='436' cy='40' r='1.15' />
        <circle fill='#fff3d6' cx='153' cy='81' r='1.6' />
        <circle fill='#fff3d6' cx='310' cy='122' r='0.7' />
        <circle fill='#fff3d6' cx='27' cy='163' r='1.15' />
        <circle fill='#fff3d6' cx='184' cy='204' r='1.6' />
        <circle fill='#fff3d6' cx='341' cy='245' r='0.7' />
        <circle fill='#fff3d6' cx='58' cy='9' r='1.15' />
        <circle fill='#fff3d6' cx='215' cy='50' r='1.6' />
        <circle fill='#fff3d6' cx='372' cy='91' r='0.7' />
        <circle fill='#fff3d6' cx='89' cy='132' r='1.15' />
        <circle fill='#fff3d6' cx='246' cy='173' r='1.6' />
        <circle fill='#fff3d6' cx='403' cy='214' r='0.7' />
        <circle fill='#fff3d6' cx='120' cy='255' r='1.15' />
        <circle fill='#fff3d6' cx='277' cy='19' r='1.6' />
        <circle fill='#fff3d6' cx='434' cy='60' r='0.7' />
        <circle fill='#fff3d6' cx='151' cy='101' r='1.15' />
        <circle fill='#fff3d6' cx='308' cy='142' r='1.6' />
        <circle cx='318' cy='108' r='66' fill='#ffe5b4' />
        <path
          fill='#b799cb'
          className={styles.mist}
          d='M226 174Q247 167 284 164Q320 139 352 157L447 174ZM84 122Q104 113 143 114Q167 90 197 112L267 122Z'
        />
        <g transform='translate(-10 225)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(29 262)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='86' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(68 299)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='23' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(107 237)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='67' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(146 274)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(185 311)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='86' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(224 249)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='23' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(263 286)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='67' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(302 323)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(341 261)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='86' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(380 298)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='23' y='10' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='48' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='86' width='7' height='10' fill='#fdd591' />
        </g>
        <g transform='translate(419 236)'>
          <rect width='43' height='233' fill='#534b78' />
          <rect x='7' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='29' width='7' height='10' fill='#fdd591' />
          <rect x='7' y='67' width='7' height='10' fill='#fdd591' />
          <rect x='23' y='67' width='7' height='10' fill='#fdd591' />
        </g>
        <path
          fill='#423c64'
          d='M0 306L78 275 189 346 321 287 360 300 440 255V480H0Z'
        />
        <path
          stroke='#17152c'
          strokeWidth='12'
          d='M50 0V400M394 0V400M0 28H440'
        />
        <path fill='#9373b6' d='M0 363H440V480H0Z' />
        <path fill='#18142f' d='M0 388L440 367V480H0Z' />
        <path fill='#8f76b4' d='M0 310H440V480H0Z' />
        <path fill='#4b3c72' d='M0 324L440 380V480H0Z' />
        <path fill='#1e1934' d='M153 367L0 407V480L354 379Z' />
        <g transform='translate(-33 -5) scale(.39)'>
          <defs>
            <clipPath id={lidsId}>
              <path d='M531 391Q585 391 607 441Q549 445 531 391M708 391Q654 391 632 441Q690 445 708 391' />
            </clipPath>
          </defs>
          <g fill='#222638'>
            <path d='M409 973C163 906 154 563 355 537C469 518 492 644 401 628C259 595 271 831 389 901L440 923Z' />
            <path d='M398 967C334 867 361 722 450 635C522 563 550 516 550 458L686 451C676 516 730 581 706 698C690 779 663 911 688 961Z' />
            <g className={styles.portrait}>
              <path d='M550 477Q498 427 515 361L520 284Q521 258 534 274L591 342Q615 339 642 342L698 274Q713 257 713 285L716 363Q734 432 685 478Q651 501 617 505Q581 501 550 477Z' />
              <path
                fill='#121421'
                d='M538 308L572 352L534 365ZM697 308L661 352L701 365Z'
              />
              <g className={styles.eyes}>
                <g clipPath={`url(#${lidsId})`}>
                  <rect
                    x='525'
                    y='380'
                    width='190'
                    height='80'
                    fill='#54e3ae'
                  />
                  <g className={styles.gaze} fill='#111d2b'>
                    <ellipse cx='574' cy='402' rx='8' ry='33' />
                    <ellipse cx='668' cy='402' rx='8' ry='33' />
                  </g>
                </g>
              </g>
              <path
                className={styles.closed}
                opacity='0'
                d='M539 411Q561 442 600 425M638 425Q677 442 699 411'
                stroke='#54e3ae'
                fill='none'
                strokeWidth='6'
                strokeLinecap='round'
              />
            </g>
          </g>
        </g>
        <g transform='translate(-7 -4) scale(.96)'>
          <path fill='#1a1730' d='M63 398L0 443V430L52 394Z' />
          <ellipse cx='63' cy='396' rx='38' ry='5' fill='#24213d' />
          <path fill='#322747' d='M41 365H83L77 395H46Z' />
          <path
            fill='none'
            stroke='#322747'
            strokeWidth='5'
            d='M44 370Q23 364 34 381L46 389'
          />
          <ellipse cx='62' cy='365' rx='21' ry='2' fill='#ffdcab' />
          <path
            className={styles.steam}
            fill='#f4d6ff'
            d='M62 364C36 340 92 333 60 309C78 331 25 341 62 364'
          />
        </g>
        <path fill='#1a1831' d='M182 392L34 480H86L360 392Z' />
        <path fill='#9987ba' d='M180 383L265 374 347 386 338 398 180 394Z' />
        <path
          fill='#dbc7ff'
          d='M242 387L270 274Q271 267 281 267H415Q425 267 421 279L391 382Q389 389 383 389L237 398Z'
        />
        <g
          transform='translate(307 303) scale(.50) skewX(-17)'
          fill='none'
          stroke='#292040'
          strokeWidth='13'
          strokeLinecap='round'
        >
          <path className={styles.rod} d='M40 72V25' />
          <path className={styles.rod} d='M66 79V18' />
          <path className={styles.rod} d='M92 72V25' />
        </g>
        <path fill='#1a1732' d='M292 450L440 427V480H292Z' />
        <path fill='#bda9dd' d='M292 450L440 466V480L292 467Z' />
      </svg>
    </div>
  );
};
