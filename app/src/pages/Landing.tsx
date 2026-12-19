import { useEffect, useState } from "react";
import { fetchRecentCircles, type Circle } from "../lib/circle";
import { config, isConfigured } from "../lib/config";
import type { Session } from "../lib/wallet";
import { Logo } from "../components/Logo";
import { Avatar } from "../components/Avatar";

type Props = { session?: Session; onSignIn: () => void };

const NAMES = [
  "Ajo", "Esusu", "Susu", "Chama", "Tanda", "Tontine", "Stokvel", "Hui",
  "Paluwagan", "Arisan", "Kye", "Pardner", "Committee", "Cundina",
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Who holds the money?",
    a: "Nobody. Payments go into a Stellar smart contract, a small program that follows the circle's rules exactly. Not the organiser, not other members, and not Orbit can take money out of it. It can only pay the person whose turn it is, or refund deposits.",
  },
  {
    q: "What happens if someone doesn't pay on time?",
    a: "When the round's deadline passes, anyone in the circle can press “Cover missed payments”. The missing amount comes out of that person's safety deposit, so the pot still pays out in full. The miss is recorded on their track record.",
  },
  {
    q: "What if someone gets the pot early and then stops paying?",
    a: "This is the classic risk of every savings circle, and Orbit doesn't pretend it's gone. The safety deposit covers missed payments up to its size, so a bigger deposit means less risk. Each member's on-chain track record also helps you decide who to invite.",
  },
  {
    q: "Do I need a crypto wallet?",
    a: "No. You sign in with your fingerprint or face ID, like unlocking your phone. There's no password and no 24-word recovery phrase. If you already use a Stellar wallet such as Varial, LOBSTR or xBull, you can connect it instead.",
  },
  {
    q: "What does it cost?",
    a: "Nothing for members. Orbit pays the small network fee on every payment for people who sign in with a fingerprint or face ID. You only ever pay your share of the pot and the refundable deposit.",
  },
  {
    q: "What currency do circles use?",
    a: "Digital dollars (USDC), which are always worth one US dollar, so the pot doesn't lose value while you wait for your turn. On the test network you can also use free test XLM.",
  },
  {
    q: "Can I leave a circle?",
    a: "Yes, any time before it starts, and you get your full deposit back. Once the circle is full and running, everyone is committed until each person has had a turn. That's what keeps it fair.",
  },
  {
    q: "Is this live with real money?",
    a: "Not yet. Orbit runs on Stellar's test network, where everything works for real but the money is free test money. The contract hasn't been audited, so we won't move to real money until it is.",
  },
];

