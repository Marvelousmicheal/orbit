import { useEffect, useState } from "react";
import { fetchRecentCircles, fetchUnpaid, type Circle } from "../lib/circle";
import { config, tokens } from "../lib/config";
import type { Session } from "../lib/wallet";
import { wallet } from "../lib/wallet";
import { formatAmount, formatCountdown, tokenSymbol } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useBalances, useNow } from "../lib/hooks";
import { CircleCard } from "../components/CircleCard";
import { Avatar } from "../components/Avatar";

type Props = { session?: Session; onSignIn: () => void };

export function Home({ session, onSignIn }: Props) {
  const address = session?.address;
  const [circles, setCircles] = useState<Circle[] | null>(null);
  const [owing, setOwing] = useState<Record<number, boolean>>({});
  const [error, setError] = useState<string>();

  useEffect(() => {
    fetchRecentCircles()
      .then(setCircles)
      .catch((e) => setError(friendlyError(e)));
  }, []);

  const mine = circles?.filter((c) => address && c.members.includes(address)) ?? [];
  const open = circles?.filter((c) => c.status.tag === "Forming" && !(address && c.members.includes(address))) ?? [];
  const others = circles?.filter((c) => c.status.tag !== "Forming" && !(address && c.members.includes(address))) ?? [];
  const myActive = mine.filter((c) => c.status.tag === "Active");
  const activeKey = myActive.map((c) => c.id).join(",");

  // For each running circle I'm in: do I still owe this round?
  useEffect(() => {
    if (!address || !activeKey) return;
    Promise.all(
      myActive.map(async (c) => [c.id, (await fetchUnpaid(c.id)).includes(address)] as const),
    ).then((pairs) => setOwing(Object.fromEntries(pairs)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, activeKey]);

  return (
    <div className="dash">
      {session ? (
        <section className="dash-top">
          <BalanceCard session={session} />
          <UpNext circles={myActive} owing={owing} address={session.address} />
        </section>
      ) : (
        <section className="dash-guest">
          <div>
            <h1>Savings circles</h1>
            <p>Browse open circles below. Sign in with your fingerprint to start or join one. It's free.</p>
          </div>
          <button className="btn btn-dark btn-lg" onClick={onSignIn}>
            Sign in
          </button>
        </section>
      )}

      {error && <p className="error">{error}</p>}

      {session && (
        <section>
          <div className="section-head">
            <h2>Your circles</h2>
            <a href="#/new" className="btn btn-dark">
              + New circle
            </a>
          </div>
          {circles === null ? (
            <Skeletons />
          ) : mine.length === 0 ? (
            <div className="empty">
              <p>You're not in any circles yet.</p>
              <p className="muted">Start one and share the link, or join an open circle below.</p>
            </div>
          ) : (
            <div className="cgrid">
              {mine.map((c) => (
                <CircleCard key={c.id} circle={c} address={address} />
              ))}
            </div>
          )}
        </section>
      )}

      <section>
        <div className="section-head">
          <h2>Open to join</h2>
          {!session && (
            <a href="#/new" className="btn btn-dark">
              + New circle
            </a>
          )}
        </div>
        {circles === null && !error ? (
          <Skeletons />
        ) : open.length === 0 ? (
          <div className="empty">
            <p>No open circles right now.</p>
            <p className="muted">
              <a href="#/new">Start the first one</a> and invite your people.
            </p>
          </div>
        ) : (
          <div className="cgrid">
            {open.map((c) => (
              <CircleCard key={c.id} circle={c} address={address} />
            ))}
          </div>
        )}
      </section>

      {others.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Recent circles</h2>
          </div>
          <div className="cgrid">
            {others.map((c) => (
              <CircleCard key={c.id} circle={c} address={address} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function BalanceCard({ session }: { session: Session }) {
  const { balances, refresh } = useBalances(session.address);
  const [funding, setFunding] = useState(false);
  const [error, setError] = useState<string>();
  const [main, ...rest] = tokens;

  const addFunds = async () => {
    setFunding(true);
    setError(undefined);
    try {
      await wallet.addTestFunds();
      await refresh();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setFunding(false);
    }
  };

  return (
    <div className="balance">
      <div className="balance-head">
        <span>Your balance</span>
        <span className="balance-kind">
          {session.kind === "passkey" ? "Fingerprint account" : "Stellar wallet"}
        </span>
      </div>
      <p className="balance-amount">
        {formatAmount(balances[main.id] ?? 0n)} <small>{main.symbol}</small>
      </p>
      {rest.map((t) => (
        <p key={t.id} className="balance-sub">
          {formatAmount(balances[t.id] ?? 0n)} {t.symbol}
        </p>
      ))}
      <div className="balance-actions">
        <a href="#/new" className="btn btn-lime">
          Start a circle
        </a>
        {config.isTestnet && session.kind === "passkey" && (
          <button className="btn btn-ghost-light" onClick={addFunds} disabled={funding}>
            {funding ? "Adding…" : "+ 10,000 test XLM"}
          </button>
        )}
        {config.isTestnet && session.kind === "wallet" && (
          <a className="btn btn-ghost-light" href="https://lab.stellar.org/account/fund" target="_blank" rel="noreferrer">
            Get test XLM ↗
          </a>
        )}
      </div>
      {error && <p className="error small">{error}</p>}
      <svg className="balance-art" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="70" />
        <circle cx="100" cy="100" r="96" />
        <circle cx="100" cy="30" r="9" className="balance-art-dot" />
      </svg>
    </div>
  );
}

function UpNext({ circles, owing, address }: { circles: Circle[]; owing: Record<number, boolean>; address: string }) {
  const now = useNow(1000);
  const sorted = [...circles].sort((a, b) => Number(a.deadline) - Number(b.deadline));

  return (
    <div className="upnext">
      <h2>This round</h2>
      {sorted.length === 0 ? (
        <div className="upnext-empty">
          <p>Nothing due.</p>
          <p className="muted">When a circle you're in is running, what you owe and when shows up here.</p>
        </div>
      ) : (
        <ul>
          {sorted.slice(0, 3).map((c) => {
            const symbol = tokenSymbol(c.token);
            const recipient = c.members[c.round];
            const mine = recipient === address;
            const owe = owing[c.id];
            const overdue = now > Number(c.deadline);
            return (
              <li key={c.id}>
                <Avatar id={recipient} size={38} />
                <div className="upnext-text">
                  <strong>{c.name}</strong>
                  <span>
                    {mine
                      ? `You receive ${formatAmount(c.contribution * BigInt(c.members.length))} ${symbol}`
                      : owe
                        ? `You owe ${formatAmount(c.contribution)} ${symbol}`
                        : "You've paid"}
                    {" · "}
                    <span className={overdue ? "warn" : ""}>{formatCountdown(Number(c.deadline), now)}</span>
                  </span>
                </div>
                <a href={`#/c/${c.id}`} className={`btn ${owe ? "btn-dark" : "btn-quiet"} btn-sm`}>
                  {owe ? "Pay" : "View"}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Skeletons() {
  return (
    <div className="cgrid" aria-label="Loading circles">
      {[0, 1, 2].map((i) => (
        <div key={i} className="ccard skeleton" />
      ))}
    </div>
  );
}
