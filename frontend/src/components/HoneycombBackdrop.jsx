import React, { useEffect, useRef } from 'react';

const width = 92;
const height = 80;
const radius = 245;

export function HoneycombBackdrop({ heroRef, landingRef }) {
  const sceneRef = useRef(null);
  const canvasRef = useRef(null);
  const glowRef = useRef(null);

  useEffect(() => {
    const hero = heroRef.current, landing = landingRef.current, scene = sceneRef.current;
    const canvas = canvasRef.current, glow = glowRef.current;
    if (!hero || !landing || !scene || !canvas || !glow || !window.matchMedia('(pointer: fine)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    let cells = [], sceneWidth = 0, sceneHeight = 0, frame = 0, lastFrame = 0;
    let landingRect = landing.getBoundingClientRect();
    const pointer = { x: -1000, y: -1000, active: false };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const resize = () => {
      const bounds = scene.getBoundingClientRect();
      sceneWidth = bounds.width; sceneHeight = bounds.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(sceneWidth * ratio); canvas.height = Math.round(sceneHeight * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      cells = [];
      for (let y = 0; y < sceneHeight; y += height) for (let x = 0; x < sceneWidth; x += width)
        cells.push({ x, y, cx: x + 46, cy: y + 40, intensity: 0 });
      landingRect = landing.getBoundingClientRect();
      schedule();
    };
    function draw(now) {
      frame = 0;
      const delta = Math.min(48, now - (lastFrame || now - 16)); lastFrame = now;
      context.clearRect(0, 0, sceneWidth, sceneHeight);
      let changing = false;
      for (const cell of cells) {
        const distance = Math.hypot(cell.cx - pointer.x, cell.cy - pointer.y);
        const target = pointer.active ? Math.max(0, 1 - distance / radius) ** 1.3 : 0;
        const next = target > cell.intensity ? Math.min(target, cell.intensity + delta / 145)
          : Math.max(target, cell.intensity - delta / 590);
        if (Math.abs(next - target) > .01) changing = true;
        cell.intensity = next;
        if (next < .008) continue;
        const { x, y } = cell;
        context.beginPath();
        context.moveTo(x + 23, y + 1); context.lineTo(x + 69, y + 1);
        context.lineTo(x + 92, y + 40); context.lineTo(x + 69, y + 79);
        context.lineTo(x + 23, y + 79); context.lineTo(x, y + 40);
        context.closePath();
        if (next > .48) { context.fillStyle = `rgba(255, 112, 67, ${((next - .48) / .52 * .085).toFixed(3)})`; context.fill(); }
        context.strokeStyle = (Math.round(x / width + y / height) % 3 === 0)
          ? `rgba(255, 180, 84, ${(next * .78).toFixed(3)})`
          : `rgba(255, 112, 67, ${(next * .68).toFixed(3)})`;
        context.lineWidth = 1.4; context.stroke();
      }
      if (changing) schedule();
    }
    const move = event => {
      pointer.x = event.clientX - landingRect.left;
      pointer.y = event.clientY - landingRect.top;
      pointer.active = true;
      glow.style.left = `${pointer.x}px`; glow.style.top = `${pointer.y}px`;
      glow.style.opacity = '1';
      const dx = (pointer.x / Math.max(1, sceneWidth) - .5) * 10;
      const dy = (pointer.y / Math.max(1, sceneHeight) - .5) * 8;
      scene.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      schedule();
    };
    const leave = () => { pointer.active = false; glow.style.opacity = '0'; scene.style.transform = 'translate3d(0, 0, 0)'; schedule(); };
    const observer = new ResizeObserver(resize);
    observer.observe(scene);
    hero.addEventListener('pointerenter', move);
    hero.addEventListener('pointermove', move, { passive: true });
    hero.addEventListener('pointerleave', leave);
    const onScroll = () => { landingRect = landing.getBoundingClientRect(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    resize();
    return () => {
      observer.disconnect(); hero.removeEventListener('pointerenter', move); hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', leave); window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [heroRef, landingRef]);

  return <div ref={sceneRef} className="se-hex-scene pointer-events-none absolute inset-x-0 top-0 h-[780px]" aria-hidden="true">
    <svg className="se-hex absolute inset-0 h-full w-full"><defs><pattern id="se-hex-pattern" width="92" height="80" patternUnits="userSpaceOnUse"><path d="M23 1h46l23 39-23 39H23L0 40Z" fill="none" stroke="#28292c" strokeWidth="1"/></pattern><linearGradient id="se-hex-fade" x1="0" y1="0" x2="0" y2="1"><stop stopColor="white" stopOpacity=".48"/><stop offset="1" stopColor="white" stopOpacity="0"/></linearGradient><mask id="se-hex-mask"><rect width="100%" height="100%" fill="url(#se-hex-fade)"/></mask></defs><rect width="100%" height="100%" fill="url(#se-hex-pattern)" mask="url(#se-hex-mask)"/></svg>
    <canvas ref={canvasRef} className="se-hex-canvas absolute inset-0 h-full w-full"/>
    <div ref={glowRef} className="se-cursor-glow absolute"/>
  </div>;
}
