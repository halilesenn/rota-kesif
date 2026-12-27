import React from 'react'

const paths = {
  logo: <path d="m21 3-6.4 17.1a.5.5 0 0 1-.94-.03L11 13 3.93 10.34a.5.5 0 0 1-.03-.94L21 3Z"/>,
  compass: <><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/></>,
  route: <><circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="7" r="2.5"/><path d="M8.5 17H17a2.5 2.5 0 0 0 0-5H7a2.5 2.5 0 0 1 0-5h8.5"/></>,
  heart: <path d="M20.8 4.6a5.2 5.2 0 0 0-7.4 0L12 6l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4l1.4 1.4L12 21l7.4-7.6 1.4-1.4a5.2 5.2 0 0 0 0-7.4Z"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  pin: <><path d="M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  search: <><circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4.5 4.5"/></>,
  right: <path d="m10 6 6 6-6 6"/>,
  left: <path d="m14 6-6 6 6 6"/>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  diagonal: <path d="M6 18 18 6M7 6h11v11"/>,
  grid: <><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></>,
  mountain: <path d="m3 19 6-12 3.3 6.2L15 8l6 11H3Zm4-8 1.9 1.7 1.9-1.7"/>,
  food: <path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M20 3c-3 1-5 4-5 8v3h5m0-11v18"/>,
  bed: <path d="M3 18V7m18 11V9M3 15h18M3 11h16a2 2 0 0 1 2 2v2M7 11V8h4v3"/>,
  coffee: <><path d="M4 8h13v4.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm13 1h1.5a2.5 2.5 0 0 1 0 5H17M3 21h16M8 3v2m5-2v2"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  camera: <><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.4"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  flag: <path d="M5 21V4c4-4 10 4 15 0v10c-5 4-11-4-15 0"/>,
  eye: <><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
  user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></>,
  bell: <path d="M6 9a6 6 0 0 1 12 0c0 5 3 6 3 7H3c0-1 3-2 3-7Zm4 10a2 2 0 0 0 4 0"/>,
  video: <><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/></>,
  share: <><path d="M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8"/></>,
  download: <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>,
}

export function Icon({ name, size = 20, className = '' }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
