import React, { useContext, useState, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { Search, ScanLine, ClipboardPlus } from "lucide-react";
import {
  api,
  Field,
  Submit,
  Session,
  useData,
  useTask,
  Critical,
  Modal,
  ageOf,
  when,
} from "./ui";

function Scanner({ onRead }) {
  const [error, set] = useState("");
  useEffect(() => {
    let active = true,
      scanner;
    const ready = import("html5-qrcode")
      .then(async ({ Html5Qrcode }) => {
        if (!active) return;
        scanner = new Html5Qrcode("reader");
        await scanner.start(
          { facingMode: "environment" },
          { fps: 8 },
          (value) => {
            if (active && /^MID-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(value))
              onRead(value);
            else if (active) set("Scan a MediID QR code.");
          },
          () => {},
        );
      })
      .catch(() => {
        if (active) set("Camera unavailable. Enter the patient ID manually.");
      });
    return () => {
      active = false;
      ready
        .then(async () => {
          if (scanner?.isScanning) await scanner.stop();
        })
        .catch(() => {});
    };
  }, []);
  return (
    <>
      <div id="reader" />
      {error && <p className="error">{error}</p>}
    </>
  );
}
export function Lookup() {
  const [code, set] = useState(""),
    [result, show] = useState(""),
    [scanning, scan] = useState(false);
  const [p, refresh, waiting, loading] = useData(
    result ? "patients/lookup?code=" + encodeURIComponent(result) : null,
  );
  function lookup(value) {
    set(value);
    scan(false);
    if (result === value) refresh();
    show(value);
  }
  return (
    <>
      <h1>Patient lookup</h1>
      <p>Enter a patient’s MediID or scan their QR code at reception.</p>
      <form
        className="box section actions search"
        onSubmit={(e) => {
          e.preventDefault();
          lookup(code.trim().toUpperCase());
        }}
      >
        <Field
          label="Patient ID"
          placeholder="MID-XXXX-XXXX"
          required
          value={code}
          maxLength={13}
          onChange={(e) => {
            set(e.target.value.toUpperCase());
            show("");
          }}
        />
        <Submit busy={!!result && loading}>
          <Search size={17} />
          Look up
        </Submit>
        <button
          type="button"
          className="btn secondary"
          onClick={() => scan(true)}
        >
          <ScanLine size={18} />
          Scan QR
        </button>
      </form>
      <p>
        Sample ID{" "}
        <button className="text" onClick={() => lookup("MID-7K3F-92QX")}>
          MID-7K3F-92QX
        </button>
      </p>
      {scanning && (
        <Modal title="Scan patient QR" close={() => scan(false)}>
          <Scanner onRead={lookup} />
        </Modal>
      )}
      {result && (p ? <Summary key={p.id} p={p} /> : waiting)}
    </>
  );
}
export function DoctorPatient() {
  const { code } = useParams();
  const [p, , waiting] = useData(
    "patients/lookup?code=" + encodeURIComponent(code),
  );
  return (
    <>
      <h1>Patient summary</h1>
      {p ? <Summary p={p} /> : waiting}
    </>
  );
}
function Summary({ p }) {
  const { user } = useContext(Session);
  const { busy, run, error } = useTask();
  const navigate = useNavigate();
  const details = [
    ["Date of birth", p.dob.slice(0, 10)],
    ["Age", ageOf(p.dob)],
    ["Gender", p.gender],
    ["Blood group", p.bloodGroup],
    ["Phone", p.user.phone],
    ["Email", p.user.email],
    ["Allergies", p.allergies.join(", ")],
    ["Conditions", p.conditions.join(", ")],
    ["BP (mmHg)", (p.bpSystolic || "—") + " / " + (p.bpDiastolic || "—")],
    ["Sugar (mg/dL)", p.sugarLevel],
    ["Medical history", p.history],
    ["ID type", p.govIdType],
    ["Insurance", p.insuranceProvider],
    ["Policy", p.insurancePolicyNo],
    ["Emergency contact", p.emergencyName],
    ["Emergency phone", p.emergencyPhone],
  ];
  function admit(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await api("admissions", "POST", { patientCode: p.patientCode, ...body });
      navigate("/reception/admissions");
    }, "Patient admitted");
  }
  return (
    <section className="box section stack">
      <div className="row">
        <h2>{p.user.name}</h2>
        <b>{p.patientCode}</b>
      </div>
      <Critical p={p} />
      {user.role === "RECEPTION" && (
        <form className="actions search" onSubmit={admit}>
          <Field
            label="Reason for admission"
            name="reason"
            required
            maxLength={1000}
          />
          <Field label="Ward (optional)" name="ward" maxLength={120} />
          <Submit busy={busy}>
            <ClipboardPlus size={17} />
            Admit
          </Submit>
          {error}
        </form>
      )}
      <dl>
        {details.map(([key, val]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{val || "—"}</dd>
          </div>
        ))}
      </dl>
      {p.govIdUrl && (
        <a className="text" href={p.govIdUrl}>
          Download sample proof
        </a>
      )}
      <p>Self-reported profile · Access recorded</p>
    </section>
  );
}
export function Admissions() {
  const [past, toggle] = useState(false),
    [selected, set] = useState(null);
  const [items, refresh, waiting] = useData(
    "admissions?status=" + (past ? "discharged" : "active"),
    10000,
  );
  const { busy, run, error } = useTask();
  return (
    <>
      <h1>Admissions</h1>
      <div className="tabs">
        {["Active", "Discharged"].map((l, i) => (
          <button
            key={l}
            className={past === !!i ? "selected" : ""}
            onClick={() => toggle(!!i)}
          >
            {l}
          </button>
        ))}
      </div>
      {!items ? (
        waiting
      ) : !items.length ? (
        <div className="box empty">
          No {past ? "discharged patients" : "active admissions"}.
        </div>
      ) : (
        <div className="box table">
          <table>
            <thead>
              <tr>
                <th>Patient</th>
                <th>Ward</th>
                <th>Reason</th>
                <th>Admitted (IST)</th>
                <th>{past ? "Discharged (IST)" : "Action"}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <b>{a.patient.user.name}</b>
                    <p>{a.patient.patientCode}</p>
                    <Critical p={a.patient} />
                  </td>
                  <td>{a.ward || "—"}</td>
                  <td>{a.reason}</td>
                  <td>{when(a.admittedAt)}</td>
                  <td>
                    {past ? (
                      when(a.dischargedAt)
                    ) : (
                      <button
                        className="btn small secondary"
                        onClick={() => set(a)}
                      >
                        Discharge
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <Modal title="Confirm discharge" close={() => set(null)}>
          <div className="stack">
            <p>Discharge {selected.patient.user.name} from this hospital?</p>
            {error}
            <button
              disabled={busy}
              className="btn"
              onClick={() =>
                run(async () => {
                  await api(
                    "admissions/" + selected.id + "/discharge",
                    "PATCH",
                  );
                  set(null);
                  refresh();
                }, "Patient discharged")
              }
            >
              Confirm discharge
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
