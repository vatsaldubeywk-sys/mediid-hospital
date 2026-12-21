import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Routes,
  Route,
  useLocation,
  useNavigate,
  Outlet,
} from "react-router-dom";
import {
  LayoutDashboard,
  UserRound,
  CalendarDays,
  HeartPulse,
  LogOut,
  Search,
  Hospital,
  Ambulance,
  Menu,
  X,
} from "lucide-react";
import { api, Session, Brand, homes, pretty, Footer } from "./ui";
import { Landing, Auth } from "./Public";
import { Dashboard, Profile } from "./Patient";
import { Visits } from "./Visits";
import { Lookup, DoctorPatient, Admissions } from "./Staff";
import { FirstAid, Tracker, Dispatch } from "./Urgent";
import "@fontsource-variable/inter";
import "./styles.css";
import "./portal.css";

const menus = {
  PATIENT: [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["profile", "My profile", UserRound],
    ["appointments", "Appointments", CalendarDays],
    ["first-aid", "First aid", HeartPulse],
  ],
  DOCTOR: [
    ["dashboard", "Dashboard", LayoutDashboard],
    ["appointments", "Appointments", CalendarDays],
  ],
  RECEPTION: [
    ["lookup", "Patient lookup", Search],
    ["admissions", "Admissions", Hospital],
    ["ambulance", "Ambulance", Ambulance],
  ],
};
function Layout() {
  const { user, setUser, notify, options } = React.useContext(Session);
  const [open, toggle] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    toggle(false);
  }, [pathname]);
  if (!user) return <Navigate to="/login" replace />;
  const root = "/" + user.role.toLowerCase() + "/";
  if (!pathname.startsWith(root))
    return <Navigate to={homes[user.role]} replace />;
  async function logout() {
    try {
      await api("auth/logout", "POST");
      setUser(null);
      navigate("/login");
    } catch (e) {
      notify(e.message, true);
    }
  }
  return (
    <div className="portal">
      <aside className={open ? "expanded" : ""}>
        <div className="row">
          <Brand />
          <button
            className="menu"
            aria-label="Menu"
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        <nav>
          <small>{pretty(user.role)} portal</small>
          {menus[user.role].map(([path, label, Icon]) => (
            <NavLink key={path} to={root + path} onClick={() => toggle(false)}>
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
          <div className="account">
            <b>{user.name}</b>
            <span>{user.hospital?.name || user.email}</span>
            <button onClick={logout}>
              <LogOut size={17} /> Sign out
            </button>
            <Link to="/">{options.demo ? "Demo accounts" : "Home"}</Link>
          </div>
        </nav>
      </aside>
      <main>
        <div className="content">
          <Outlet />
        </div>
        <Footer />
      </main>
    </div>
  );
}
function App() {
  const [options, setOptions] = useState({ demo: false, google: false });
  const [user, setUser] = useState(undefined),
    [toast, set] = useState(null),
    [failed, fail] = useState(false);
  const timer = useRef(null);
  const { pathname, hash } = useLocation();
  useEffect(() => {
    api("auth/options")
      .then(setOptions)
      .catch(() => {});
    api("auth/session")
      .then(setUser)
      .catch(() => fail(true));
  }, []);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash, user]);
  function notify(message, error = false) {
    clearTimeout(timer.current);
    set({ message, error });
    timer.current = setTimeout(() => set(null), 3500);
  }
  if (failed)
    return (
      <main className="auth">
        Could not reach the server.{" "}
        <button className="btn" onClick={() => location.reload()}>
          Retry
        </button>
      </main>
    );
  if (user === undefined)
    return (
      <main className="auth">
        <Brand />
        Loading…
      </main>
    );
  return (
    <Session.Provider value={{ user, setUser, notify, options }}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Auth />} />
        <Route path="/register" element={<Auth signup />} />
        <Route path="/google/finish" element={<Auth signup googleFinish />} />
        <Route element={<Layout />}>
          <Route path="/patient/dashboard" element={<Dashboard />} />
          <Route path="/patient/profile" element={<Profile />} />
          <Route path="/patient/appointments" element={<Visits />} />
          <Route path="/patient/first-aid" element={<FirstAid />} />
          <Route path="/patient/ambulance/:id" element={<Tracker />} />
          <Route path="/doctor/dashboard" element={<Visits overview />} />
          <Route path="/doctor/appointments" element={<Visits />} />
          <Route path="/doctor/patients/:code" element={<DoctorPatient />} />
          <Route path="/reception/lookup" element={<Lookup />} />
          <Route path="/reception/admissions" element={<Admissions />} />
          <Route path="/reception/ambulance" element={<Dispatch />} />
        </Route>
        <Route
          path="*"
          element={<Navigate replace to={user ? homes[user.role] : "/login"} />}
        />
      </Routes>
      {toast && (
        <div role="status" className={"toast " + (toast.error ? "bad" : "")}>
          {toast.message}
        </div>
      )}
    </Session.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
