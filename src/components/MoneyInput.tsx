import React from 'react';

export function formatInputDots(val: string | number | undefined | null): string {
  const digits = String(val ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

interface MoneyInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: string | number;
  onValueChange: (rawDigits: string) => void;
}

export const MoneyInput: React.FC<MoneyInputProps> = ({ value, onValueChange, className = '', ...rest }) => {
  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      value={formatInputDots(value)}
      onChange={(e) => {
        const raw = e.target.value.replace(/\D/g, '');
        onValueChange(raw);
      }}
      className={className}
    />
  );
};
