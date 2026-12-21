import React, { useContext, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  Copy,
  HeartPulse,
  Ambulance,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import {
  api,
  Field,
  Submit,
  Session,
  useData,
  useTask,
  Card,
  Critical,
  Badge,
  Next,
  ageOf,
  when,
  Call,
} from "./ui";
import { EmergencyButton } from "./Urgent";

const sections = ["Basics", "Medical", "ID proof", "Insurance", "Emergency"];
const details = [
  "phone",
  "gender",
  "bloodGroup",
  "bpSystolic",
  "bpDiastolic",
  "sugarLevel",
  "govIdUrl",
  "insuranceProvider",
  "insurancePolicyNo",
  "emergencyName",
  "emergencyPhone",
];
export function Dashboard() {
  const [p, , waiting] = useData("patients/me");
  const [visits, , visitState] = useData("appointments", 10000);
  const [requests, , requestState] = useData("ambulance", 10000);
  const { notify } = useContext(Session);
  if (!p) return waiting;
  const score = Math.round(
    (100 * (2 + details.filter((key) => p[key]).length)) / (details.length + 2),
  );
  const next = visits?.find(
    (v) =>
      ["ACCEPTED", "PENDING", "RESCHEDULED"].includes(v.status) &&
      Date.parse(v.startsAt) > Date.now(),
  );
  const active = requests?.find((r) => r.status !== "CLOSED");
  return (
    <>
      <div className="row intro">
        <div>
          <h1>Hello, {p.user.name.split(" ")[0]}</h1>
          <p>Here’s your health overview.</p>
        </div>
        <EmergencyButton />
      </div>
      <Critical p={p} />
      {!requests && requestState}
      {active && (
        <Link className="alert row" to={"/patient/ambulance/" + active.id}>
          Demo ambulance · {active.status} <Next />
        </Link>
      )}
      <div className="dash">
        <div className="box stack">
          <Card {...p} name={p.user.name} />
          <div className="row">
            <span>Show at reception</span>
            <button
              className="text"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(p.patientCode);
                  notify("Patient ID copied");
                } catch {
                  notify("Copy the code from your card.", true);
                }
              }}
            >
              <Copy size={16} /> Copy ID
            </button>
          </div>
          <hr />
          <div className="row">
            <b>Profile completeness</b>
            <b>{score}%</b>
          </div>
          <progress value={score} max="100" />
          <Link className="text" to="/patient/profile">
            Edit my profile <Next />
          </Link>
        </div>
        <div className="stack">
          <div className="box stack">
            <h2>
              <CalendarDays /> Next appointment
            </h2>
            {!visits ? (
              visitState
            ) : next ? (
              <>
                <Badge status={next.status} />
                <strong>{next.doctor.user.name}</strong>
                <div>{when(next.startsAt)} IST</div>
                <span>{next.doctor.hospital.name}</span>
              </>
            ) : (
              <p>You have no upcoming appointments.</p>
            )}
            <Link className="btn" to="/patient/appointments">
              {next ? "Manage appointments" : "Book appointment"} <Next />
            </Link>
          </div>
          <div className="box stack">
            <h2>
              <HeartPulse />
              First aid
            </h2>
            <p>Ask about symptoms or view your simulated ambulance requests.</p>
            <Link to="/patient/first-aid" className="text">
              Open first aid <Next />
            </Link>
            <Call />
          </div>
        </div>
      </div>
    </>
  );
}
export function Profile() {
  const [p, refresh, waiting] = useData("patients/me");
  return p ? <Editor initial={p} refresh={refresh} /> : waiting;
}
function Editor({ initial, refresh }) {
  const { setUser } = useContext(Session);
  const [index, step] = useState(0),
    [file, choose] = useState(null);
  const [v, set] = useState({
    ...initial,
    ...initial.user,
    dob: initial.dob.slice(0, 10),
    allergies: initial.allergies.join(", "),
    conditions: initial.conditions.join(", "),
  });
  const { busy, error, run } = useTask();
  function props(key) {
    return {
      value: v[key] ?? "",
      onChange: (e) => set({ ...v, [key]: e.target.value }),
    };
  }
  const field = (key, label, type = "text", extra = {}) => (
    <Field label={label} type={type} {...props(key)} {...extra} />
  );
  const select = (key, label, options) => (
    <Field label={label}>
      <select {...props(key)}>
        <option value="">Select</option>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </Field>
  );
  function save(e) {
    e.preventDefault();
    run(async () => {
      const keys = [
        ["name", "dob", "phone", "gender"],
        [
          "bloodGroup",
          "bpSystolic",
          "bpDiastolic",
          "sugarLevel",
          "history",
          "allergies",
          "conditions",
        ],
        ["govIdType"],
        ["insuranceProvider", "insurancePolicyNo"],
        ["emergencyName", "emergencyPhone"],
      ][index];
      const body = {};
      for (const key of keys) {
        let val = v[key] ?? "";
        if (["allergies", "conditions"].includes(key))
          val = [
            ...new Set(
              val
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          ];
        if (["bpDiastolic", "bpSystolic", "sugarLevel"].includes(key))
          val = val === "" ? null : Number(val);
        body[key] = val;
      }
      if (index === 2 && file) {
        const data = new FormData();
        data.append("file", file);
        const saved = await api("patients/me/id-proof", "POST", data);
        set({ ...v, govIdUrl: saved.govIdUrl });
        choose(null);
      }
      await api("patients/me", "PUT", body);
      if (index === 0) setUser((u) => ({ ...u, name: body.name }));
      refresh();
      if (index < 4) step(index + 1);
    }, "Profile saved");
  }
  return (
    <>
      <h1>My profile</h1>
      <p>
        {initial.patientCode} · {ageOf(initial.dob)} years old
      </p>
      <Critical p={initial} />
      <div className="box section">
        <div className="tabs">
          {sections.map((s, i) => (
            <button
              key={s}
              disabled={busy}
              className={index === i ? "selected" : ""}
              onClick={() => step(i)}
            >
              {i + 1}. {s}
            </button>
          ))}
        </div>
        <form key={index} className="stack" onSubmit={save}>
          {index === 0 && (
            <>
              <h2>
                <UserRound />
                Basic details
              </h2>
              {field("name", "Full name", "text", {
                required: true,
                minLength: 2,
              })}
              <div className="two">
                {field("dob", "Date of birth", "date", { required: true })}
                {select("gender", "Gender", [
                  "Male",
                  "Female",
                  "Non-binary",
                  "Prefer not to say",
                ])}
              </div>
              {field("phone", "Phone", "tel")}
            </>
          )}
          {index === 1 && (
            <>
              <h2>
                <HeartPulse />
                Medical details
              </h2>
              <div className="two">
                {select("bloodGroup", "Blood group", [
                  "A+",
                  "A-",
                  "B+",
                  "B-",
                  "AB+",
                  "AB-",
                  "O+",
                  "O-",
                ])}
                {field("sugarLevel", "Blood sugar (mg/dL)", "number", {
                  step: "any",
                  min: 1,
                })}
                {field("bpSystolic", "Systolic BP (mmHg)", "number")}
                {field("bpDiastolic", "Diastolic BP (mmHg)", "number")}
              </div>
              {field("allergies", "Allergies (comma-separated)")}
              {field("conditions", "Conditions (comma-separated)", "text", {
                placeholder: "e.g. Diabetes, thyroid disorder",
              })}
              <Field label="Medical history">
                <textarea {...props("history")} maxLength={3000} />
              </Field>
            </>
          )}
          {index === 2 && (
            <>
              <h2>
                <ShieldCheck />
                ID proof
              </h2>
              <p>
                Use a fictional sample only. Never enter a government ID number.
              </p>
              {select("govIdType", "Document type", [
                "Aadhaar",
                "Passport",
                "Driving licence",
                "Other",
              ])}
              <Field
                label="Sample file (PNG, JPG or PDF, up to 2 MB)"
                type="file"
                accept=".jpg,.jpeg,.png,.pdf"
                onChange={(e) => choose(e.target.files[0])}
              />
              {file && <span>{file.name}</span>}
              {v.govIdUrl && (
                <a className="text" href={v.govIdUrl}>
                  Download current proof
                </a>
              )}
            </>
          )}
          {index === 3 && (
            <>
              <h2>Insurance</h2>
              {field("insuranceProvider", "Insurance provider")}
              {field("insurancePolicyNo", "Sample policy number")}
            </>
          )}
          {index === 4 && (
            <>
              <h2>
                <Ambulance />
                Emergency contact
              </h2>
              {field("emergencyName", "Contact name")}
              {field("emergencyPhone", "Contact phone", "tel")}
            </>
          )}
          {error}
          <div className="actions">
            {index > 0 && (
              <button
                type="button"
                disabled={busy}
                className="btn secondary"
                onClick={() => step(index - 1)}
              >
                Back
              </button>
            )}
            <Submit busy={busy}>
              {index === 4 ? "Save profile" : "Save and continue"} <Next />
            </Submit>
          </div>
        </form>
      </div>
    </>
  );
}
