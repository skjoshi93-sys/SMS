import React, { useState, useEffect } from 'react';

interface RollingDigitProps {
  digit: number;
  duration?: number;
  delay?: number;
}

const RollingDigit: React.FC<RollingDigitProps> = ({ digit, duration = 9000, delay = 0 }) => {
  const [currentDigit, setCurrentDigit] = useState(0);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setCurrentDigit(digit);
    });
    return () => cancelAnimationFrame(rafId);
  }, [digit]);

  return (
    <span
      className="inline-block overflow-hidden relative"
      style={{
        height: '1em',
        lineHeight: '1',
        verticalAlign: 'baseline',
      }}
    >
      <span
        className="flex flex-col text-center"
        style={{
          transform: `translateY(-${currentDigit * 10}%)`,
          transition: `transform ${duration}ms cubic-bezier(0.34, 1.56, 0.64, 1) ${delay}ms`,
          willChange: 'transform',
        }}
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
          <span
            key={num}
            className="flex items-center justify-center select-none"
            style={{ height: '1em', lineHeight: '1' }}
          >
            {num}
          </span>
        ))}
      </span>
    </span>
  );
};

export interface OdometerNumberProps {
  value: string | number;
  className?: string;
  duration?: number;
}

export const OdometerNumber: React.FC<OdometerNumberProps> = ({
  value,
  className = '',
  duration = 9000,
}) => {
  const stringVal = typeof value === 'number' ? value.toLocaleString() : String(value ?? '0');
  const chars = stringVal.split('');

  // Stagger calculation for sequential rolling effect
  let digitIndex = 0;

  return (
    <span
      className={`inline-flex items-baseline [font-variant-numeric:tabular-nums] select-none ${className}`}
      style={{ lineHeight: '1' }}
    >
      {chars.map((char, index) => {
        const isDigit = /^[0-9]$/.test(char);
        if (!isDigit) {
          return (
            <span
              key={`non-digit-${index}`}
              className="inline-block select-none"
              style={{ height: '1em', lineHeight: '1', verticalAlign: 'baseline' }}
            >
              {char}
            </span>
          );
        }

        const targetDigit = parseInt(char, 10);
        const delay = digitIndex * 40; // 40ms stagger per digit for smooth odometer wave
        digitIndex++;

        return (
          <RollingDigit
            key={`rolling-digit-${index}`}
            digit={targetDigit}
            duration={duration}
            delay={delay}
          />
        );
      })}
    </span>
  );
};

export default OdometerNumber;
