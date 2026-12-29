import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Layers3, TrendingUp } from 'lucide-react';
import { SolveEmberLogo } from './SolveEmberLogo';
import { HoneycombBackdrop } from './HoneycombBackdrop';
import '../landing.css';

const features = [[BookOpen,'Practice coding problems'],[Layers3,'Master algorithmic patterns'],[TrendingUp,'Track your coding journey']];
export function AuthLayout({ children }) {
  const brandingRef = useRef(null);
  return <div className="se-app grid min-h-dvh min-w-0 lg:grid-cols-2">
    <section ref={brandingRef} className="relative isolate min-w-0 overflow-hidden border-b border-[#292a30] px-5 py-6 sm:px-10 lg:flex lg:min-h-dvh lg:flex-col lg:justify-between lg:border-b-0 lg:border-r lg:px-12 lg:py-9" aria-label="SolveEmber introduction">
      <HoneycombBackdrop heroRef={brandingRef} landingRef={brandingRef}/>
      <Link to="/" className="relative z-10 inline-flex w-fit rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ffb454]" aria-label="SolveEmber home"><SolveEmberLogo compact/></Link>
      <div className="relative z-10 mt-8 max-w-xl lg:my-auto"><h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl xl:text-5xl">Think deeper.<br/>Solve smarter.<br/><span className="se-gradient-text">Master DSA.</span></h2><p className="mt-3 max-w-md text-sm leading-6 text-[#b8b8be] sm:text-base">Build stronger problem-solving habits with focused C++ practice and clear progress.</p><ul className="mt-5 grid gap-2 text-sm text-[#dedee1] sm:grid-cols-3 lg:grid-cols-1">{features.map(([Icon,text]) => <li key={text} className="flex items-center gap-2"><Icon size={17} className="shrink-0 text-[#ff8a43]"/>{text}</li>)}</ul></div>
    </section>
    <div className="flex min-w-0 items-center justify-center bg-[#111214] px-4 py-7 sm:px-8 lg:min-h-dvh lg:px-10"><div className="w-full max-w-md rounded-2xl border border-[#303136] bg-[#18191c] p-5 shadow-xl sm:p-8">{children}</div></div>
  </div>;
}
