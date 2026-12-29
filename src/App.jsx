import { useState, useEffect } from "react";
import { Routes, Route, Link, useLocation, useNavigate } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import AdminPanel from "./pages/AdminPanel";
import MarkEntry from "./pages/MarkEntry";
import ResultAnalysis from "./pages/ResultAnalysis";
import DepartmentAnalysis from "./pages/DepartmentAnalysis";
import InternalMarkSheet from "./pages/InternalMarkSheet";
import RankList from "./pages/RankList";
import AdminLogin from "./pages/AdminLogin";
import UserLogin from "./pages/UserLogin";
import UserRegister from "./pages/UserRegister";
import StudentLogin from "./pages/StudentLogin";
import StudentDashboard from "./pages/StudentDashboard";
import DailyAttendance from "./pages/DailyAttendance";
import StudentRequests from "./pages/StudentRequests";
import CorrectionRequests from "./pages/CorrectionRequests";
import StudentNotices from "./pages/StudentNotices";
import ParentLetter from "./pages/ParentLetter";
import AttendanceEntry from "./pages/AttendanceEntry";
import TimetablePage from "./pages/TimetablePage";
import API from "./api";
import { LayoutDashboard, Settings, FileEdit, BarChart, Trophy, LogOut, MessageSquareWarning, Menu, X, Bell, Calendar } from "lucide-react";
import './App.css';
import ErrorBoundary from "./ErrorBoundary";
import ProfilePhotoModal from "./components/ProfilePhotoModal";
import { getTimeGreeting } from "./utils/greeting";
import { RESULT_HUB_PAGES } from "./constants/navigationConfig";
import {
  safeGetSession,
  safeSetSession,
  safeRemoveSession,
  safeParseArray,
  requestNotificationPermissionSafe,
  getNotificationPermissionSafe
} from "./utils/safeStorage";

