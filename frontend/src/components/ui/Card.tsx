import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, hover = false, className = '', ...props }) => {
  return (
    <div
      className={`bg-slate-900/70 border border-slate-800/80 rounded-xl p-5 backdrop-blur-sm ${
        hover ? 'hover:border-slate-700 hover:bg-slate-900/90 transition-all duration-200' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
