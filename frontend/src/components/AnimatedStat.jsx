import React, { useEffect, useRef } from 'react';

export function AnimatedStat({ value, statKey, alreadyPlayed, onPlayed }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !Number.isFinite(value)) return;
    const finish = () => { element.textContent = value.toLocaleString(); onPlayed(statKey); };
    if (alreadyPlayed || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      finish(); return;
    }
    let animation = 0, started = false;
    const observer = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting || started) return;
      started = true; observer.disconnect();
      const start = performance.now();
      const tick = now => {
        const progress = Math.min(1, (now - start) / 850);
        const eased = 1 - (1 - progress) ** 3;
        element.textContent = Math.round(value * eased).toLocaleString();
        if (progress < 1) animation = requestAnimationFrame(tick);
        else finish();
      };
      animation = requestAnimationFrame(tick);
    }, { threshold: .35 });
    observer.observe(element);
    return () => { observer.disconnect(); if (animation) cancelAnimationFrame(animation); };
  }, [value, statKey, alreadyPlayed, onPlayed]);
  return <strong ref={ref} className="block text-3xl leading-none tracking-tight text-white sm:text-4xl">{alreadyPlayed ? value.toLocaleString() : '0'}</strong>;
}