const blinkAnimation = `
@keyframes pulseBlink {
  0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
  50% { transform: scale(1.15); box-shadow: 0 0 0 6px rgba(239, 68, 68, 0); }
  100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
}
.badge-blink {
  animation: pulseBlink 1.5s infinite;
}
.colorful-watermark {
  position: fixed;
  bottom: 25px;
  right: 30px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
  z-index: 9999;
  user-select: none;
  letter-spacing: 1.5px;
  background: linear-gradient(135deg, #7c3aed 0%, #4c1d95 100%);
  color: #ffffff;
  padding: 0.6rem 1.2rem;
  border-radius: 50px;
  box-shadow: 0 8px 24px rgba(124, 58, 237, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
}
`;

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [authState, setAuthState] = useState("loading"); // loading, adminLogin, userLogin, studentLogin, register, admin, user, student
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [adminProfilePhoto, setAdminProfilePhoto] = useState(() =>
    safeGetSession("role") === "admin" ? (safeGetSession("adminProfilePhoto") || "") : ""
  );
  const [userProfilePhoto, setUserProfilePhoto] = useState(() =>
    safeGetSession("role") === "user" ? (safeGetSession("userProfilePhoto") || "") : ""
  );
  const [photoPreview, setPhotoPreview] = useState(null);
  const [facultyWelcomeToast, setFacultyWelcomeToast] = useState(null);

  useEffect(() => {
    // If authState is loading, we just check session storage and set initial state
    if (authState === "loading") {
      try {
        const token = safeGetSession("token");
        const role = safeGetSession("role");
        const validRoles = ["admin", "printAdmin", "user", "student"];
        if (token && role && validRoles.includes(role)) {
          setAuthState(role);
        } else {
          setAuthState("studentLogin"); // Default to student portal
        }
      } catch {
        // sessionStorage not available (e.g. Safari private mode)
        setAuthState("studentLogin");
      }
      return;
    }

    // Now start polling based on the current authState
    if (authState === "admin" || authState === "printAdmin") {
      if (authState === "admin") {
        fetchPendingCount();
        API.get("/api/auth/admin/profile-photo", {
          headers: { Authorization: `Bearer ${safeGetSession("token")}` }
        })
          .then(res => {
            const photo = res.data?.profilePhoto || "";
            setAdminProfilePhoto(photo);
            if (photo) safeSetSession("adminProfilePhoto", photo);
            else safeRemoveSession("adminProfilePhoto");
          })
          .catch(() => {});
      } else {
        setAdminProfilePhoto("");
        safeRemoveSession("adminProfilePhoto");
      }

      const handlePhotoUpdated = (e) => {
        if (authState !== "admin") return;
        const photo = e?.detail || "";
        setAdminProfilePhoto(photo);
        if (photo) safeSetSession("adminProfilePhoto", photo);
        else safeRemoveSession("adminProfilePhoto");
      };
      window.addEventListener("admin-profile-photo-updated", handlePhotoUpdated);

      const verifySession = async () => {
        try {
          await API.get('/api/auth/admin/verify-session', {
            headers: { Authorization: `Bearer ${safeGetSession("token")}` }
          });
        } catch (err) {
          if (err.response && err.response.status === 401) {
            handleLogout();
            alert("Session securely logged out because your account was signed in on another device.");
          }
        }
      };

      let inactivityTimer;
      const resetInactivityTimer = () => {
        clearTimeout(inactivityTimer);
        inactivityTimer = setTimeout(() => {
          handleLogout();
          alert("Session securely logged out due to 10 minutes of inactivity.");
        }, 10 * 60 * 1000); // 10 minutes
      };

      window.addEventListener('mousemove', resetInactivityTimer);
      window.addEventListener('keydown', resetInactivityTimer);
      window.addEventListener('click', resetInactivityTimer);
      window.addEventListener('scroll', resetInactivityTimer);
      resetInactivityTimer();

      if (authState === "admin") {
        const perm = getNotificationPermissionSafe();
        if (perm !== "granted" && perm !== "denied") {
          requestNotificationPermissionSafe().catch(() => {});
        }
      }

      const pendingInterval = authState === "admin" ? setInterval(fetchPendingCount, 15000) : null;
      const sessionInterval = setInterval(verifySession, 30000);

      return () => {
        if (pendingInterval) clearInterval(pendingInterval);
        clearInterval(sessionInterval);
        clearTimeout(inactivityTimer);
        window.removeEventListener("admin-profile-photo-updated", handlePhotoUpdated);
        window.removeEventListener('mousemove', resetInactivityTimer);
        window.removeEventListener('keydown', resetInactivityTimer);
        window.removeEventListener('click', resetInactivityTimer);
        window.removeEventListener('scroll', resetInactivityTimer);
      };
    } else if (authState === "user") {
      API.get("/api/auth/user/profile-photo", {
        headers: { Authorization: `Bearer ${safeGetSession("token")}` }
      })
        .then(res => {
          const photo = res.data?.profilePhoto || "";
          setUserProfilePhoto(photo);
          if (photo) safeSetSession("userProfilePhoto", photo);
          else safeRemoveSession("userProfilePhoto");
        })
        .catch(() => {});
    } else if (authState === "student") {
      fetchStudentUnreadCount();
      subscribeStudentToPushNotifications();
      const interval = setInterval(fetchStudentUnreadCount, 15000);
      return () => clearInterval(interval);
    }
  }, [authState]);

  // Block mobile swipe-back / browser back — show logout confirmation
  useEffect(() => {
    const loggedInStates = ["admin", "printAdmin", "user", "student"];
    if (!loggedInStates.includes(authState)) return;

    const pushSentinel = () => {
      try {
        window.history.pushState({ ...(window.history.state || {}), appSentinel: true }, "");
      } catch {
        // Ignore history API restrictions in embedded WebViews
      }
    };

    pushSentinel();

    const handlePopState = () => {
      // Push forward immediately to prevent any navigation
      pushSentinel();

      // Show confirmation — using setTimeout so the pushState settles first
      setTimeout(() => {
        const confirmed = window.confirm("Do you want to logout?");
        if (confirmed) {
          handleLogout();
        }
        // If NO — we already pushed forward, so user stays in app
      }, 50);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [authState]);

  const urlBase64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const subscribeStudentToPushNotifications = async () => {
    if (typeof navigator === "undefined" || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      return;
    }

    try {
      // Register service worker
      const registration = await navigator.serviceWorker.register('/sw.js');

      // Request permission safely (mobile Safari / WebViews can throw or omit Promise)
      const permission = await requestNotificationPermissionSafe();
      if (permission !== 'granted') return;

      // Get VAPID key from backend
      const vapidRes = await API.get('/api/announcements/vapid-public-key');
      const publicKey = vapidRes.data?.publicKey;
      if (!publicKey) return;

      // Subscribe
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });

      // Send to backend
      const token = safeGetSession("token");
      if (token) {
        await API.post('/api/announcements/subscribe', { subscription }, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
    } catch (err) {
      console.error("Failed to subscribe to push notifications:", err);
    }
  };

  const fetchPendingCount = async () => {
    try {
      const res = await API.get("/api/corrections/pending-count");
      const nextCount = Number(res.data?.count) || 0;
      setPendingRequestsCount(prev => {
        // Trigger browser notification safely (Android Chrome requires ServiceWorker.showNotification and throws on new Notification)
        if (prev !== null && nextCount > prev && getNotificationPermissionSafe() === "granted") {
          try {
            if (typeof window.Notification === "function") {
              new window.Notification("New Correction Request", {
                body: "A student just submitted a new mark correction request.",
                icon: "/favicon.ico"
              });
            }
          } catch {
            // Ignore Illegal constructor on mobile Android Chrome
          }
        }
        return nextCount;
      });
    } catch {
      console.error("Failed to fetch pending requests count");
    }
  };

  const fetchStudentUnreadCount = async () => {
    try {
      const regNo = safeGetSession("userId"); // The regNo is stored in userId
      if (!regNo) return;
      const res = await API.get(`/api/corrections/student/${regNo}/unread-count`);
      setPendingRequestsCount(Number(res.data?.count) || 0); // Reuse this state variable to show badge
    } catch {
      console.error("Failed to fetch student unread count");
    }
  };

  useEffect(() => {
    if (!facultyWelcomeToast) return;
    const timer = setTimeout(() => setFacultyWelcomeToast(null), 4200);
    return () => clearTimeout(timer);
  }, [facultyWelcomeToast]);

  const handleLogin = (state) => {
    if (state === "admin" || state === "printAdmin" || state === "user" || state === "student") {
      if (state === "admin") {
        setAdminProfilePhoto(safeGetSession("adminProfilePhoto") || "");
      } else if (state === "user") {
        const photo = safeGetSession("userProfilePhoto") || "";
        const name = safeGetSession("userName") || "Faculty";
        const dept = safeGetSession("userDepartment") || "";
        const designation = safeGetSession("userDesignation") || "";
        setUserProfilePhoto(photo);
        setFacultyWelcomeToast({ name, dept, designation, photo });
      }
      setAuthState(state);
      navigate("/");
    } else if (state === "showUserLogin") {
      setAuthState("userLogin");
    } else if (state === "showStudentLogin") {
      setAuthState("studentLogin");
    }
  };

  const handleSwitch = (target) => {
    if (target === "register") setAuthState("register");
    else if (target === "userLogin") setAuthState("userLogin");
    else if (target === "adminLogin") setAuthState("adminLogin");
    else if (target === "studentLogin") setAuthState("studentLogin");
  };

  const handleLogout = () => {
    safeRemoveSession("token");
    safeRemoveSession("role");
    safeRemoveSession("userName");
    safeRemoveSession("userId");
    safeRemoveSession("userDepartment");
    safeRemoveSession("userDesignation");
    safeRemoveSession("adminTabs");
    safeRemoveSession("dashboardTabs");
    safeRemoveSession("adminProfilePhoto");
    safeRemoveSession("userProfilePhoto");
    setAdminProfilePhoto("");
    setUserProfilePhoto("");
    setFacultyWelcomeToast(null);
    setAuthState("userLogin");
    navigate("/");
  };

  if (authState === "loading") {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100vh", background: "#0b0f19", color: "#fff", gap: "16px" }}>
        <div style={{ width: "48px", height: "48px", border: "4px solid rgba(99,102,241,0.3)", borderTop: "4px solid #6366f1", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <span style={{ color: "#94a3b8", fontSize: "14px", fontWeight: 500 }}>Loading...</span>
      </div>
    );
  }

  const renderLoginWatermark = () => (
    <div className="login-watermark-mobile" style={{
      position: "fixed",
      bottom: "20px",
      left: "50%",
      transform: "translateX(-50%)",
      background: "rgba(15, 23, 42, 0.7)",
      backdropFilter: "blur(12px)",
      padding: "10px 24px",
      borderRadius: "50px",
      border: "1px solid rgba(99, 102, 241, 0.4)",
      color: "#e2e8f0",
      fontSize: "0.85rem",
      fontWeight: "600",
      letterSpacing: "1px",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      boxShadow: "0 8px 25px rgba(0, 0, 0, 0.3), 0 0 15px rgba(99, 102, 241, 0.2)",
      zIndex: 9999,
      pointerEvents: "none",
      userSelect: "none",
      whiteSpace: "nowrap"
    }}>
      <span style={{ color: "#818cf8", fontSize: "1rem" }}>✨</span>
      Developed By <span style={{ color: "#c7d2fe", fontWeight: "800", textShadow: "0 0 10px rgba(199, 210, 254, 0.5)" }}>BOOPATHI P - CSE</span>
    </div>
  );

  if (authState === "adminLogin") {
    return <><AdminLogin onLogin={handleLogin} />{renderLoginWatermark()}</>;
  }
  if (authState === "userLogin") {
    return <><UserLogin onLogin={handleLogin} onSwitch={handleSwitch} />{renderLoginWatermark()}</>;
  }
  if (authState === "studentLogin") {
    return <><StudentLogin onLogin={handleLogin} onSwitch={handleSwitch} />{renderLoginWatermark()}</>;
  }
  if (authState === "register") {
    return <><UserRegister onSwitch={handleSwitch} />{renderLoginWatermark()}</>;
  }

  const isAdmin = authState === "admin";
  const isPrintAdmin = authState === "printAdmin";
  const isStudent = authState === "student";

  const renderNavIcon = (iconKey) => {
    switch (iconKey) {
      case "calendar": return <Calendar size={20} />;
      case "barChart": return <BarChart size={20} />;
      case "trophy": return <Trophy size={20} />;
      case "letter": return <span style={{ fontSize: "18px" }}>📬</span>;
      case "requests": return <MessageSquareWarning size={20} />;
      default: return <FileEdit size={20} />;
    }
  };

  const toNavItem = (page) => ({
    id: page.id,
    name: page.label,
    path: page.path,
    icon: renderNavIcon(page.iconKey),
    ...(page.hasPendingBadge && pendingRequestsCount > 0 ? { badge: pendingRequestsCount } : {})
  });

  const adminNavItems = [
    { name: "Dashboard", path: "/", icon: <LayoutDashboard size={20} /> },
    { name: "Admin Panel", path: "/admin", icon: <Settings size={20} /> },
    ...RESULT_HUB_PAGES.map(toNavItem)
  ];

  const printAdminNavItems = RESULT_HUB_PAGES
    .filter(p => p.showInPrintAdmin !== false)
    .map(toNavItem);

  // Default pages always visible to all faculty
  const userNavItems = [
    { name: "Dashboard", path: "/", icon: <LayoutDashboard size={20} /> },
  ];

  // Extra pages the admin can allocate (derived automatically from RESULT_HUB_PAGES)
  const ALLOCATABLE_DASHBOARD_PAGES = RESULT_HUB_PAGES.map(toNavItem);

  const dashboardTabs = safeParseArray(safeGetSession("dashboardTabs", "[]"));
  ALLOCATABLE_DASHBOARD_PAGES.forEach(page => {
    if (dashboardTabs.includes(page.id)) userNavItems.push(page);
  });
  const adminTabs = safeParseArray(safeGetSession("adminTabs", "[]"));
  if (adminTabs.length > 0) {
    userNavItems.push({ name: "Admin Setup", path: "/admin", icon: <Settings size={20} /> });
  }

  const studentNavItems = [
    { name: "My Results", path: "/", icon: <Trophy size={20} /> },
    { name: "Campus Notices", path: "/notices", icon: <Bell size={20} /> },
    {
      name: "My Requests",
      path: "/student-requests",
      icon: <MessageSquareWarning size={20} />,
      badge: pendingRequestsCount > 0 ? pendingRequestsCount : null
    },
  ];

  const navItems = isAdmin ? adminNavItems : (isPrintAdmin ? printAdminNavItems : (isStudent ? studentNavItems : userNavItems));

  const showNav = authState !== "loading" && authState !== "adminLogin" && authState !== "userLogin" && authState !== "studentLogin" && authState !== "register";

  return (
    <div className="app-container">
      <style>{blinkAnimation}</style>

      {showNav && (
        <div className="mobile-top-bar no-print">
          <button className="menu-toggle-btn" onClick={() => setSidebarOpen(true)}>
            <Menu size={24} />
          </button>
          <span className="mobile-logo">Result Hub</span>
        </div>
      )}

      {showNav && sidebarOpen && (
        <div className="sidebar-overlay no-print" onClick={() => setSidebarOpen(false)}></div>
      )}

      <nav className={`sidebar no-print ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <h2 className="logo">Result Hub</h2>
          <button className="sidebar-close-btn" onClick={() => setSidebarOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: "0 1rem", marginBottom: "1.25rem" }}>
          <div style={{
            padding: "0.85rem 1rem",
            borderRadius: "1rem",
            background: "rgba(99,102,241,0.08)",
            border: "1px solid rgba(99,102,241,0.15)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            gap: "12px"
          }}>
            {(isAdmin ? adminProfilePhoto : (!isPrintAdmin && !isStudent ? userProfilePhoto : "")) && (
              <img
                src={isAdmin ? adminProfilePhoto : userProfilePhoto}
                alt={isAdmin ? "Administrator" : (safeGetSession("userName") || "Faculty")}
                onClick={() => setPhotoPreview({
                  src: isAdmin ? adminProfilePhoto : userProfilePhoto,
                  title: isAdmin ? "Administrator" : (safeGetSession("userName") || "Faculty"),
                  subtitle: isAdmin ? "Full System Administrator" : "Faculty Account"
                })}
                title="Click to view photo"
                style={{
                  width: "44px",
                  height: "44px",
                  borderRadius: "50%",
                  objectFit: "cover",
                  border: "2px solid var(--primary)",
                  boxShadow: "0 2px 8px rgba(79, 70, 229, 0.25)",
                  flexShrink: 0,
                  cursor: "pointer"
                }}
              />
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.2rem" }}>Logged in as</div>
              <div style={{ color: "var(--primary)", fontWeight: "700", fontSize: "0.95rem", overflowWrap: "anywhere", lineHeight: 1.3 }}>{isAdmin ? "Administrator" : (isPrintAdmin ? "Print Admin" : (isStudent ? (safeGetSession("userName") || "Student") : (safeGetSession("userName") || "Faculty")))}</div>
            </div>
          </div>
        </div>

        <ul>
          {navItems.map((item) => (
            <li key={item.path} className={location.pathname === item.path ? "active" : ""}>
              <Link to={item.path} onClick={() => setSidebarOpen(false)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                  {item.icon}
                  <span>{item.name}</span>
                </div>
                {item.badge && (
                  <span style={{
                    background: "var(--danger)",
                    color: "white",
                    fontSize: "0.75rem",
                    fontWeight: "bold",
                    padding: "2px 6px",
                    borderRadius: "10px",
                    marginLeft: "8px",
                    flexShrink: 0
                  }} className="badge-blink">
                    {item.badge}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>

        <div style={{ padding: "1.25rem", borderTop: "1px solid var(--border-color)", marginTop: "auto" }}>
          <a href="#" className="nav-link" onClick={(e) => { e.preventDefault(); setSidebarOpen(false); handleLogout(); }} style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            color: "var(--danger)",
            fontWeight: "600",
            textDecoration: "none",
            fontSize: "0.95rem"
          }}>
            <LogOut size={20} />
            <span>Sign Out</span>
          </a>
        </div>
      </nav>

      <main className="main-content">
        <div className="page-layout">
          <ErrorBoundary>
            <Routes>
              <Route path="/" element={isPrintAdmin ? <MarkEntry /> : (isStudent ? <StudentDashboard /> : <Dashboard />)} />
              <Route path="/admin" element={<AdminPanel />} />
              <Route path="/daily-attendance" element={isStudent ? <StudentDashboard /> : <DailyAttendance />} />
              <Route path="/attendance" element={isStudent ? <StudentDashboard /> : <AttendanceEntry />} />
              <Route path="/entry" element={isStudent ? <StudentDashboard /> : <MarkEntry />} />
              <Route path="/internal-mark" element={isStudent ? <StudentDashboard /> : <InternalMarkSheet />} />
              {(isAdmin || isPrintAdmin) && <Route path="/analysis" element={<ResultAnalysis />} />}
              {(isAdmin || isPrintAdmin) && <Route path="/department-analysis" element={<DepartmentAnalysis />} />}
              {(isAdmin || isPrintAdmin) && <Route path="/rank" element={<RankList />} />}
              {(isAdmin || isPrintAdmin) && <Route path="/parent-letters" element={<ParentLetter />} />}
              {(isAdmin || isPrintAdmin) && <Route path="/requests" element={<CorrectionRequests />} />}
              <Route path="/timetable" element={<TimetablePage />} />
              {/* Faculty (user) routes for allocated dashboard pages */}
              {(!isAdmin && !isPrintAdmin && !isStudent) && <Route path="/analysis" element={<ResultAnalysis />} />}
              {(!isAdmin && !isPrintAdmin && !isStudent) && <Route path="/department-analysis" element={<DepartmentAnalysis />} />}
              {(!isAdmin && !isPrintAdmin && !isStudent) && <Route path="/rank" element={<RankList />} />}
              {(!isAdmin && !isPrintAdmin && !isStudent) && <Route path="/parent-letters" element={<ParentLetter />} />}
              {(!isAdmin && !isPrintAdmin && !isStudent) && <Route path="/requests" element={<CorrectionRequests />} />}
              {isStudent && <Route path="/student-requests" element={<StudentRequests />} />}
              {isStudent && <Route path="/notices" element={<StudentNotices />} />}
              <Route path="*" element={isPrintAdmin ? <MarkEntry /> : (isStudent ? <StudentDashboard /> : <Dashboard />)} />
            </Routes>
          </ErrorBoundary>
        </div>
      </main>
      {isStudent && (
        <div className="no-print colorful-watermark">
          ✨ DEVELOPED BY P.BOOPATHI - CSE
        </div>
      )}
      {facultyWelcomeToast && !isAdmin && !isPrintAdmin && !isStudent && (() => {
        const greeting = getTimeGreeting();
        const roleMeta = [facultyWelcomeToast.designation, facultyWelcomeToast.dept].filter(Boolean).join(" • ");
        return (
          <div
            className="no-print"
            style={{
              position: "fixed",
              top: "20px",
              right: "20px",
              zIndex: 10040,
              maxWidth: "370px",
              width: "calc(100vw - 32px)",
              background: "linear-gradient(135deg, #065f46 0%, #0f172a 100%)",
              color: "#ffffff",
              borderRadius: "18px",
              padding: "1rem 1.15rem",
              border: "1px solid rgba(52, 211, 153, 0.45)",
              boxShadow: "0 20px 45px rgba(15, 23, 42, 0.35), 0 0 20px rgba(16, 185, 129, 0.2)",
              display: "flex",
              alignItems: "center",
              gap: "12px",
              animation: "slideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)"
            }}
          >
            {facultyWelcomeToast.photo ? (
              <img
                src={facultyWelcomeToast.photo}
                alt={facultyWelcomeToast.name}
                style={{
                  width: "50px",
                  height: "50px",
                  borderRadius: "50%",
                  objectFit: "cover",
                  border: "2px solid #34d399",
                  flexShrink: 0
                }}
              />
            ) : (
              <div style={{
                width: "50px",
                height: "50px",
                borderRadius: "50%",
                background: "rgba(52, 211, 153, 0.2)",
                border: "2px solid #34d399",
                color: "#6ee7b7",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: "800",
                fontSize: "1.2rem",
                flexShrink: 0
              }}>
                {(facultyWelcomeToast.name || "F").trim().charAt(0).toUpperCase()}
              </div>
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: "0.74rem", fontWeight: "700", color: "#6ee7b7", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {greeting.emoji} {greeting.label}
              </div>
              <div style={{ fontSize: "1rem", fontWeight: "800", lineHeight: 1.25, marginTop: "2px", overflowWrap: "anywhere" }}>
                Welcome, {facultyWelcomeToast.name}!
              </div>
              <div style={{ fontSize: "0.78rem", color: "#cbd5e1", marginTop: "3px" }}>
                {roleMeta ? `${roleMeta} • Have a great session!` : "Have a productive session ahead!"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFacultyWelcomeToast(null)}
              title="Dismiss"
              style={{
                background: "rgba(255, 255, 255, 0.12)",
                border: "none",
                color: "#e2e8f0",
                width: "26px",
                height: "26px",
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
                alignSelf: "flex-start"
              }}
            >
              <X size={14} />
            </button>
          </div>
        );
      })()}
      <ProfilePhotoModal photo={photoPreview} onClose={() => setPhotoPreview(null)} />
    </div>
  );
}

export default App;
