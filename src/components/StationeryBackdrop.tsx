/**
 * Living Japanese Stationery Ambient Backdrop (z-index: 0, pointer-events: none).
 * Renders 7 ultra-subtle, slow-drifting Pompompurin stationery motifs around
 * outer viewport margins so center study content stays crisp and readable.
 * Automatically hidden when prefers-reduced-motion: reduce is enabled.
 */
export function StationeryBackdrop() {
  return (
    <div className="stationery-backdrop" aria-hidden="true">
      {/* 1. Top-Left: Caramel Pudding Cup */}
      <svg
        className="stationery-motif stationery-motif--1"
        width="88"
        height="88"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <ellipse
          cx="32"
          cy="50"
          rx="22"
          ry="5.5"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M17 28 L21 48 H43 L47 28 Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M16 28 C19 17 45 17 48 28 C44 31 40 28.5 36 31 C32 28.5 28 31 24 29 C21 30.5 18 30 16 28 Z"
          fill="currentColor"
          fillOpacity="0.32"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* 2. Top-Right: Signature Brown Beret */}
      <svg
        className="stationery-motif stationery-motif--2"
        width="92"
        height="64"
        viewBox="0 0 76 52"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <ellipse
          cx="38"
          cy="30"
          rx="28"
          ry="12"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M38 18 L38 10"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M23 26 C29 23 36 22.5 43 23.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>

      {/* 3. Mid-Left: Mini Paw Print */}
      <svg
        className="stationery-motif stationery-motif--3"
        width="68"
        height="68"
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M16 30 C16 25.5 19.5 22.5 24 22.5 C28.5 22.5 32 25.5 32 30 C32 33 29.4 35 26.5 34.4 C24.8 34 23.2 34 21.5 34.4 C18.6 35 16 33 16 30 Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle
          cx="14"
          cy="20"
          r="3.5"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <circle
          cx="24"
          cy="15.5"
          r="3.8"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <circle
          cx="34"
          cy="20"
          r="3.5"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2.5"
        />
      </svg>

      {/* 4. Mid-Right: Four-Point Sparkle Cluster */}
      <svg
        className="stationery-motif stationery-motif--4"
        width="74"
        height="74"
        viewBox="0 0 60 60"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M28 8 L32.2 21.8 L46 26 L32.2 30.2 L28 44 L23.8 30.2 L10 26 L23.8 21.8 Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M46 38 L47.8 43.2 L53 45 L47.8 46.8 L46 52 L44.2 46.8 L39 45 L44.2 43.2 Z"
          fill="currentColor"
          fillOpacity="0.24"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>

      {/* 5. Bottom-Left: Muffin the Hamster Silhouette */}
      <svg
        className="stationery-motif stationery-motif--5"
        width="86"
        height="78"
        viewBox="0 0 72 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Round hamster ears */}
        <circle
          cx="22"
          cy="20"
          r="7"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <circle
          cx="50"
          cy="20"
          r="7"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        {/* Chubby Muffin body */}
        <path
          d="M16 42 C16 26 24 18 36 18 C48 18 56 26 56 42 C56 51 48 56 36 56 C24 56 16 51 16 42 Z"
          fill="currentColor"
          fillOpacity="0.15"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Tiny eyes & whiskers */}
        <circle cx="29" cy="34" r="2.2" fill="currentColor" />
        <circle cx="43" cy="34" r="2.2" fill="currentColor" />
        <path
          d="M33 39 C34.5 40.8 37.5 40.8 39 39"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M13 36 L20 37 M13 41 L20 40.5 M59 36 L52 37 M59 41 L52 40.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      {/* 6. Bottom-Right: Mini Caramel Pudding Cup */}
      <svg
        className="stationery-motif stationery-motif--6"
        width="76"
        height="76"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <ellipse
          cx="32"
          cy="49"
          rx="20"
          ry="5"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M19 29 L22 47 H42 L45 29 Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M18 29 C20.5 19 43.5 19 46 29 C42.5 31.5 38.5 29 35 31.2 C31.5 29 28 31.2 24.5 29.5 C22 30.8 19.8 30.4 18 29 Z"
          fill="currentColor"
          fillOpacity="0.3"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* 7. Upper-Left-Center Margin: Four-Point Sparkle */}
      <svg
        className="stationery-motif stationery-motif--7"
        width="52"
        height="52"
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M24 8 L27.2 20.8 L40 24 L27.2 27.2 L24 40 L20.8 27.2 L8 24 L20.8 20.8 Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
