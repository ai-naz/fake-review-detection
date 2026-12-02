// Minimal line icons (24px grid, currentColor)
const I = ({ d, size = 18, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    {d}
  </svg>
);

export const Search = (p) => <I {...p} d={<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>} />;
export const Upload = (p) => <I {...p} d={<><path d="M12 16V4m0 0L7 9m5-5 5 5" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></>} />;
export const Download = (p) => <I {...p} d={<><path d="M12 4v12m0 0-5-5m5 5 5-5" /><path d="M4 18v0a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2" /></>} />;
export const ThumbUp = (p) => <I {...p} d={<><path d="M7 10v10H4V10h3Z" /><path d="M7 10l4-7a2 2 0 0 1 3 2l-1 4h6a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7" /></>} />;
export const ThumbDown = (p) => <I {...p} d={<><path d="M7 14V4H4v10h3Z" /><path d="M7 14l4 7a2 2 0 0 0 3-2l-1-4h6a2 2 0 0 0 2-2.3l-1.2-7A2 2 0 0 0 17.8 4H7" /></>} />;
export const Chat = (p) => <I {...p} d={<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12Z" />} />;
export const Flag = (p) => <I {...p} d={<><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></>} />;
export const Coin = (p) => <I {...p} d={<><circle cx="12" cy="12" r="8" /><path d="M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4M12 8v1.5M12 15.5V17" /></>} />;
export const File = (p) => <I {...p} d={<><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5" /></>} />;
export const Shield = (p) => <I {...p} d={<><path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>} />;
export const Check = (p) => <I {...p} d={<path d="m5 12 5 5 9-10" />} />;
export const X = (p) => <I {...p} d={<path d="M6 6l12 12M18 6 6 18" />} />;
export const Eye = (p) => <I {...p} d={<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>} />;
export const EyeOff = (p) => <I {...p} d={<><path d="M3 3l18 18" /><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /></>} />;
export const Trash = (p) => <I {...p} d={<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>} />;
export const Menu = (p) => <I {...p} d={<path d="M4 7h16M4 12h16M4 17h16" />} />;
export const Sliders = (p) => <I {...p} d={<><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>} />;
export const Arrow = (p) => <I {...p} d={<path d="M5 12h14m-5-5 5 5-5 5" />} />;
export const Back = (p) => <I {...p} d={<path d="M19 12H5m5 5-5-5 5-5" />} />;
export const Swap = (p) => <I {...p} d={<><path d="M5 9h13l-4-4" /><path d="M19 15H6l4 4" /></>} />;
export const Sparkle = (p) => <I {...p} d={<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />} />;
