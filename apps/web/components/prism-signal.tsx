/** Decorative signal paths, no simulated measurements or product claims. */
export function PrismSignal() {
  return (
    <div className="prism-signal" aria-hidden="true">
      <div className="prism-signal__light" />
      <div className="prism-signal__plane prism-signal__plane--far" />
      <div className="prism-signal__plane prism-signal__plane--near" />
      <svg className="prism-signal__diagram" viewBox="0 0 500 330" fill="none">
        <defs>
          <linearGradient
            id="prism-signal-line"
            x1="32"
            y1="0"
            x2="468"
            y2="220"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="var(--prism-accent)" />
            <stop offset="1" stopColor="var(--radar-mint)" />
          </linearGradient>
          <linearGradient
            id="prism-signal-core"
            x1="205"
            y1="107"
            x2="307"
            y2="228"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="var(--prism-accent-soft)" />
            <stop offset="1" stopColor="var(--prism-bg)" />
          </linearGradient>
        </defs>
        <g stroke="url(#prism-signal-line)" strokeWidth="2" opacity=".45">
          <path d="M30 73H114Q144 73 159 101L199 165H316Q338 165 356 142L378 116Q390 100 417 100H468" />
          <path d="M30 165H468" />
          <path d="M30 257H114Q144 257 159 229L199 165H316Q338 165 356 188L378 214Q390 230 417 230H468" />
        </g>
        <g stroke="url(#prism-signal-line)" strokeWidth="4" strokeLinecap="round">
          <path
            className="prism-signal__pulse"
            pathLength="100"
            d="M30 73H114Q144 73 159 101L199 165H316Q338 165 356 142L378 116Q390 100 417 100H468"
          />
          <path
            className="prism-signal__pulse prism-signal__pulse--mid"
            pathLength="100"
            d="M30 165H468"
          />
          <path
            className="prism-signal__pulse prism-signal__pulse--low"
            pathLength="100"
            d="M30 257H114Q144 257 159 229L199 165H316Q338 165 356 188L378 214Q390 230 417 230H468"
          />
        </g>
        <g stroke="var(--prism-accent)" strokeWidth="2" fill="var(--prism-bg)">
          <circle cx="30" cy="73" r="6" />
          <circle cx="30" cy="165" r="6" />
          <circle cx="30" cy="257" r="6" />
          <circle cx="468" cy="100" r="6" />
          <circle cx="468" cy="165" r="6" />
          <circle cx="468" cy="230" r="6" />
        </g>
        <g
          className="prism-signal__core"
          stroke="url(#prism-signal-line)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        >
          <path d="M250 83 324 165 250 247 176 165Z" fill="url(#prism-signal-core)" opacity=".72" />
          <path d="M250 105 305 165 250 225 195 165Z" fill="url(#prism-signal-core)" />
          <path d="M250 126 278 182H222Z" fill="none" strokeWidth="3" />
          <path d="M236 156 264 156 278 182" fill="none" strokeWidth="2" />
          <path d="M250 182V207M237 194H263" fill="none" opacity=".6" />
        </g>
      </svg>
    </div>
  );
}
