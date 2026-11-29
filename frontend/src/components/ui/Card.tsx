import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, hover = false, className = '', ...props }) => {
  return (
    <div
      className={`bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs text-slate-800 ${
        hover ? 'hover:border-slate-300 hover:shadow-sm transition-all duration-200' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
