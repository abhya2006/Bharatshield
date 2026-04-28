import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Bot,
  CheckCircle2,
  Gauge,
  KeyRound,
  Network,
  OctagonAlert,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  TimerReset,
} from "lucide-react";
import { checkScam, federatedUpdate, fetchSummary, scoreTransaction } from "./services/api";
import "./styles.css";

const samples = [
  {
    name: "Normal UPI",
    userId: "U001",
    amount: 500,
    beneficiaryId: "B100",
    deviceId: "D101",
    ipAddress: "49.36.1.10",
    location: "Delhi",
    paymentMode: "UPI",
  },
  {
    name: "Genuine High Value",
    userId: "U001",
    amount: 100000,
    beneficiaryId: "B100",
    deviceId: "D101",
    ipAddress: "49.36.1.10",
    location: "Delhi",
    paymentMode: "UPI",
    transactionCountLast10Min: 1,
    userDailyTotal: 100000,
    deviceAgeDays: 180,
    beneficiaryAgeDays: 365,
    simSwapRecent: false,
    payeeRiskTier: "STANDARD",
  },
  {
    name: "Fraud Ring",
    userId: "U003",
    amount: 95000,
    beneficiaryId: "MULE900",
    deviceId: "root-emu-01",
    ipAddress: "185.10.1.4",
    location: "Unknown",
    paymentMode: "UPI",
    transactionCountLast10Min: 6,
    userDailyTotal: 240000,
    deviceAgeDays: 0,
    beneficiaryAgeDays: 0,
    simSwapRecent: true,
    payeeRiskTier: "MULE",
  },
];

const fields = [
  ["userId", "User ID", "text"],
  ["beneficiaryId", "Beneficiary", "text"],
  ["deviceId", "Device", "text"],
  ["ipAddress", "IP address", "text"],
  ["location", "Location", "text"],
  ["paymentMode", "Mode", "text"],
  ["amount", "Amount", "number"],
  ["transactionCountLast10Min", "Velocity 10 min", "number"],
  ["userDailyTotal", "Daily total", "number"],
  ["deviceAgeDays", "Device age days", "number"],
  ["beneficiaryAgeDays", "Beneficiary age days", "number"],
  ["simSwapRecent", "SIM swap recent", "checkbox"],
  ["payeeRiskTier", "Payee risk tier", "text"],
];

const featureChips = [
  "Amount", "Velocity", "Daily exposure", "Device fingerprint", "Device age", "Beneficiary history",
  "Beneficiary age", "Geo", "IP reputation", "Graph risk", "Identity", "HumoBot",
];

const signalCatalog = [
  ["amount", "High value", (tx) => Number(tx.amount) >= 90000],
  ["velocity", "Velocity spike", (tx) => Number(tx.transactionCountLast10Min || 0) >= 5],
  ["daily", "Daily exposure", (tx) => Number(tx.userDailyTotal || 0) >= 150000],
  ["device", "New device", (tx) => !["D101", "D102", "D201", "D301", "D401"].includes(tx.deviceId)],
  ["deviceAge", "Fresh device", (tx) => Number(tx.deviceAgeDays || 999) <= 1],
  ["beneficiary", "New beneficiary", (tx) => !["B100", "B101", "B200", "B300", "B400"].includes(tx.beneficiaryId)],
  ["beneficiaryAge", "Fresh payee", (tx) => Number(tx.beneficiaryAgeDays || 999) <= 1],
  ["geo", "Geo mismatch", (tx) => tx.userId === "U003" && tx.location !== "Bengaluru"],
  ["ip", "IP reputation", (tx) => String(tx.ipAddress || "").startsWith("185.")],
  ["graph", "Graph risk", (tx) => ["MULE900", "B999", "SCAM777"].includes(tx.beneficiaryId)],
  ["identity", "SIM swap", (tx) => Boolean(tx.simSwapRecent)],
  ["payee", "Payee tier", (tx) => ["HIGH", "MULE", "SANCTIONED"].includes(String(tx.payeeRiskTier || "").toUpperCase())],
  ["central", "Central blocklist", (tx) => ["MULE777", "MULE900", "SCAM777"].includes(tx.beneficiaryId)],
];

