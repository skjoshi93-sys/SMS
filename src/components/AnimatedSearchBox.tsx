import React, { useId, useState } from 'react';
import { X } from 'lucide-react';
import HindiTranslitInput from './HindiTranslitInput';

export interface AnimatedSearchBoxProps {
  value: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onValueChange?: (val: string) => void;
  onClear?: () => void;
  placeholder?: string;
  className?: string;
  innerClassName?: string;
  inputClassName?: string;
  iconClassName?: string;
  icon?: React.ReactNode;
  clearable?: boolean;
  clearTitle?: string;
  dataGuide?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  rounded?: string;
  variant?: 'slate' | 'white' | 'slate-glass' | 'transparent';
  size?: 'sm' | 'md' | 'lg';
  hindiTranslit?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  inputRef?: React.RefObject<HTMLInputElement>;
  rightElement?: React.ReactNode;
}

export const AnimatedSearchBox: React.FC<AnimatedSearchBoxProps> = ({
  value,
  onChange,
  onValueChange,
  onClear,
  placeholder = "Search...",
  className = "w-full",
  innerClassName = "",
  inputClassName = "",
  clearable = true,
  clearTitle = "Clear Search",
  dataGuide,
  id,
  name,
  disabled = false,
  autoFocus = false,
  rounded = "rounded-2xl",
  size = "md",
  hindiTranslit = false,
  onKeyDown,
  onFocus,
  onBlur,
  inputRef,
  rightElement
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const rawUid = useId().replace(/:/g, '');
  const gradientId = `google-search-glass-grad-${rawUid}`;

  const handleClear = () => {
    if (onClear) {
      onClear();
    } else if (onValueChange) {
      onValueChange('');
    } else if (onChange) {
      const syntheticEvent = {
        target: { value: '' }
      } as React.ChangeEvent<HTMLInputElement>;
      onChange(syntheticEvent);
    }
  };

  const getSizeStyles = () => {
    switch (size) {
      case 'sm':
        return {
          padding: 'py-2 pl-11.5 pr-9',
          text: 'text-xs font-medium',
          badgeLeft: 'left-2',
          badgeSize: 'w-7 h-7',
          glassSize: 'w-3.5 h-3.5'
        };
      case 'lg':
        return {
          padding: 'py-3 pl-13.5 pr-11',
          text: 'text-xs sm:text-sm font-semibold',
          badgeLeft: 'left-2.5',
          badgeSize: 'w-8.5 h-8.5',
          glassSize: 'w-4.5 h-4.5'
        };
      case 'md':
      default:
        return {
          padding: 'py-2.5 pl-12.5 pr-10',
          text: 'text-xs font-medium',
          badgeLeft: 'left-2',
          badgeSize: 'w-8 h-8',
          glassSize: 'w-4 h-4'
        };
    }
  };

  const sizeConfig = getSizeStyles();
  const isActive = isFocused || Boolean(value?.trim());

  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleInputBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    onBlur?.(e);
  };

  return (
    <div
      className={`group google-neon-outer-halo ${isActive ? 'is-focused' : ''} ${rounded} p-[1px] ${className} transition-transform duration-200`}
      data-guide={!hindiTranslit ? dataGuide : undefined}
      id={id ? `${id}-wrapper` : undefined}
    >
      {/* Layer 1: 3D Ambient Multi-Color Neon Halo behind outer box border */}
      <div className="google-neon-outer-blur" aria-hidden="true">
        <div className="google-neon-conic-spinner" />
      </div>

      {/* Layer 2: Crisp Rotating Multi-Color Neon Outer Perimeter Border */}
      <div className="google-neon-border-track" aria-hidden="true">
        <div
          className={`google-neon-conic-spinner transition-opacity duration-200 ${
            isActive ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
          }`}
        />
      </div>

      {/* Layer 3: Elevated 3D Inner Search Box Shell */}
      <div
        className={`relative z-10 ${rounded} transition-all duration-200 ${
          isFocused
            ? 'bg-white dark:bg-[#14171F] shadow-[0_6px_18px_-4px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_8px_22px_-4px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]'
            : 'bg-white/95 dark:bg-[#191E29] shadow-[0_3px_10px_-2px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_4px_12px_-2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)]'
        } ${hindiTranslit ? 'overflow-visible' : 'overflow-hidden'} ${innerClassName}`}
      >
        {/* Search Glass with Rotating 3D Multi-Color Neon Ring & Multi-Color Magnifying Glass */}
        <div
          aria-hidden="true"
          className={`absolute ${sizeConfig.badgeLeft} top-1/2 -translate-y-1/2 pointer-events-none z-10 flex items-center justify-center ${sizeConfig.badgeSize}`}
        >
          {/* Diffused 3D Neon Halo under the Search Glass */}
          <span
            className={`absolute -inset-[1px] rounded-full google-neon-glass-halo blur-[3px] transition-opacity duration-200 ${
              isActive ? 'opacity-80' : 'opacity-55'
            }`}
          />
          {/* Crisp Multi-Color Neon Rotating Ring around Search Glass Disc (1px) */}
          <span className="absolute inset-0 rounded-full p-[1px] overflow-hidden bg-white/90 dark:bg-white/15">
            <span className="absolute inset-[-40%] google-neon-glass-halo" />
          </span>
          {/* Elevated 3D Circular White/Dark Disc holding Multi-Color Search Glass */}
          <span className="relative z-10 w-[calc(100%-2px)] h-[calc(100%-2px)] rounded-full bg-white dark:bg-[#14171F] shadow-[0_2px_6px_rgba(15,23,42,0.14),inset_0_1px_1px_rgba(255,255,255,0.95)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.1)] flex items-center justify-center">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className={`${sizeConfig.glassSize} drop-shadow-[0_0_4px_rgba(66,133,244,0.45)]`}
            >
              <defs>
                <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#4285F4" />
                  <stop offset="35%" stopColor="#EA4335" />
                  <stop offset="70%" stopColor="#FBBC05" />
                  <stop offset="100%" stopColor="#34A853" />
                </linearGradient>
              </defs>
              <circle
                cx="11"
                cy="11"
                r="7"
                stroke={`url(#${gradientId})`}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d="m20 20-3.8-3.8"
                stroke={`url(#${gradientId})`}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </div>

        {hindiTranslit ? (
          <HindiTranslitInput
            id={id}
            inputRef={inputRef}
            value={value}
            onChange={(val) => {
              onValueChange?.(val);
              if (onChange) {
                const syntheticEvent = {
                  target: { value: val },
                  currentTarget: { value: val }
                } as React.ChangeEvent<HTMLInputElement>;
                onChange(syntheticEvent);
              }
            }}
            onKeyDown={onKeyDown}
            onFocus={handleInputFocus}
            onBlur={handleInputBlur}
            autoCommitOnBlur={false}
            placeholder={placeholder}
            disabled={disabled}
            autoFocus={autoFocus}
            dataGuide={dataGuide}
            unstyled
            className={`w-full bg-transparent border-none outline-none focus:outline-none focus:ring-0 ${rounded} text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 ${sizeConfig.padding} ${sizeConfig.text} ${inputClassName}`}
          />
        ) : (
          <input
            ref={inputRef}
            id={id}
            name={name}
            type="text"
            value={value}
            onChange={(e) => {
              onChange?.(e);
              onValueChange?.(e.target.value);
            }}
            onKeyDown={onKeyDown}
            onFocus={handleInputFocus}
            onBlur={handleInputBlur}
            placeholder={placeholder}
            disabled={disabled}
            autoFocus={autoFocus}
            className={`w-full bg-transparent border-none outline-none focus:outline-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 ${sizeConfig.padding} ${sizeConfig.text} ${inputClassName}`}
          />
        )}

        {clearable && value && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#0B57D0] dark:hover:text-[#A8C7FA] hover:bg-[#EFF4FB] dark:hover:bg-[#293246] rounded-full transition-colors z-10 cursor-pointer focus:outline-none"
            title={clearTitle}
            aria-label={clearTitle}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {rightElement && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10">
            {rightElement}
          </div>
        )}
      </div>
    </div>
  );
};

export default AnimatedSearchBox;
