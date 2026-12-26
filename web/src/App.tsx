// The shared player binds its audio clock and gesture listeners to these stable hosts.
export function App() {
  return (
    <>
      <div id="shell">
        <section id="browse">
          <main id="page">
            <h2>Opening your library…</h2>
          </main>
          <footer>
            <div id="mini"></div>
            <div id="deskAccount" className="deskOnly"></div>
            <nav aria-label="Main navigation" className="dock">
              <span className="selection" aria-hidden="true"></span>
              <button
                type="button"
                data-do="home"
                aria-label="Home"
                aria-current="page"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3.25 10.1q0-1.5 1.22-2.45l5.62-4.54q1.91-1.57 3.82 0l5.62 4.54q1.22.95 1.22 2.45v8.1q0 2.6-2.6 2.6h-2.9q-1.1 0-1.1-1.1v-3.24a2.15 2.15 0 0 0-4.3 0v3.24q0 1.1-1.1 1.1h-2.9q-2.6 0-2.6-2.6Z" />
                </svg>
              </button>
              <button type="button" data-do="search" aria-label="Search">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="10.6" cy="10.6" r="7.6" />
                  <path d="m16.2 16.2 4.85 4.85" />
                </svg>
              </button>
              <button type="button" data-do="library" aria-label="Library">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="2.8" y="2.8" width="7.1" height="7.1" rx="2.55" />
                  <circle cx="17.65" cy="6.35" r="3.55" />
                  <rect x="2.8" y="14.1" width="7.1" height="7.1" rx="2.55" />
                  <rect x="14.1" y="14.1" width="7.1" height="7.1" rx="2.55" />
                </svg>
              </button>
            </nav>
            <div id="deskLinks" className="deskOnly"></div>
          </footer>
        </section>
        <section id="player" aria-label="Now playing"></section>
      </div>
      <dialog id="sheet"></dialog>
      <div id="notice" role="status"></div>
      <audio crossOrigin="anonymous" id="audio" preload="none"></audio>
    </>
  );
}