export function Landing({ session, onSignIn }: Props) {
  const [circles, setCircles] = useState<Circle[]>();

  useEffect(() => {
    if (!isConfigured) return;
    fetchRecentCircles(50).then(setCircles).catch(() => setCircles(undefined));
  }, []);

  // The newest finished circle (fetchRecentCircles returns newest first).
  const finished = circles?.find((c) => c.status.tag === "Completed");
  const stats = circles && {
    circles: circles.length,
    people: new Set(circles.flatMap((c) => c.members)).size,
    completed: circles.filter((c) => c.status.tag === "Completed").length,
    payouts: circles.reduce(
      (n, c) => n + (c.status.tag === "Completed" ? c.members.length : c.status.tag === "Active" ? c.round : 0),
      0,
    ),
  };

  return (
    <div className="landing">
      <header className="lnav">
        <div className="wrap lnav-inner">
          <Logo />
          <nav className="lnav-links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#safety">Safety</a>
            <a href="#faq">Questions</a>
          </nav>
          <div className="lnav-end">
            {session ? (
              <a href="#/app" className="btn btn-lime">
                Open app
              </a>
            ) : (
              <>
                <button className="btn btn-ghost-light" onClick={onSignIn}>
                  Sign in
                </button>
                <a href="#/new" className="btn btn-lime">
                  Start a circle
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ---- Hero ------------------------------------------------------- */}
      <section className="lhero">
        <div className="wrap lhero-grid">
          <div className="lhero-copy">
            <h1>
              Save together.
              <br />
              Get paid in turn.
              <br />
              <span className="hl">Nobody holds the money.</span>
            </h1>
            <p className="lhero-lede">
              Orbit runs the savings circle your family already knows, the ajo, susu, chama or tanda, without a
              collector. Everyone's payments wait in a smart contract, the pot pays out by itself, and a safety deposit
              covers anyone who misses a turn.
            </p>
            <div className="lhero-actions">
              <a href="#/new" className="btn btn-lime btn-xl">
                Start a circle, free
              </a>
              <a href="#/app" className="link-light">
                Browse open circles →
              </a>
            </div>
            <ul className="lhero-points">
              <li>Sign in with your fingerprint</li>
              <li>No fees for members</li>
              <li>Paid in digital dollars</li>
              <li>Running on Stellar's test network</li>
            </ul>
          </div>
          <HeroVisual />
        </div>
      </section>

      {/* ---- Names strip ---------------------------------------------- */}
      <section className="names" aria-label="Savings circles go by many names">
        <p>The same circle, by its many names</p>
        <ul className="names-list">
          {NAMES.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>

      {/* ---- Problem → solution ----------------------------------------- */}
      <section className="lsection" id="safety">
        <div className="wrap">
          <h2 className="lh2">Savings circles work. Until the person holding the money doesn't.</h2>
          <p className="lsub">
            In a normal circle, one person keeps everyone's cash between rounds. If they spend it, get robbed or
            disappear, the whole circle is gone. Orbit takes that job away from people.
          </p>

          <div className="compare">
            <div className="compare-card compare-old">
              <h3>A circle on paper</h3>
              <ul>
                <li>One collector holds everyone's money</li>
                <li>Missed payments mean awkward phone calls</li>
                <li>The order and the records live in someone's notebook</li>
                <li>Only works with people who live nearby</li>
              </ul>
            </div>
            <div className="compare-card compare-new">
              <h3>An Orbit circle</h3>
              <ul>
                <li>Money waits in a contract nobody can touch</li>
                <li>A safety deposit covers missed payments automatically</li>
                <li>Every payment and payout is on a public record</li>
                <li>Invite anyone with a link, in any country</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ---- How it works ----------------------------------------------- */}
      <section className="lsection lsection-tint" id="how">
        <div className="wrap">
          <h2 className="lh2">How a circle works</h2>
          <ol className="steps">
            <li>
              <span className="step-n">1</span>
              <h3>Start a circle</h3>
              <p>Pick how much each person pays, how often, and how many people. You're first in line.</p>
            </li>
            <li>
              <span className="step-n">2</span>
              <h3>Invite your people</h3>
              <p>Share a link. Each person joins with a fingerprint and puts down a refundable safety deposit.</p>
            </li>
            <li>
              <span className="step-n">3</span>
              <h3>Everyone pays in</h3>
              <p>Each round, everyone pays their share. Orbit shows who has paid and how long is left.</p>
            </li>
            <li>
              <span className="step-n">4</span>
              <h3>The pot pays out</h3>
              <p>The moment the last person pays, the whole pot goes to whoever's turn it is. Next round starts.</p>
            </li>
          </ol>
        </div>
      </section>

      {/* ---- Benefits (bento) ------------------------------------------- */}
      <section className="lsection">
        <div className="wrap">
          <h2 className="lh2">Made for people who've never used crypto</h2>
          <div className="bento">
            <article className="tile tile-dark tile-wide">
              <FingerprintIcon />
              <h3>Your fingerprint is your account</h3>
              <p>
                Sign in with fingerprint or face ID. Your phone keeps the key, so there's no password to forget and no
                recovery phrase to lose.
              </p>
            </article>
            <article className="tile tile-lime">
              <p className="tile-big">0</p>
              <h3>fees for members</h3>
              <p>Orbit pays the network fee on every payment. You pay your share and nothing else.</p>
            </article>
            <article className="tile">
              <p className="tile-big">$1</p>
              <h3>always worth a dollar</h3>
              <p>Circles use USDC digital dollars, so the pot holds its value while you wait for your turn.</p>
            </article>
            <article className="tile tile-wide">
              <TrackRecord />
              <h3>A track record you take with you</h3>
              <p>
                Every on-time payment builds a public history: circles completed, payments made, payments missed. It's
                the start of a credit history for people banks don't see.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* ---- Proof ---------------------------------------------------- */}
      <section className="lsection lsection-dark">
        <div className="wrap proof">
          <div>
            <h2 className="lh2">Already running on Stellar's test network</h2>
            <p className="lsub lsub-light">
              Every number here is read live from the Orbit contract on the Stellar test network. A full circle has run
              from start to finish, including a missed payment covered by a safety deposit.
            </p>
            <div className="proof-links">
              {isConfigured && (
                <a
                  href={`${config.explorer}/contract/${config.contractId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-ghost-light"
                >
                  See the contract ↗
                </a>
              )}
              {finished && (
                <a href={`#/c/${finished.id}`} className="link-light">
                  Open the finished circle →
                </a>
              )}
            </div>
          </div>
          <dl className="proof-stats">
            <div>
              <dt>Circles created</dt>
              <dd>{stats ? stats.circles : "–"}</dd>
            </div>
            <div>
              <dt>People in circles</dt>
              <dd>{stats ? stats.people : "–"}</dd>
            </div>
            <div>
              <dt>Circles completed</dt>
              <dd>{stats ? stats.completed : "–"}</dd>
            </div>
            <div>
              <dt>Pots paid out</dt>
              <dd>{stats ? stats.payouts : "–"}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* ---- FAQ ---------------------------------------------------- */}
      <section className="lsection" id="faq">
        <div className="wrap faq-grid">
          <div>
            <h2 className="lh2">Questions people ask before joining</h2>
            <p className="lsub">
              Savings circles run on trust. Here's exactly what Orbit does, and what it doesn't.
            </p>
          </div>
          <div className="faq">
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---- Final CTA ------------------------------------------------ */}
      <section className="wrap">
        <div className="final-cta">
          <div>
            <h2>Start your circle in two minutes.</h2>
            <p>Free, no wallet needed. Leave any time before it starts and your deposit comes straight back.</p>
          </div>
          <a href="#/new" className="btn btn-lime btn-xl">
            Start a circle, free
          </a>
        </div>
      </section>

      <footer className="lfoot wrap">
        <Logo />
        <p>
          Built on Stellar for Stellar Hacks: Full Orbit. Test network beta; the contract has not been audited.
        </p>
        {isConfigured && (
          <a href={`${config.explorer}/contract/${config.contractId}`} target="_blank" rel="noreferrer">
            Contract ↗
          </a>
        )}
      </footer>
    </div>
  );
}