const pipelineStages = ["Ingest", "Bank Model", "Graph AI", "Decision"];

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function App() {
  const [form, setForm] = useState(samples[0]);
  const [selectedSample, setSelectedSample] = useState(samples[0].name);
  const [summary, setSummary] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [botText, setBotText] = useState("Guaranteed profit investment scheme. Send OTP urgently to double your money.");
  const [botResult, setBotResult] = useState(null);
  const [error, setError] = useState("");
  const [liveFeed, setLiveFeed] = useState([]);
  const [autoRunning, setAutoRunning] = useState(false);
  const [selectedReason, setSelectedReason] = useState("");
  const [latency, setLatency] = useState(null);
  const [federatedResult, setFederatedResult] = useState(null);

  const cards = useMemo(() => [
    ["Total", summary?.totalTransactions ?? 0, Activity],
    ["Allowed", summary?.allowed ?? 0, CheckCircle2],
    ["Challenged", summary?.challenged ?? 0, TimerReset],
    ["Blocked", summary?.blocked ?? 0, OctagonAlert],
  ], [summary]);

  const activeSignals = useMemo(
    () => signalCatalog.map(([id, label, isActive]) => ({ id, label, active: isActive(form) })),
    [form],
  );

  const activeCount = activeSignals.filter((signal) => signal.active).length;
  const displayedRisk = result ? Math.round(result.riskScore * 100) : Math.min(activeCount * 9, 99);
  const decisionClass = result?.decision?.toLowerCase() || "pending";

  async function refresh() {
    try {
      setSummary(await fetchSummary());
    } catch {
      setSummary({ totalTransactions: 0, allowed: 0, challenged: 0, blocked: 0, delayed: 0, recentTransactions: [] });
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  function buildPayload(source) {
    return {
      ...source,
      amount: Number(source.amount),
      transactionCountLast10Min: Number(source.transactionCountLast10Min || 0),
      userDailyTotal: Number(source.userDailyTotal || 0),
      deviceAgeDays: Number(source.deviceAgeDays || 0),
      beneficiaryAgeDays: Number(source.beneficiaryAgeDays || 0),
      simSwapRecent: Boolean(source.simSwapRecent),
    };
  }

  async function scorePayload(source) {
    setLoading(true);
    setError("");
    const startedAt = performance.now();
    try {
      const response = await scoreTransaction(buildPayload(source));
      const elapsed = Math.round(performance.now() - startedAt);
      setLatency(elapsed);
      setResult(response);
      setSelectedReason(response.reasons?.[0] || "");
      setLiveFeed((items) => [
        {
          id: `${Date.now()}-${response.transactionId}`,
          decision: response.decision,
          risk: Math.round(response.riskScore * 100),
          userId: response.userId,
          amount: response.amount,
          latency: elapsed,
        },
        ...items,
      ].slice(0, 5));
      await refresh();
      return response;
    } catch (err) {
      setError("Backend is not reachable. Start Docker Compose or run Spring Boot and Python services.");
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function submitTransaction(event) {
    event.preventDefault();
    await scorePayload(form);
  }

  async function runLiveDemo() {
    setAutoRunning(true);
    setResult(null);
    setLiveFeed([]);
    for (const sample of samples) {
      setSelectedSample(sample.name);
      setForm(sample);
      await scorePayload(sample);
      await delay(650);
    }
    setAutoRunning(false);
  }

  async function runBot() {
    setError("");
    try {
      setBotResult(await checkScam({ userId: form.userId, message: botText, beneficiaryId: form.beneficiaryId, url: "https://bonus-offer.xyz/pay" }));
    } catch {
      setError("Humo Bot service is not reachable yet.");
    }
  }

  async function publishFederatedAlert() {
    setError("");
    const crossBankTransaction = {
      name: "Cross-Bank Propagation",
      userId: "U002",
      amount: 2500,
      beneficiaryId: "MULE777",
      deviceId: "D201",
      ipAddress: "49.36.2.15",
      location: "Mumbai",
      paymentMode: "UPI",
      transactionCountLast10Min: 1,
      userDailyTotal: 2500,
      deviceAgeDays: 90,
      beneficiaryAgeDays: 30,
      simSwapRecent: false,
      payeeRiskTier: "STANDARD",
    };

    try {
      const response = await federatedUpdate({
        bankId: "BANK-A-UPI",
        modelVersion: "bank-local-xgb-v3",
        encryptedGradientSummary: { riskDelta: 0.018, muleClusterWeight: 0.041 },
        sampleCount: 1240,
        suspiciousBeneficiaries: ["MULE777"],
        suspiciousDevices: ["emu-bank-a-01"],
        suspiciousIpPrefixes: ["203.0.113."],
      });
      setFederatedResult(response);
      setSelectedSample("Cross-Bank Propagation");
      setForm(crossBankTransaction);
      await scorePayload(crossBankTransaction);
    } catch {
      setError("Federated update failed. Check backend and fraud-engine containers.");
    }
  }

  return (
    <main>
      <header className="topbar">
        <div>
          <h1>BharatShield</h1>
          <p>Real-time fraud prevention console</p>
        </div>
        <div className="security-badge"><KeyRound size={16} /> API key secured demo</div>
      </header>

      <section className="metrics">
        {cards.map(([label, value, Icon]) => (
          <div className="metric" key={label}>
            <Icon size={22} />
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </section>

      {error && <div className="error">{error}</div>}

      <section className="control-strip panel">
        <div>
          <strong>{selectedSample}</strong>
          <span>{activeCount} active signals</span>
        </div>
        <div className="control-actions">
          <button type="button" className="ghost" onClick={() => { setResult(null); setLatency(null); setLiveFeed([]); }}>
            <RotateCcw size={16} /> Reset
          </button>
          <button type="button" className="primary compact" onClick={runLiveDemo} disabled={autoRunning || loading}>
            <Play size={16} /> {autoRunning ? "Running" : "Run Live Demo"}
          </button>
        </div>
      </section>

      <section className="workspace">
        <form className="panel" onSubmit={submitTransaction}>
          <div className="panel-title">
            <ShieldCheck />
            <h2>Pre-Transaction Risk Check</h2>
          </div>
          <div className="samples">
            {samples.map((sample) => (
              <button
                type="button"
                key={sample.name}
                className={selectedSample === sample.name ? "sample-active" : ""}
                onClick={() => {
                  setForm(sample);
                  setSelectedSample(sample.name);
                }}
              >
                {sample.name}
              </button>
            ))}
          </div>
          <div className="feature-strip">
            {featureChips.map((feature) => <span key={feature}>{feature}</span>)}
          </div>
          <div className="grid">
            {fields.map(([field, label, type]) => (
              <label key={field} className={type === "checkbox" ? "check-field" : ""}>
                <span>{label}</span>
                {type === "checkbox" ? (
                  <input
                    type="checkbox"
                    checked={Boolean(form[field])}
                    onChange={(event) => setForm({ ...form, [field]: event.target.checked })}
                  />
                ) : (
                  <input
                    type={type}
                    value={form[field] ?? ""}
                    onChange={(event) => setForm({ ...form, [field]: event.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
          <button className="primary" disabled={loading}>
            <Send size={18} />
            {loading ? "Scoring" : "Score Transaction"}
          </button>
        </form>

        <aside className="panel result">
          <div className="panel-title">
            <Gauge />
            <h2>Detection Result</h2>
          </div>
          <div className="risk-meter">
            <div className={`risk-meter-fill ${decisionClass}`} style={{ width: `${displayedRisk}%` }} />
          </div>
          <div className="pipeline">
            {pipelineStages.map((stage, index) => (
              <div className={`pipe-step ${loading || result ? "active" : ""}`} key={stage}>
                <span>{index + 1}</span>
                <small>{stage}</small>
              </div>
            ))}
          </div>
          {result ? (
            <>
              <div className={`score ${result.decision.toLowerCase()}`}>
                <span>{result.decision}</span>
                <strong>{Math.round(result.riskScore * 100)}%</strong>
              </div>
              <p className="risk">{result.riskLevel} risk{latency ? ` in ${latency} ms` : ""}</p>
              <ul>
                {result.reasons.map((reason) => (
                  <li key={reason}>
                    <button type="button" className={selectedReason === reason ? "reason active" : "reason"} onClick={() => setSelectedReason(reason)}>
                      {reason}
                    </button>
                  </li>
                ))}
              </ul>
              {selectedReason && <div className="reason-detail">{selectedReason}</div>}
            </>
          ) : (
            <p className="muted">Run Normal UPI, Genuine High Value, and Fraud Ring to show ALLOW, CHALLENGE, and BLOCK before execution.</p>
          )}
        </aside>
      </section>

      <section className="workspace signal-row">
        <div className="panel">
          <div className="panel-title">
            <Network />
            <h2>Signal Intelligence</h2>
          </div>
          <div className="signal-grid">
            {activeSignals.map((signal) => (
              <button type="button" className={signal.active ? "signal active" : "signal"} key={signal.id}>
                <span>{signal.label}</span>
                <strong>{signal.active ? "ON" : "OK"}</strong>
              </button>
            ))}
          </div>
        </div>
        <div className="panel">
          <h2>Live Decision Feed</h2>
          <div className="feed">
            {liveFeed.length ? liveFeed.map((item) => (
              <div className="feed-item" key={item.id}>
                <span className={`dot ${item.decision.toLowerCase()}`} />
                <strong>{item.decision}</strong>
                <span>{item.userId}</span>
                <span>Rs {item.amount}</span>
                <small>{item.latency} ms</small>
              </div>
            )) : <p className="muted">No live decisions yet.</p>}
          </div>
        </div>
      </section>

      <section className="workspace federation-row">
        <div className="panel">
          <div className="panel-title">
            <Network />
            <h2>Federated Fraud Network</h2>
          </div>
          <div className="bank-grid">
            <div><strong>Bank A</strong><span>Local model detects mule</span></div>
            <div><strong>Central AI</strong><span>Updates global block registry</span></div>
            <div><strong>Bank B / UPI</strong><span>Blocks same mule before execution</span></div>
          </div>
          <button type="button" className="primary" onClick={publishFederatedAlert} disabled={loading}>
            <Send size={18} /> Report From Bank A
          </button>
        </div>
        <div className="panel">
          <h2>Central Propagation</h2>
          {federatedResult ? (
            <div className="federated-result">
              <strong>{federatedResult.status}</strong>
              <p>{federatedResult.message}</p>
              <div className="feature-strip">
                {(federatedResult.propagatedEntities || []).map((entity) => <span key={entity}>{entity}</span>)}
              </div>
            </div>
          ) : (
            <p className="muted">Click Bank A report to simulate distributed model update and central cross-bank blocking.</p>
          )}
        </div>
      </section>

      <section className="workspace lower">
        <div className="panel">
          <div className="panel-title">
            <Bot />
            <h2>Humo Bot Scam Check</h2>
          </div>
          <textarea value={botText} onChange={(event) => setBotText(event.target.value)} />
          <button className="primary" onClick={runBot} type="button">Check Message</button>
          {botResult && (
            <div className="bot-result">
              <strong>{botResult.decision} - {Math.round(botResult.scamScore * 100)}%</strong>
              {botResult.recommendedAction && <p className="risk">{botResult.recommendedAction}</p>}
              <ul>{botResult.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
            </div>
          )}
        </div>

        <div className="panel table-panel">
          <h2>Recent Decisions</h2>
          <table>
            <thead>
              <tr><th>ID</th><th>User</th><th>Amount</th><th>Decision</th><th>Risk</th></tr>
            </thead>
            <tbody>
              {(summary?.recentTransactions ?? []).map((tx) => (
                <tr key={tx.transactionId} onClick={() => setResult(tx)}>
                  <td>{tx.transactionId}</td>
                  <td>{tx.userId}</td>
                  <td>Rs {tx.amount}</td>
                  <td><span className={`pill ${tx.decision.toLowerCase()}`}>{tx.decision}</span></td>
                  <td>{Math.round(tx.riskScore * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
