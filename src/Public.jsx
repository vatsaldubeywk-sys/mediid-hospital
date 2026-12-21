import React, { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  HeartPulse,
  CalendarDays,
  ShieldCheck,
  UserRound,
  Stethoscope,
  Hospital,
  ArrowRight,
  ScanLine,
  ChevronDown,
  Menu,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  api,
  Brand,
  Card,
  Field,
  Submit,
  Footer,
  Session,
  homes,
  useTask,
  Next,
} from "./ui";

/** @type {[string, typeof UserRound, string][]} */
const roles = [
  [
    "Patient",
    UserRound,
    "Manage your health ID, book visits and get first-aid guidance.",
  ],
  [
    "Doctor",
    Stethoscope,
    "Review appointment requests and access patient summaries.",
  ],
  [
    "Reception",
    Hospital,
    "Look up patients, manage admissions and track ambulance requests.",
  ],
];
function useLogin() {
  const { setUser } = useContext(Session);
  const navigate = useNavigate();
  const task = useTask();
  function login(body, signup = false) {
    task.run(async () => {
      const user = await api(
        signup ? "auth/register" : "auth/login",
        "POST",
        body,
      );
      setUser(user);
      navigate(homes[user.role]);
    });
  }
  return { ...task, login };
}
export function Landing() {
  const { busy, error, login } = useLogin();
  const [menu, show] = useState(false);
  const { user, options } = useContext(Session);
  return (
    <div className="landing" id="overview">
      <header>
        <div className="wrap row">
          <Brand />
          <nav className={menu ? "open" : ""} onClick={() => show(false)}>
            <a href="#overview">Overview</a>
            <a href="#how">How it works</a>
            <a href="#demo">{options.demo ? "Demo access" : "Portals"}</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="actions">
            {user ? (
              <Link className="btn" to={homes[user.role]}>
                Dashboard <Next />
              </Link>
            ) : (
              <>
                <Link to="/login" className="text">
                  Sign in
                </Link>
                <Link className="btn" to="/register">
                  Create account <Next />
                </Link>
              </>
            )}
            <button
              className="menu"
              aria-label="Menu"
              onClick={() => show(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="wrap">
            <div className="heroCopy">
              <span className="eyebrow">
                <span /> Hospital admission portal
              </span>
              <h1>
                One health ID.
                <br />
                <em>Simpler care.</em>
              </h1>
              <p>
                Keep your health details in one place, book appointments and
                check in at the hospital with a single QR code.
              </p>
              <div className="actions">
                <Link
                  className="btn"
                  to={user ? homes[user.role] : "/register"}
                >
                  {user ? "Open dashboard" : "Create health ID"} <Next />
                </Link>
                <a className="btn secondary" href="#demo">
                  <ScanLine size={19} />
                  {options.demo ? "Try the demo" : "Explore portals"}
                </a>
              </div>
            </div>
            <div className="visual" aria-label="Sample patient card">
              <div className="orbit" />
              <div className="dots" />
              <div className="float heart">
                <HeartPulse />
              </div>
              <div className="tilt">
                <Card
                  name="Aarav Mehta"
                  patientCode="MID-7K3F-92QX"
                  bloodGroup="O+"
                />
              </div>
              <div className="float calendar">
                <CalendarDays />
              </div>
              <div className="float shield">
                <ShieldCheck />
              </div>
            </div>
          </div>
        </section>
        <section className="wrap demo" id="demo">
          <h2>{options.demo ? "Explore the demo" : "Access your portal"}</h2>
          <p>
            {options.demo
              ? "Choose a role to sign in with a sample account."
              : "Sign in with your own account. For training only, use fictional health information."}
          </p>
          {error}
          <div className="roleGrid">
            {roles.map(([title, Icon, desc]) => (
              <button
                disabled={busy}
                key={String(title)}
                className="roleCard"
                onClick={() =>
                  options.demo
                    ? login({
                        email: String(title).toLowerCase() + "@mediid.test",
                        password: "Demo@1234",
                      })
                    : location.assign("/login")
                }
              >
                <span className="icon">
                  <Icon />
                </span>
                <strong>{title}</strong>
                <ArrowUpRight size={20} />
                <span>{desc}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="explain" id="how">
          <div className="wrap">
            <h2>How it works</h2>
            <div className="trio">
              {[
                [
                  "Create your profile",
                  "Add your medical details and an emergency contact to your digital health ID.",
                ],
                [
                  "Request a visit",
                  "Choose a hospital, doctor and time. Track the doctor’s response in your appointments.",
                ],
                [
                  "Check in with your ID",
                  "Show reception your code or QR. They can open your profile and record an admission.",
                ],
              ].map(([a, b], i) => (
                <div key={a}>
                  <b>0{i + 1}</b>
                  <h3>{a}</h3>
                  <p>{b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="wrap faq" id="faq">
          <h2>Frequently asked questions</h2>
          {[
            [
              "What does my QR code contain?",
              "It contains only your MediID patient code. Staff need an authorized account to look up your information.",
            ],
            [
              "Can I use this ID at a real hospital?",
              "No. This is a teaching demo with fictional hospitals. Only use invented details and sample files.",
            ],
            [
              "Does MediID send an ambulance?",
              "No. The dispatch tracker is a simulation. For an emergency in India, call 112 directly.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown size={20} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>
      <Footer />
    </div>
  );
}
export function Auth({ signup = false, googleFinish = false }) {
  const { options, setUser } = useContext(Session);
  const navigate = useNavigate();
  const finish = useTask();
  const issue = new URLSearchParams(location.search).get("issue");
  const { busy, error, login } = useLogin();
  const [visible, toggle] = useState(false);
  function send(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    if (googleFinish)
      return finish.run(async () => {
        const patient = await api("auth/google/finish", "POST", {
          ...fields,
          consent: !!fields.consent,
        });
        setUser(patient);
        navigate(homes.PATIENT, { replace: true });
      });
    login(signup ? { ...fields, consent: !!fields.consent } : fields, signup);
  }
  return (
    <div className="auth">
      <Brand />
      <main className="box">
        <h1>
          {googleFinish
            ? "Finish your profile"
            : signup
              ? "Create your health ID"
              : "Welcome back"}
        </h1>
        <p>
          {signup
            ? "Register as a patient using fictional details only."
            : "Sign in to your MediID account."}
        </p>
        {issue && (
          <p className="error" role="alert">
            {issue === "exists"
              ? "This address already has an account. Use your original sign-in method."
              : "Google sign-in did not complete. Please try again."}
          </p>
        )}
        {options.google && !googleFinish && (
          <div className="googleLogin">
            <a href="/api/auth/google" className="btn secondary">
              Continue with Google
            </a>
            <p>or use your email</p>
          </div>
        )}
        <form onSubmit={send} className="stack">
          {signup && (
            <>
              <Field
                label="Full name"
                name="name"
                autoComplete="name"
                minLength={2}
                required
              />
              <div className="two">
                <Field
                  label="Date of birth"
                  name="dob"
                  type="date"
                  min="1900-01-01"
                  max={new Date().toISOString().slice(0, 10)}
                  required
                />
                <Field label="Phone (optional)" name="phone" type="tel" />
              </div>
            </>
          )}
          {!googleFinish && (
            <>
              <Field
                label="Email address"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
              <Field label="Password">
                <span className="password">
                  <input
                    type={visible ? "text" : "password"}
                    name="password"
                    minLength={signup ? (options.demo ? 8 : 12) : 1}
                    placeholder={
                      signup
                        ? options.demo
                          ? "At least 8 characters"
                          : "At least 12 characters"
                        : ""
                    }
                    autoComplete={signup ? "new-password" : "current-password"}
                    required
                  />
                  <button
                    type="button"
                    aria-label="Toggle password"
                    onClick={() => toggle(!visible)}
                  >
                    {visible ? <EyeOff /> : <Eye />}
                  </button>
                </span>
              </Field>
            </>
          )}
          {signup && (
            <label className="check">
              <input type="checkbox" name="consent" required />I consent to my
              fictional details being used for admission and care in this demo.
            </label>
          )}
          {error}
          {finish.error}
          <Submit busy={busy || finish.busy}>
            {signup ? "Create account" : "Sign in"} <ArrowRight size={17} />
          </Submit>
        </form>
        <p>
          {signup ? "Already registered?" : "New to MediID?"}{" "}
          <Link className="text" to={signup ? "/login" : "/register"}>
            {signup ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </main>
      {options.demo && (
        <Link className="text" to="/#demo">
          Explore demo accounts
        </Link>
      )}
      <Footer />
    </div>
  );
}
