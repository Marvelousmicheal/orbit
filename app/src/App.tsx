import { useEffect, useState } from "react";
import { wallet, type Session } from "./lib/wallet";
import { config, isConfigured } from "./lib/config";
import { useHashRoute } from "./lib/useHashRoute";
import { Landing } from "./pages/Landing";
import { Home } from "./pages/Home";
import { Create } from "./pages/Create";
import { CircleView } from "./pages/CircleView";
import { SignIn } from "./components/SignIn";
import { AccountChip } from "./components/AccountChip";
import { Logo } from "./components/Logo";

export function App() {
  const route = useHashRoute();
  const [session, setSession] = useState<Session | undefined>(wallet.session());
  const [signInOpen, setSignInOpen] = useState(false);

  useEffect(() => {
    const off = wallet.onChange(setSession);
    wallet.restore();
    return off;
  }, []);

  const address = session?.address;
  const openSignIn = () => setSignInOpen(true);
  const signIn = <SignIn open={signInOpen} onClose={() => setSignInOpen(false)} />;

  if (route.page === "landing") {
    return (
      <>
        <Landing session={session} onSignIn={openSignIn} />
        {signIn}
      </>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="wrap topbar-inner">
          <Logo href="#/" />
          {config.isTestnet && <span className="network-pill">Testnet</span>}
          <nav className="topnav" aria-label="App">
            <a href="#/app" aria-current={route.page === "app" ? "page" : undefined}>
              Circles
            </a>
            <a href="#/new" aria-current={route.page === "create" ? "page" : undefined}>
              Start a circle
            </a>
          </nav>
          <div className="topbar-end">
            {session ? (
              <AccountChip session={session} />
            ) : (
              <button className="btn btn-dark" onClick={openSignIn}>
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="wrap app-main">
        {!isConfigured ? (
          <section className="card notice">
            <h2>Almost there</h2>
            <p>
              The app doesn't know which contract to talk to yet. Deploy the contract, then put its ID in{" "}
              <code>app/.env.local</code> as <code>VITE_CIRCLE_CONTRACT_ID</code>. The README walks through it.
            </p>
          </section>
        ) : route.page === "create" ? (
          <Create session={session} onSignIn={openSignIn} />
        ) : route.page === "circle" ? (
          <CircleView id={route.id} address={address} onSignIn={openSignIn} />
        ) : (
          <Home session={session} onSignIn={openSignIn} />
        )}
      </main>

      <footer className="wrap app-foot">
        <span>Orbit · test network beta</span>
        {isConfigured && (
          <a href={`${config.explorer}/contract/${config.contractId}`} target="_blank" rel="noreferrer">
            View contract ↗
          </a>
        )}
      </footer>

      {signIn}
    </div>
  );
}
