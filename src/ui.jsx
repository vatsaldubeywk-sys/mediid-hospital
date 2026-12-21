import React, {
  useState,
  useEffect,
  createContext,
  useContext,
  useRef,
} from "react";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import { Droplet, ArrowRight, PhoneCall, ShieldCheck } from "lucide-react";
export const Session = createContext(null);
export const homes = {
  PATIENT: "/patient/dashboard",
  DOCTOR: "/doctor/dashboard",
  RECEPTION: "/reception/lookup",
};
export const pretty = (s) => s.charAt(0) + s.slice(1).toLowerCase();
export const day = (s) =>
  new Date(s).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
export const time = (s) =>
  new Date(s).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
export const when = (s) => day(s) + " · " + time(s);
export const ageOf = (dob) => {
  const today = new Date(Date.now() + 19800000).toISOString();
  return (
    +today.slice(0, 4) -
    Number(dob.slice(0, 4)) -
    (today.slice(5, 10) < dob.slice(5, 10) ? 1 : 0)
  );
};
export async function api(path, method = "GET", body = undefined) {
  const file = body instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: file ? {} : { "Content-Type": "application/json" },
    body: file ? body : JSON.stringify(body),
  });
  const json = await r.json();
  if (r.status === 401 && !path.startsWith("auth/")) location.assign("/login");
  if (!r.ok) throw Error(json.error || "Please try again.");
  return json.data;
}
export function useData(path, interval = 0) {
  const [result, set] = useState({ path: "", value: null, error: "" });
  const [version, bump] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    const read = () =>
      api(path)
        .then((value) => {
          if (live) set({ path, value, error: "" });
        })
        .catch((e) => {
          if (live) set({ path, value: null, error: e.message });
        });
    read();
    const timer = interval ? window.setInterval(read, interval) : undefined;
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [path, version, interval]);
  const refresh = () => bump((v) => v + 1);
  const current = result.path === path;
  const error = current && result.error;
  const waiting = error ? (
    <p className="error" role="alert">
      {error}{" "}
      <button className="text" onClick={refresh}>
        Retry
      </button>
    </p>
  ) : (
    <p className="muted">Loading…</p>
  );
  return [
    current ? result.value : null,
    refresh,
    waiting,
    !current || (!result.value && !error),
  ];
}
export function useTask() {
  const { notify } = useContext(Session);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(fn, message = "") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      if (message) notify(message);
    } catch (e) {
      setError(e.message);
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    error: error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : null,
  };
}
export function Brand() {
  return (
    <Link to="/" className="brand">
      <img src="/mark.svg" alt="" />
      Medi<span>ID</span>
    </Link>
  );
}
export function Footer() {
  return (
    <footer>
      Demo only, not for real medical use · Use fictional information only
    </footer>
  );
}
export function Field({ label, children = null, ...props }) {
  return (
    <label className="field">
      {label}
      {children || <input {...props} />}
    </label>
  );
}
export function Submit({ busy, children }) {
  return (
    <button disabled={busy} className="btn">
      {busy ? "Please wait…" : children}
    </button>
  );
}
export function Badge({ status }) {
  return <span className={"badge " + status}>{pretty(status)}</span>;
}
export function Critical({ p }) {
  return (
    <div className="chips">
      {p.allergies.map((a) => (
        <span key={a}>Allergy · {a}</span>
      ))}
      {p.conditions.map((a) => (
        <span key={a}>{a}</span>
      ))}
    </div>
  );
}
export function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="row">
        <h2>{title}</h2>
        <button className="close" onClick={close} aria-label="Close">
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Call() {
  return (
    <a className="call" href="tel:112">
      <PhoneCall size={17} />
      Call 112 in India
    </a>
  );
}
export function Card({ name, patientCode, bloodGroup }) {
  const [qr, set] = useState("");
  useEffect(() => {
    QRCode.toDataURL(patientCode, {
      margin: 1,
      width: 220,
      color: { dark: "#092e3e" },
    }).then(set);
  }, [patientCode]);
  return (
    <div className="healthCard">
      <svg
        className="waves"
        viewBox="0 0 460 280"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {Array.from({ length: 44 }, (_, i) => (
          <path
            key={i}
            d={`M -5 ${204 + i * 4} Q 100 ${286 + i * 3} 234 ${155 + i * 3} T 480 ${12 + i * 5}`}
            fill="none"
            stroke="white"
            strokeWidth=".75"
            opacity=".15"
          />
        ))}
      </svg>
      <div className="row">
        <div className="brand">
          <img src="/mark.svg" alt="" />
          MediID
        </div>
        <span className="cardLabel">HEALTH ID</span>
      </div>
      <div className="row cardInfo">
        <div>
          <strong>{name}</strong>
          <div className="code">{patientCode}</div>
        </div>
        {qr && (
          <img className="qr" alt={"QR code for " + patientCode} src={qr} />
        )}
      </div>
      <div className="row cardBottom">
        <span>
          <Droplet size={15} fill="currentColor" /> {bloodGroup || "—"}
        </span>
        <span>
          <ShieldCheck size={16} /> Digital patient card
        </span>
      </div>
    </div>
  );
}
export function Next() {
  return <ArrowRight size={18} />;
}
