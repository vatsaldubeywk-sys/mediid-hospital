import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Mic, Send, Ambulance, HeartPulse, MapPin } from "lucide-react";
import {
  api,
  Field,
  Submit,
  useData,
  useTask,
  Critical,
  Badge,
  Modal,
  when,
  Call,
} from "./ui";
export function EmergencyButton({ symptoms = "" }) {
  const [open, set] = useState(false);
  return (
    <>
      <button className="btn danger" onClick={() => set(true)}>
        <Ambulance size={19} />
        {symptoms ? "Call ambulance (demo)" : "Emergency"}
      </button>
      {open && (
        <Modal title="Emergency help" close={() => set(false)}>
          <Request symptoms={symptoms} />
        </Modal>
      )}
    </>
  );
}
function Request({ symptoms }) {
  const [loc, set] = useState(null),
    [finding, wait] = useState(true);
  const { busy, run, error } = useTask();
  const navigate = useNavigate();
  useEffect(() => {
    if (!finding) return;
    if (!navigator.geolocation) {
      wait(false);
      return;
    }
    let live = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (live) {
          set({ lat: coords.latitude, lng: coords.longitude });
          wait(false);
        }
      },
      () => {
        if (live) wait(false);
      },
      { timeout: 7000 },
    );
    return () => {
      live = false;
    };
  }, [finding]);
  function send(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      const r = await api("ambulance", "POST", { ...fields, ...loc });
      navigate("/patient/ambulance/" + r.id);
    }, "Demo request created");
  }
  return (
    <form onSubmit={send} className="stack">
      <Call />
      <p className="alert">
        This simulation will not send an ambulance. Call 112 for real
        emergencies in India.
      </p>
      <Field
        label="Symptoms"
        name="symptoms"
        defaultValue={symptoms}
        required
        maxLength={1000}
      />
      {loc ? (
        <div className="row">
          <span>Location received</span>
          <button type="button" onClick={() => set(null)} className="text">
            Use address instead
          </button>
        </div>
      ) : finding ? (
        <button type="button" className="text" onClick={() => wait(false)}>
          Locating… Enter address instead
        </button>
      ) : (
        <Field label="Pickup address" name="address" required maxLength={500} />
      )}
      {error}
      <Submit busy={busy || finding}>Send demo request</Submit>
    </form>
  );
}
function Location({ item }) {
  return item.lat == null ? (
    <span>Pickup · {item.address}</span>
  ) : (
    <a
      className="text"
      rel="noreferrer"
      target="_blank"
      href={
        "https://www.openstreetmap.org/?mlat=" + item.lat + "&mlon=" + item.lng
      }
    >
      <MapPin size={16} />
      View on OpenStreetMap
    </a>
  );
}
const stages = ["REQUESTED", "DISPATCHED", "ARRIVED", "CLOSED"];
export function Tracker() {
  const { id } = useParams();
  const [item, , waiting] = useData("ambulance/" + id, 10000);
  return (
    <>
      <h1>Ambulance tracker</h1>
      <div className="alert section stack">
        Simulation only. No ambulance will be sent.
        <Call />
      </div>
      {item ? (
        <div className="box stack section">
          <h2>Demo request</h2>
          <Badge status={item.status} />
          <span>{when(item.createdAt)} IST</span>
          <b>{item.symptoms}</b>
          <Location item={item} />
          <ol className="timeline">
            {stages.map((s, i) => (
              <li
                className={i <= stages.indexOf(item.status) ? "reached" : ""}
                key={s}
              >
                {s.toLowerCase()}
              </li>
            ))}
          </ol>
          <p>Updates every 10 seconds</p>
        </div>
      ) : (
        waiting
      )}
    </>
  );
}
export function Dispatch() {
  const [items, refresh, waiting] = useData("ambulance", 10000);
  const { busy, error, run } = useTask();
  function change(id, status) {
    run(async () => {
      await api("ambulance/" + id, "PATCH", { status });
      refresh();
    }, "Dispatch updated");
  }
  return (
    <>
      <h1>Ambulance requests</h1>
      <p>Simulated dispatch · Updates every 10 seconds</p>
      <div className="stack section">
        {error}
        {!items ? (
          waiting
        ) : !items.length ? (
          <p className="box empty">No requests yet.</p>
        ) : (
          items.map((r) => (
            <article className="box stack" key={r.id}>
              <div className="row">
                <h2>{r.patient.user.name}</h2>
                <Badge status={r.status} />
              </div>
              <Critical p={r.patient} />
              <span>
                {r.patient.patientCode} ·{" "}
                {r.patient.bloodGroup || "Unknown blood group"} ·{" "}
                {r.patient.user.phone}
              </span>
              <p>{when(r.createdAt)} IST</p>
              <b>{r.symptoms}</b>
              <Location item={r} />
              {r.status !== "CLOSED" && (
                <Field label="Update status">
                  <select
                    disabled={busy}
                    value={r.status}
                    onChange={(e) => change(r.id, e.target.value)}
                  >
                    <option>{r.status}</option>
                    <option>{stages[stages.indexOf(r.status) + 1]}</option>
                  </select>
                </Field>
              )}
            </article>
          ))
        )}
      </div>
    </>
  );
}
export function FirstAid() {
  const [history, set] = useState([]),
    [message, type] = useState(""),
    [requests, , waiting] = useData("ambulance", 10000);
  const { busy, run, error } = useTask();
  const speech =
    window["SpeechRecognition"] || window["webkitSpeechRecognition"];
  const [listening, listen] = useState(false),
    [micError, warn] = useState("");
  const end = useRef(null);
  useEffect(() => {
    if (history.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [history]);
  function voice() {
    const rec = new speech();
    rec.lang = "en-IN";
    rec.onresult = (e) => type(e.results[0][0].transcript);
    rec.onend = () => listen(false);
    rec.onerror = () => warn("Voice unavailable. Type your message instead.");
    listen(true);
    warn("");
    rec.start();
  }
  function send(e) {
    e.preventDefault();
    const text = message.trim();
    if (!text) return;
    run(async () => {
      const reply = await api("first-aid", "POST", {
        message: text,
        history: history.slice(-10).map(({ role, text }) => ({ role, text })),
      });
      set([
        ...history,
        { role: "user", text },
        { role: "assistant", text: reply.reply, ...reply, symptoms: text },
      ]);
      type("");
    });
  }
  return (
    <>
      <div className="row intro">
        <h1>First-aid assistant</h1>
        <EmergencyButton />
      </div>
      <div className="alert row">
        For real emergencies, call directly.
        <Call />
      </div>
      <section className="box section stack">
        <h2>
          <HeartPulse /> Describe your symptoms
        </h2>
        <p>
          Demo guidance only. Use fictional examples. When configured, Gemini
          receives the chat, allergies and conditions. Voice input may use your
          browser’s speech service.
        </p>
        {history.map((m, i) => (
          <div key={i} className={"bubble " + m.role}>
            {m.emergency && (
              <div className="alert stack">
                <strong>Possible emergency · Call 112 now in India</strong>
                <Call />
                <EmergencyButton symptoms={m.symptoms} />
              </div>
            )}
            {m.text}
            {m.steps?.length > 0 && (
              <ol>
                {m.steps.map((s, j) => (
                  <li key={j}>{s}</li>
                ))}
              </ol>
            )}
          </div>
        ))}
        <div ref={end} />
        {error}
        {micError && <p className="error">{micError}</p>}
        <form className="actions chat" onSubmit={send}>
          <input
            placeholder="Type symptoms…"
            aria-label="Symptoms"
            required
            maxLength={1000}
            value={message}
            onChange={(e) => type(e.target.value)}
          />
          {speech && (
            <button
              className="btn secondary"
              type="button"
              disabled={listening}
              aria-label="Voice input"
              onClick={voice}
            >
              <Mic size={18} />
            </button>
          )}
          <Submit busy={busy}>
            <Send size={17} /> Send
          </Submit>
        </form>
      </section>
      <section className="section stack">
        <h2>Demo ambulance requests</h2>
        {!requests ? (
          waiting
        ) : !requests.length ? (
          <p>No requests yet.</p>
        ) : (
          requests.map((r) => (
            <Link
              key={r.id}
              className="box row"
              to={"/patient/ambulance/" + r.id}
            >
              {when(r.createdAt)} IST <Badge status={r.status} />
            </Link>
          ))
        )}
      </section>
    </>
  );
}
