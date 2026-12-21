import React, { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Plus, Clock } from "lucide-react";
import {
  api,
  Field,
  Submit,
  Session,
  useData,
  useTask,
  Critical,
  Badge,
  Modal,
  when,
  day,
  time,
  Next,
} from "./ui";

function SlotPicker({ doctor }) {
  const days = [...new Set(doctor.slots.map((s) => day(s.startsAt)))];
  const [date, set] = useState(days[0]);
  if (!days.length) return <p>No available times for this doctor.</p>;
  return (
    <div className="stack">
      <Field label="Visit date">
        <select value={date} onChange={(e) => set(e.target.value)}>
          {days.map((d) => (
            <option key={String(d)}>{d}</option>
          ))}
        </select>
      </Field>
      <fieldset>
        <legend>Available times (IST)</legend>
        <div className="slots">
          {doctor.slots
            .filter((s) => day(s.startsAt) === date)
            .map((s) => (
              <label key={s.id}>
                <input type="radio" name="slotId" value={s.id} required />
                <span>{time(s.startsAt)}</span>
              </label>
            ))}
        </div>
      </fieldset>
    </div>
  );
}
function Booking({ done }) {
  const [doctors, , waiting] = useData("doctors");
  const [hospital, setHospital] = useState(""),
    [spec, setSpec] = useState(""),
    [id, setId] = useState("");
  const { busy, run, error } = useTask();
  if (!doctors) return waiting;
  if (!doctors.length) return <p>No doctors listed yet.</p>;
  const hospitals = doctors
    .map((d) => d.hospital)
    .filter((h, i, all) => i === all.findIndex((t) => t.id === h.id));
  const inHospital = doctors.filter(
    (d) => d.hospitalId === (hospital || hospitals[0].id),
  );
  const specs = [...new Set(inHospital.map((d) => d.specialization))];
  const filtered = inHospital.filter(
    (d) => d.specialization === (spec || specs[0]),
  );
  const doctor = filtered.find((d) => d.id === id) || filtered[0];
  function book(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await api("appointments", "POST", { doctorId: doctor.id, ...fields });
      done();
    }, "Appointment requested");
  }
  return (
    <form className="stack" onSubmit={book}>
      <Field label="Hospital">
        <select
          value={hospital || hospitals[0].id}
          onChange={(e) => {
            setHospital(e.target.value);
            setSpec("");
            setId("");
          }}
        >
          {hospitals.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name} · {h.city}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Specialization">
        <select
          value={spec || String(specs[0])}
          onChange={(e) => {
            setSpec(e.target.value);
            setId("");
          }}
        >
          {specs.map((s) => (
            <option key={String(s)}>{s}</option>
          ))}
        </select>
      </Field>
      <Field label="Doctor">
        <select value={doctor.id} onChange={(e) => setId(e.target.value)}>
          {filtered.map((d) => (
            <option key={d.id} value={d.id}>
              {d.user.name}
            </option>
          ))}
        </select>
      </Field>
      <SlotPicker key={doctor.id} doctor={doctor} />
      <Field label="Reason for visit" name="reason" required maxLength={1000} />
      {error}
      {!!doctor.slots.length && (
        <Submit busy={busy}>Request appointment</Submit>
      )}
    </form>
  );
}
function Respond({ visit, status, done }) {
  const [doctors, , waiting] = useData(
    status === "RESCHEDULED" ? "doctors" : null,
  );
  const { busy, error, run } = useTask();
  const doctor = doctors?.find((d) => d.id === visit.doctorId);
  function submit(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await api("appointments/" + visit.id, "PATCH", { status, ...fields });
      done();
    }, "Appointment updated");
  }
  return (
    <form className="stack" onSubmit={submit}>
      <p>
        {visit.patient.user.name} · {when(visit.startsAt)} IST
      </p>
      {status === "RESCHEDULED" &&
        (doctor ? <SlotPicker doctor={doctor} /> : waiting)}
      {status !== "CANCELLED" && (
        <Field label="Note to patient (optional)" name="note" maxLength={120} />
      )}
      {error}
      {(status !== "RESCHEDULED" || !!doctor?.slots.length) && (
        <Submit busy={busy}>Confirm</Submit>
      )}
    </form>
  );
}
export function Visits({ overview = false }) {
  const { user } = useContext(Session);
  const staff = !!user.doctor;
  const [items, refresh, waiting] = useData("appointments", 10000);
  const [modal, set] = useState(null);
  const done = () => {
    refresh();
    set(null);
  };
  function card(v) {
    const action = (status, name) => (
      <button
        className={
          "btn small " +
          (["REJECTED", "CANCELLED"].includes(status)
            ? "outlineRed"
            : status === "RESCHEDULED"
              ? "secondary"
              : "")
        }
        onClick={() => set({ visit: v, status, name })}
      >
        {name}
      </button>
    );
    const pending = ["PENDING", "RESCHEDULED"].includes(v.status);
    const open = pending || v.status === "ACCEPTED";
    return (
      <article className="box visit stack" key={v.id}>
        <div className="row">
          <h3>{staff ? v.patient.user.name : v.doctor.user.name}</h3>
          <Badge status={v.status} />
        </div>
        {staff ? (
          <Critical p={v.patient} />
        ) : (
          <span>
            {v.doctor.specialization} · {v.doctor.hospital.name}
          </span>
        )}
        <b className="actions">
          <Clock size={16} />
          {when(v.startsAt)} IST
        </b>
        <div>{v.reason}</div>
        {v.note && <p>Doctor’s note · {v.note}</p>}
        <div className="actions">
          {staff && pending && action("ACCEPTED", "Accept")}
          {staff && pending && action("REJECTED", "Reject")}
          {staff && open && action("RESCHEDULED", "Reschedule")}
          {staff && v.status === "ACCEPTED" && action("COMPLETED", "Complete")}
          {staff && (open || v.status === "COMPLETED") && (
            <Link
              className="text"
              to={"/doctor/patients/" + v.patient.patientCode}
            >
              Patient summary <Next />
            </Link>
          )}
          {!staff && open && action("CANCELLED", "Cancel appointment")}
        </div>
      </article>
    );
  }
  function list(rows, empty) {
    return rows.length ? (
      rows.map(card)
    ) : (
      <div className="box empty">
        <CalendarDays />
        {empty}
      </div>
    );
  }
  return (
    <>
      <div className="row intro">
        <div>
          <h1>{overview ? "Doctor dashboard" : "Appointments"}</h1>
          <p>
            {staff
              ? user.name + " · " + user.doctor.specialization
              : "Request a visit and track your doctor’s response."}
          </p>
        </div>
        {!staff && (
          <button
            className="btn"
            onClick={() => set({ name: "Book appointment" })}
          >
            <Plus size={18} />
            Book appointment
          </button>
        )}
      </div>
      <div className="stack">
        {!items ? (
          waiting
        ) : overview ? (
          <>
            <h2>Pending requests</h2>
            {list(
              items.filter((i) =>
                ["PENDING", "RESCHEDULED"].includes(i.status),
              ),
              "No pending requests.",
            )}
            <h2>Today’s confirmed visits</h2>
            {list(
              items.filter(
                (i) =>
                  i.status === "ACCEPTED" &&
                  day(i.startsAt) === day(Date.now()),
              ),
              "No confirmed visits today.",
            )}
            <Link className="text" to="/doctor/appointments">
              See all appointments <Next />
            </Link>
          </>
        ) : (
          list(items, "No appointments yet.")
        )}
      </div>
      {modal && (
        <Modal title={modal.name} close={() => set(null)}>
          {modal.visit ? (
            <Respond {...modal} done={done} />
          ) : (
            <Booking done={done} />
          )}
        </Modal>
      )}
    </>
  );
}
