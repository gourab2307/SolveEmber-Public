import React from 'react';

export function SolveEmberLogo({ compact = false, hideWordmarkOnMobile = false }) {
  return <span className="inline-flex items-center gap-2.5 whitespace-nowrap" aria-label="SolveEmber">
    <img src="/solveember-mark.svg" alt="" className={compact ? 'h-9 w-8' : 'h-11 w-10'}/>
    <span className={`${compact ? 'text-xl font-bold tracking-[-.045em]' : 'text-2xl font-bold tracking-[-.055em]'} ${hideWordmarkOnMobile ? 'hidden sm:inline' : ''}`}><span className="text-[#F5F5F5]">Solve</span><span className="text-[#FF7043]">Ember</span></span>
  </span>;
}
