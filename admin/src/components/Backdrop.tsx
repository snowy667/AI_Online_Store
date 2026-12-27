import { useId } from "react";

export function Backdrop({ variant = "admin" }: { variant?: "admin" | "storefront" }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const goldA = `gold-a-${uid}`;
  const goldB = `gold-b-${uid}`;
  const silver = `silver-${uid}`;
  const glow = `glow-${uid}`;
  return (
    <div className={`backdrop backdrop--${variant}`} aria-hidden="true">
      <div className="backdrop__wash backdrop__wash--a" />
      <div className="backdrop__wash backdrop__wash--b" />
      <div className="backdrop__stars" />
      <svg className="backdrop__halo" viewBox="0 0 900 900" fill="none">
        <defs>
          <linearGradient id={goldA} x1="110" y1="90" x2="800" y2="820" gradientUnits="userSpaceOnUse">
            <stop stopColor="#f4e8c9" />
            <stop offset=".46" stopColor="#b58a3c" />
            <stop offset=".72" stopColor="#e7d6ac" />
            <stop offset="1" stopColor="#9b7a3f" />
          </linearGradient>
          <linearGradient id={goldB} x1="160" y1="780" x2="760" y2="120" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ffffff" stopOpacity=".1" />
            <stop offset=".5" stopColor="#b58a3c" stopOpacity=".65" />
            <stop offset="1" stopColor="#ffffff" stopOpacity=".2" />
          </linearGradient>
          <radialGradient id={glow} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(450 450) rotate(90) scale(420)">
            <stop stopColor="#d7b36d" stopOpacity=".15" />
            <stop offset=".58" stopColor="#b58a3c" stopOpacity=".04" />
            <stop offset="1" stopColor="#b58a3c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={silver} x1="110" y1="130" x2="790" y2="790" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ffffff" />
            <stop offset=".48" stopColor="#b8c3ce" />
            <stop offset="1" stopColor="#ffffff" stopOpacity=".35" />
          </linearGradient>
        </defs>
        <circle cx="450" cy="450" r="420" fill={`url(#${glow})`} />
        <circle cx="450" cy="450" r="412" stroke={`url(#${goldA})`} strokeOpacity=".62" />
        <circle cx="450" cy="450" r="386" stroke={`url(#${silver})`} strokeOpacity=".55" />
        <circle cx="450" cy="450" r="344" stroke={`url(#${goldB})`} strokeDasharray="1 9" strokeLinecap="round" />
        <circle cx="450" cy="450" r="302" stroke={`url(#${silver})`} strokeOpacity=".3" />
        <path d="M450 20a430 430 0 0 1 304 126" stroke={`url(#${goldA})`} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M450 880A430 430 0 0 1 146 754" stroke={`url(#${goldA})`} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M450 168a282 282 0 0 1 244 141" stroke={`url(#${goldA})`} strokeWidth="1.2" strokeLinecap="round" />
        <path d="M450 732a282 282 0 0 1-244-141" stroke={`url(#${goldA})`} strokeWidth="1.2" strokeLinecap="round" />
        <path d="M450 108v86M450 706v86M108 450h86M706 450h86" stroke={`url(#${goldA})`} strokeOpacity=".55" />
        <path d="m450 92 12 358-12 358-12-358Z" stroke={`url(#${goldA})`} strokeOpacity=".34" />
        <path d="m92 450 358-12 358 12-358 12Z" stroke={`url(#${goldA})`} strokeOpacity=".34" />
        <g stroke={`url(#${goldA})`} strokeOpacity=".48">
          {Array.from({ length: 48 }).map((_, index) => {
            const angle = (index / 48) * Math.PI * 2;
            const x1 = 450 + Math.cos(angle) * 414;
            const y1 = 450 + Math.sin(angle) * 414;
            const x2 = 450 + Math.cos(angle) * (index % 4 === 0 ? 398 : 407);
            const y2 = 450 + Math.sin(angle) * (index % 4 === 0 ? 398 : 407);
            return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>
        <g transform="translate(450 450)">
          <path d="M0-432 24-402 0-372-24-402Z" fill={`url(#${goldA})`} fillOpacity=".68" />
          <circle r="7" fill={`url(#${goldA})`} />
        </g>
        <g fill={`url(#${goldA})`} fillOpacity=".55">
          <circle cx="118" cy="271" r="3" />
          <circle cx="804" cy="573" r="3" />
          <circle cx="637" cy="96" r="4" />
          <circle cx="250" cy="826" r="4" />
        </g>
      </svg>
      <svg className="backdrop__shards" viewBox="0 0 560 560" fill="none">
        <path d="m400 44 32 142-112 102-32-142Z" fill="#ffffff" fillOpacity=".42" stroke={`url(#${goldA})`} />
        <path d="m432 186 34 164-146-62 112-102Z" fill="#dfe5eb" fillOpacity=".38" stroke={`url(#${silver})`} />
        <path d="m320 288 146 62-118 132-60-132Z" fill="#ffffff" fillOpacity=".32" stroke={`url(#${goldA})`} strokeOpacity=".6" />
        <path d="m288 350 60 132-128-32 68-100Z" fill="#d5b36b" fillOpacity=".1" stroke={`url(#${goldA})`} strokeOpacity=".65" />
        <path d="M160 426 288 350 220 450Z" fill="#ffffff" fillOpacity=".4" stroke={`url(#${silver})`} />
        <path d="m112 108 22 66-58 18 16-64Z" fill="#ffffff" fillOpacity=".45" stroke={`url(#${goldA})`} strokeOpacity=".55" />
        <circle cx="454" cy="120" r="5" fill={`url(#${goldA})`} />
        <circle cx="500" cy="410" r="3.5" fill={`url(#${goldA})`} />
        <circle cx="76" cy="202" r="3" fill={`url(#${goldA})`} />
      </svg>
      <div className="backdrop__grid" />
      <div className="backdrop__corner backdrop__corner--tl" />
      <div className="backdrop__corner backdrop__corner--br" />
      <div className="backdrop__signature">
        <span>XIAOMAN</span>
        <i />
        <span>SILVER PROTOCOL</span>
      </div>
    </div>
  );
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`brand-mark ${compact ? "brand-mark--compact" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none">
        <path d="M24 3 32.5 11.5 45 24 32.5 36.5 24 45 15.5 36.5 3 24 15.5 11.5Z" stroke="currentColor" strokeWidth="1.4" />
        <path d="M24 11 28.5 19.5 37 24 28.5 28.5 24 37 19.5 28.5 11 24 19.5 19.5Z" fill="currentColor" fillOpacity=".16" stroke="currentColor" />
        <path d="M24 17.5 26.4 21.6 30.5 24 26.4 26.4 24 30.5 21.6 26.4 17.5 24 21.6 21.6Z" fill="currentColor" />
        <circle cx="24" cy="24" r="21" stroke="currentColor" strokeOpacity=".35" strokeDasharray="2 4" />
      </svg>
    </span>
  );
}