/** Hero illustration: an 8-person circle mid-round, drawn live in SVG. */
function HeroVisual() {
  const people = ["Ada", "Kofi", "Wanjiru", "Lupe", "Bayo", "Mei", "Tomás", "Zara"];
  const size = 420;
  const c = size / 2;
  const r = 160;
  const turn = 2;
  const paid = new Set([0, 1, 3, 4, 6]);

  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="hv-stage">
        <svg viewBox={`0 0 ${size} ${size}`} className="hv-ring">
          <circle cx={c} cy={c} r={r} className="hv-track" />
          <circle
            cx={c}
            cy={c}
            r={r}
            className="hv-progress"
            strokeDasharray={`${(turn / people.length) * 2 * Math.PI * r} ${2 * Math.PI * r}`}
            transform={`rotate(-90 ${c} ${c})`}
          />
          <g className="hv-comet" style={{ transformOrigin: `${c}px ${c}px` }}>
            <circle cx={c} cy={c - r} r={5} />
          </g>
        </svg>
        {people.map((name, i) => {
          const a = (i / people.length) * Math.PI * 2 - Math.PI / 2;
          const x = 50 + ((r * Math.cos(a)) / size) * 100;
          const y = 50 + ((r * Math.sin(a)) / size) * 100;
          const state = i < turn ? "got" : i === turn ? "turn" : paid.has(i) ? "paid" : "owes";
          return (
            <div key={name} className={`hv-seat hv-${state}`} style={{ left: `${x}%`, top: `${y}%` }}>
              <Avatar id={name} name={name} size={46} />
              {state === "paid" && <i className="hv-check">✓</i>}
            </div>
          );
        })}
        <div className="hv-center">
          <span>This round's pot</span>
          <strong>400</strong>
          <em>USDC → Wanjiru</em>
        </div>
      </div>

      <div className="hv-chip hv-chip-a">
        <Avatar id="Kofi" name="Kofi" size={30} />
        <div>
          <strong>Kofi paid 50 USDC</strong>
          <span>Approved with fingerprint · no fee</span>
        </div>
      </div>
    </div>
  );
}

function FingerprintIcon() {
  return (
    <svg className="tile-icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M14 10.5A17 17 0 0 1 41 24" />
      <path d="M8 19a17 17 0 0 1 3-5.5" />
      <path d="M7 28a17 17 0 0 0 1.5 5" />
      <path d="M16 39c-2-3-3.5-7-3.5-12a11.5 11.5 0 0 1 23 0v1" />
      <path d="M24 27v3c0 5 1.5 9 4 12" />
      <path d="M18 27a6 6 0 0 1 12 0c0 6 1 10 3.5 13" />
      <path d="M35 33c0 3 .5 5.5 1.5 7.5" />
    </svg>
  );
}

function TrackRecord() {
  const marks = ["ok", "ok", "ok", "ok", "miss", "ok", "ok", "ok", "ok", "ok", "ok", "ok"];
  return (
    <div className="track" aria-hidden="true">
      {marks.map((m, i) => (
        <span key={i} className={`track-${m}`} />
      ))}
      <em>11 on time · 1 covered</em>
    </div>
  );
}
