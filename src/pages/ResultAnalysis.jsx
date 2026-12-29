import { useState, useEffect } from "react";
import API from "../api";
import * as XLSX from "xlsx";
import headerLogo from "../assets/logo image.jpg";
import { formatExamOptionLabel } from "../utils/examCatalog";
import { normStr, normalizeExam } from "../utils/examMatchUtils";

export default function ResultAnalysis() {
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [classData, setClassData] = useState(null);
  const [isEditingProgress, setIsEditingProgress] = useState(false);
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const [progressData, setProgressData] = useState({});
  const [filters, setFilters] = useState({ year: "I", semester: "I", section: "A", exam: "Unit Test - I" });
  const [filteredClasses, setFilteredClasses] = useState([]);
  const [printBold, setPrintBold] = useState(false);
  const [focusedSubjectIndices, setFocusedSubjectIndices] = useState([]);
  const [focusDropdownOpen, setFocusDropdownOpen] = useState(false);
  const [analysisSubView, setAnalysisSubView] = useState("report"); // "report" | "quickList"
  const [quickSubjectIdx, setQuickSubjectIdx] = useState("0");
  const [quickStatusFilter, setQuickStatusFilter] = useState("absent"); // "absent" | "fail" | "both"
  const [quickShowDetails, setQuickShowDetails] = useState(false);
  const [copiedQuickList, setCopiedQuickList] = useState(false);

  const toggleSubjectFocus = (idx) => {
    setFocusedSubjectIndices(prev => {
      if (prev.includes(idx)) return prev.filter(i => i !== idx);
      return [...prev, idx];
    });
  };

  const getActiveSubjectIndices = () => {
    if (focusedSubjectIndices.length > 0) return focusedSubjectIndices;
    return (classData?.subjects || []).map((_, i) => i);
  };

  const examNameOptions = [
    "Model Exam",
    "Model Practical Exam",
    "Unit Test - I", "Unit Test - II", "Unit Test - III", "Unit Test - IV", "Unit Test - V",
    "CIA - I", "CIA - II", "CIA - III",
    "MKC", "ESE"
  ];
  
  const dynamicExamNameOptions = Array.from(new Set([
    ...examNameOptions,
    ...(Array.isArray(classes) ? classes.map(c => c.examName) : [])
  ])).filter(Boolean);

  const progressKeys = ["U1", "U2", "CIA-1", "U3", "U4", "CIA-II", "U5", "CIA-III", "MKC", "Seminar", "ESE"];

  const getProgressKeyForExam = (examName) => {
    if (!examName) return null;
    const raw = String(examName).trim();
    const norm = normalizeExam(raw);

    if (norm === "cia1" || /^cia\s*[-_]?\s*1$/i.test(raw) || /^cia\s*[-_]?\s*i$/i.test(raw)) return "CIA-1";
    if (norm === "cia2" || /^cia\s*[-_]?\s*2$/i.test(raw) || /^cia\s*[-_]?\s*ii$/i.test(raw)) return "CIA-II";
    if (norm === "cia3" || /^cia\s*[-_]?\s*3$/i.test(raw) || /^cia\s*[-_]?\s*iii$/i.test(raw)) return "CIA-III";
    if (norm === "cia3_model" || /^model/i.test(raw) || /^mkc/i.test(raw)) return "MKC";
    if (norm === "ut1" || /^u(nit\s*test)?\s*[-_]?\s*1$/i.test(raw) || /^u(nit\s*test)?\s*[-_]?\s*i$/i.test(raw)) return "U1";
    if (norm === "ut2" || /^u(nit\s*test)?\s*[-_]?\s*2$/i.test(raw) || /^u(nit\s*test)?\s*[-_]?\s*ii$/i.test(raw)) return "U2";
    if (norm === "ut3" || /^u(nit\s*test)?\s*[-_]?\s*3$/i.test(raw) || /^u(nit\s*test)?\s*[-_]?\s*iii$/i.test(raw)) return "U3";
    if (norm === "ut4" || /^u(nit\s*test)?\s*[-_]?\s*4$/i.test(raw) || /^u(nit\s*test)?\s*[-_]?\s*iv$/i.test(raw)) return "U4";
    if (norm === "ut5" || /^u(nit\s*test)?\s*[-_]?\s*5$/i.test(raw) || /^u(nit\s*test)?\s*[-_]?\s*v$/i.test(raw)) return "U5";
    if (norm === "sm" || /^seminar/i.test(raw)) return "Seminar";
    if (norm === "ese" || /^end\s*sem/i.test(raw) || /^ese$/i.test(raw)) return "ESE";
    if (progressKeys.includes(raw)) return raw;
    return null;
  };

  const currentTargetKey = getProgressKeyForExam(classData?.examName);
  const currentIndex = progressKeys.indexOf(currentTargetKey);

  const getSemOptionsForYear = (year) => {
    switch (year) {
      case "I":
        return ["I", "II"];
      case "II":
        return ["III", "IV"];
      case "III":
        return ["V", "VI"];
      case "IV":
        return ["VII", "VIII"];
      default:
        return ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
    }
  };

  const applyFilters = (allClasses, f) => {
    const targetYSS = `${f.year}/${f.semester}/${f.section}`;
    const filtered = (allClasses || []).filter(c => {
      const yssMatch = normStr(c.yearSemSec) === normStr(targetYSS) || c.yearSemSec === targetYSS;
      const examMatch = c.examName === f.exam ||
        (normalizeExam(c.examName) && normalizeExam(f.exam) && normalizeExam(c.examName) === normalizeExam(f.exam)) ||
        normStr(c.examName) === normStr(f.exam);
      return yssMatch && examMatch;
    });
    setFilteredClasses(filtered);
    if (filtered.length >= 1) {
      const firstClassName = filtered[0].className;
      setSelectedClassId(firstClassName);
      loadSpecificClassData(firstClassName);
    } else {
      setSelectedClassId("");
      setClassData(null);
    }
  };

  const handleFilterChange = (field, val) => {
    let newFilters = { ...filters, [field]: val };
    if (field === 'year') {
      const year = val;
      const sem = filters.semester;
      let validatedSem = sem;
      if (year === "I" && !["I", "II"].includes(sem)) validatedSem = "I";
      else if (year === "II" && !["III", "IV"].includes(sem)) validatedSem = "III";
      else if (year === "III" && !["V", "VI"].includes(sem)) validatedSem = "V";
      else if (year === "IV" && !["VII", "VIII"].includes(sem)) validatedSem = "VII";
      newFilters.semester = validatedSem;
    }
    setFilters(newFilters);
    applyFilters(classes, newFilters);
  };

  const loadSpecificClassData = async (name) => {
    if (!name) { setClassData(null); return; }
    try {
      const res = await API.get(`/api/classes/${encodeURIComponent(name)}`);
      let loadedClassData = res.data;
      if (loadedClassData && loadedClassData.students) {
        const getGradePoint = (grade, system) => {
          const g = String(grade).toUpperCase().trim();
          if (system === "System 1") {
            const map = { "S": 10, "A+": 9, "A": 8, "B+": 7, "B": 6.5, "C+": 6, "C": 5, "U": 0, "U*": 0 };
            return map[g] !== undefined ? map[g] : 0;
          } else {
            const map = { "O": 10, "A+": 9, "A": 8, "B+": 7, "B": 6, "C": 5, "U": 0, "U*": 0 };
            return map[g] !== undefined ? map[g] : 0;
          }
        };

        loadedClassData.students = loadedClassData.students.map(s => {
          let total = 0;
          let totalGradePoints = 0;
          let totalCredits = 0;
          let fail = false;
          let hasAbsent = false;
          const isESE = loadedClassData.examName === "ESE";

          (s.marks || []).forEach((val, idx) => {
            const markStr = String(val || "").toUpperCase().trim();
            if (isESE) {
              if (markStr === "AB" || markStr === "U*") hasAbsent = true;
              if (markStr === "AB" || markStr === "U" || markStr === "U*" || markStr === "FAIL" || markStr === "RA" || markStr === "SA" || markStr === "W" || markStr === "") fail = true;
              const gp = getGradePoint(markStr, loadedClassData.eseGradingSystem || "System 2");
              const credits = (loadedClassData.courseDetails && loadedClassData.courseDetails[idx] && loadedClassData.courseDetails[idx].credits !== undefined) ? Number(loadedClassData.courseDetails[idx].credits) : 3;
              totalGradePoints += (gp * credits);
              totalCredits += credits;
            } else {
              if (markStr === "AB" || markStr === "A") {
                fail = true;
                hasAbsent = true;
              } else {
                const numVal = Number(markStr || 0);
                total += (isNaN(numVal) ? 0 : numVal);
                if (numVal < loadedClassData.passMark) fail = true;
              }
            }
          });

          const maxTotal = isESE ? loadedClassData.subjects.length * 10 : loadedClassData.subjects.length * loadedClassData.markPerSubject;
          let percentage = maxTotal > 0 ? (total / maxTotal) * 100 : 0;

          if (isESE) {
            total = totalCredits > 0 ? Number((totalGradePoints / totalCredits).toFixed(2)) : 0;
            percentage = Math.round(total * 10);
          }
          
          let res = "Pass";
          if (hasAbsent) res = "-";
          else if (fail) res = "Fail";

          return { ...s, total, percentage: Math.round(percentage), result: res };
        });
      }
      setClassData(loadedClassData);
      setProgressData(loadedClassData.semesterProgress || {});
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    const loadClasses = async () => {
      try {
        const res = await API.get("/api/classes", { params: { summary: "true", _ts: Date.now() } });
        setClasses(res.data);
        applyFilters(res.data, filters);
      } catch (err) { console.error(err); }
    };
    loadClasses();
  }, []);

  const handleClassSelect = (e) => {
    const name = e.target.value;
    setSelectedClassId(name);
    loadSpecificClassData(name);
  };

  const renderFilterRow = () => (
    <div className="filter-row no-print" style={{ display: "flex", gap: "10px", marginBottom: "15px", flexWrap: "wrap", alignItems: "center" }}>
      <div>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "bold" }}>Year</label>
        <select value={filters.year} onChange={e => handleFilterChange('year', e.target.value)} style={{ padding: "8px" }}>
          {["I", "II", "III", "IV"].map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      <div>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "bold" }}>Semester</label>
        <select value={filters.semester} onChange={e => handleFilterChange('semester', e.target.value)} style={{ padding: "8px" }}>
          {getSemOptionsForYear(filters.year).map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "bold" }}>Section</label>
        <select value={filters.section} onChange={e => handleFilterChange('section', e.target.value)} style={{ padding: "8px" }}>
          {["A", "B", "C", "D", "E"].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "bold" }}>Evaluation Module</label>
        <select value={filters.exam} onChange={e => handleFilterChange('exam', e.target.value)} style={{ padding: "8px", minWidth: "240px" }}>
          {dynamicExamNameOptions.map(opt => (
            <option key={opt} value={opt}>
              {formatExamOptionLabel(opt, classes, {
                yearSemSec: `${filters.year}/${filters.semester}/${filters.section}`
              })}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  const renderClassSelector = () => {
    if (filteredClasses.length > 1) {
      return (
        <div className="no-print" style={{ marginTop: "10px", marginBottom: "20px" }}>
          <label style={{ fontWeight: "bold", marginRight: "10px" }}>Select Class:</label>
          <select
            value={selectedClassId}
            onChange={handleClassSelect}
            style={{ padding: "8px", minWidth: "250px" }}
          >
            <option value="">-- Select a Class --</option>
            {filteredClasses.map(c => (
              <option key={c._id} value={c.className}>{c.className}</option>
            ))}
          </select>
        </div>
      );
    }
    return null;
  };

  const handleProgressChange = (key, field, value) => {
    setProgressData(prev => ({
      ...prev,
      [key]: {
        ...(prev[key] || { total: "", pass: "", percentage: "" }),
        [field]: value
      }
    }));
  };

  const saveProgress = async () => {
    try {
      const cleanedProgress = { ...progressData };
      progressKeys.forEach((key, idx) => {
        if (currentIndex !== -1 && idx > currentIndex) {
          cleanedProgress[key] = { total: "", pass: "", percentage: "" };
        }
      });

      await API.post(`/api/classes/${encodeURIComponent(classData.className)}/progress`, {
        semesterProgress: cleanedProgress
      });
      alert("Semester progress saved successfully!");
      setIsEditingProgress(false);
      // Refresh data
      const res = await API.get(`/api/classes/${encodeURIComponent(classData.className)}`);
      setClassData(res.data);
      setProgressData(res.data.semesterProgress || {});
    } catch (err) {
      alert("Failed to save progress: " + err.message);
    }
  };

  const autoFillCurrentExam = async () => {
    if (!classData) return;
    setIsAutoFilling(true);

    try {
      // 1. Fetch all classes for this cohort with full student marks data (without summary=true)
      const res = await API.get("/api/classes", {
        params: {
          department: classData.department || "CSE",
          yearSemSec: classData.yearSemSec,
          _ts: Date.now()
        }
      });
      const cohortClassesWithStudents = Array.isArray(res.data) ? res.data : [];

      // Include currently loaded classData if not already in list
      const classMap = new Map();
      cohortClassesWithStudents.forEach(c => {
        if (c.className) classMap.set(c.className, c);
      });
      if (classData && classData.className) {
        classMap.set(classData.className, classData);
      }
      const classesToProcess = Array.from(classMap.values());

      const newProgress = { ...progressData };

      // Reset any columns after currentIndex so future exams never stay populated
      progressKeys.forEach((key, idx) => {
        if (currentIndex !== -1 && idx > currentIndex) {
          newProgress[key] = { total: "", pass: "", percentage: "" };
        }
      });

      let filledCount = 0;
      const filledExams = [];

      classesToProcess.forEach(c => {
        const targetKey = getProgressKeyForExam(c.examName);
        if (!targetKey || !progressKeys.includes(targetKey)) return;

        const targetIndex = progressKeys.indexOf(targetKey);
        // Only autofill if this exam comes BEFORE or IS the current exam
        if (currentIndex !== -1 && targetIndex > currentIndex) return;

        const studentsList = c.students || [];
        if (studentsList.length === 0) return;

        // Check if there are actual student marks entered in this class
        let hasAnyMarks = false;
        studentsList.forEach(s => {
          (s.marks || []).forEach(val => {
            if (val !== undefined && val !== null && String(val).trim() !== "") {
              hasAnyMarks = true;
            }
          });
        });
        if (!hasAnyMarks) return;

        const isESE = c.examName === "ESE" || targetKey === "ESE";
        let cTotal = 0;
        let cPass = 0;

        studentsList.forEach(s => {
          cTotal++;
          let fail = false;
          let hasAbsent = false;

          (s.marks || []).forEach(val => {
            const markStr = String(val !== undefined && val !== null ? val : "").toUpperCase().trim();
            if (isESE) {
              if (markStr === "AB" || markStr === "U*") hasAbsent = true;
              if (markStr === "AB" || markStr === "U" || markStr === "U*" || markStr === "FAIL" || markStr === "RA" || markStr === "SA" || markStr === "W" || markStr === "") {
                fail = true;
              }
            } else {
              if (markStr === "AB" || markStr === "A") {
                fail = true;
                hasAbsent = true;
              } else {
                const numVal = Number(markStr || 0);
                if (numVal < (c.passMark ?? 25)) {
                  fail = true;
                }
              }
            }
          });

          let res = "Pass";
          if (hasAbsent) res = "-";
          else if (fail) res = "Fail";

          if (res === "Pass") cPass++;
        });

        if (cTotal > 0) {
          const pct = Math.round((cPass / cTotal) * 100);
          newProgress[targetKey] = {
            total: cTotal.toString(),
            pass: cPass.toString(),
            percentage: pct.toString()
          };
          filledCount++;
          filledExams.push(targetKey);
        }
      });

      setProgressData(newProgress);
      if (filledCount > 0) {
        alert(`Successfully fetched & calculated Semester Progress for: ${filledExams.join(", ")}! Click "Save Progress" to persist.`);
      } else {
        alert(`No student marks found in database for completed exams in cohort ${classData.yearSemSec}. Please ensure classes and marks are set up in Admin Panel and Mark Entry.`);
      }
    } catch (err) {
      console.error("Auto-fill error:", err);
      alert("Failed to auto-fill progress: " + err.message);
    } finally {
      setIsAutoFilling(false);
    }
  };

  if (!classData) {
    return (
      <div className="page-layout">
        <h1>Result Analysis</h1>
        {renderFilterRow()}
        {renderClassSelector()}
        {filteredClasses.length === 0 && (
          <div className="no-data-card" style={{ padding: "20px", background: "rgba(239, 68, 68, 0.1)", borderRadius: "8px", border: "1px solid var(--danger)", marginTop: "20px" }}>
            <p style={{ color: "var(--danger)", margin: 0 }}>
              No class matches this criteria. Please ensure you have created a class for this Year/Sem/Sec/<strong>{filters.exam}</strong> in the <strong>Admin Panel</strong> first.
            </p>
          </div>
        )}
      </div>
    );
  }

  const students = classData.students || [];
  const totalStudents = students.length;
  const cd = classData.courseDetails && classData.courseDetails.length > 0
    ? classData.courseDetails
    : (classData.subjects || []).map(s => ({ courseCode: s, courseName: "", facultyName: "" }));

  const isESE = classData.examName === "ESE";

  const isAbsent = (val) => {
    const v = (val || "").toUpperCase().trim();
    if (isESE) return v === "AB" || v === "U*";
    return v === "AB" || v === "A";
  };

  const isFail = (val) => {
    const v = (val || "").toUpperCase().trim();
    if (isESE) {
      return v === "U" || v === "FAIL" || v === "RA" || v === "SA" || v === "W" || v === "";
    } else {
      if (v === "AB" || v === "A") return false; 
      const mark = Number(v);
      return !isNaN(mark) && mark < classData.passMark;
    }
  };

  // Helper: Get subject stats
  const getSubjectStats = (subIdx) => {
    let total = 0, pass = 0, fail = 0, ab = 0;
    students.forEach(s => {
      total++;
      const val = (s.marks[subIdx] || "").toUpperCase();
      if (isAbsent(val)) { ab++; }
      else if (isFail(val)) { fail++; }
      else { pass++; }
    });
    return { total, pass, fail, ab, passPercent: total > 0 ? Math.round((pass / total) * 100) : 0 };
  };

  const getStudentFocusedStats = (s) => {
    if (!classData) return { total: 0, percentage: 0, result: "-", isStudentAbsent: false };
    const activeIndices = getActiveSubjectIndices();

    let total = 0;
    let totalGradePoints = 0;
    let totalCredits = 0;
    let fail = false;
    let hasAbsent = false;
    const isESE = classData.examName === "ESE";

    const getGradePoint = (grade, system) => {
      const g = String(grade).toUpperCase().trim();
      if (system === "System 1") {
        const map = { "S": 10, "A+": 9, "A": 8, "B+": 7, "B": 6.5, "C+": 6, "C": 5, "U": 0, "U*": 0 };
        return map[g] !== undefined ? map[g] : 0;
      } else {
        const map = { "O": 10, "A+": 9, "A": 8, "B+": 7, "B": 6, "C": 5, "U": 0, "U*": 0 };
        return map[g] !== undefined ? map[g] : 0;
      }
    };

    (s.marks || []).forEach((val, idx) => {
      if (!activeIndices.includes(idx)) return;
      const markStr = String(val || "").toUpperCase().trim();
      if (isESE) {
        if (markStr === "AB" || markStr === "U*") hasAbsent = true;
        if (markStr === "AB" || markStr === "U" || markStr === "U*" || markStr === "FAIL" || markStr === "RA" || markStr === "SA" || markStr === "W" || markStr === "") fail = true;
        const gp = getGradePoint(markStr, classData.eseGradingSystem || "System 2");
        const credits = (classData.courseDetails && classData.courseDetails[idx] && classData.courseDetails[idx].credits !== undefined) ? Number(classData.courseDetails[idx].credits) : 3;
        totalGradePoints += (gp * credits);
        totalCredits += credits;
      } else {
        if (markStr === "AB" || markStr === "A") {
          fail = true;
          hasAbsent = true;
        } else {
          const numVal = Number(markStr || 0);
          total += (isNaN(numVal) ? 0 : numVal);
          if (numVal < classData.passMark) fail = true;
        }
      }
    });

    const maxTotal = isESE ? activeIndices.length * 10 : activeIndices.length * classData.markPerSubject;
    let percentage = maxTotal > 0 ? (total / maxTotal) * 100 : 0;

    if (isESE) {
      total = totalCredits > 0 ? Number((totalGradePoints / totalCredits).toFixed(2)) : 0;
      percentage = Math.round(total * 10);
    } else {
      total = Math.round(total);
    }

    let res = "Pass";
    if (hasAbsent) res = "-";
    else if (fail) res = "Fail";

    return { total, percentage: Math.round(percentage), result: res, isStudentAbsent: hasAbsent };
  };

  const getStudentStatus = (s) => {
    const stats = getStudentFocusedStats(s);
    if (stats.result === "-") return "Absent";
    return stats.result;
  };

  // Overall pass/fail
  const passStudents = students.filter(s => getStudentStatus(s) === "Pass");
  const overallPassPercent = totalStudents > 0 ? Math.round((passStudents.length / totalStudents) * 100) : 0;

  // Day Scholar / Hosteller breakdown
  const dsB = students.filter(s => s.studentType === "Day Scholar" && s.gender === "Boy");
  const dsG = students.filter(s => s.studentType === "Day Scholar" && s.gender === "Girl");
  const hB = students.filter(s => s.studentType === "Hosteller" && s.gender === "Boy");
  const hG = students.filter(s => s.studentType === "Hosteller" && s.gender === "Girl");



  const catPass = (arr) => arr.filter(s => getStudentStatus(s) === "Pass").length;
  const catFail = (arr) => arr.filter(s => getStudentStatus(s) === "Fail").length;
  const catAb = (arr) => arr.filter(s => getStudentStatus(s) === "Absent").length;
  const catPassPct = (arr) => arr.length > 0 ? Math.round((catPass(arr) / arr.length) * 100) : 0;

  // Toppers and slow learners
  const validStudents = students.filter(s => getStudentStatus(s) !== "Absent" && getStudentFocusedStats(s).result !== "-");
  const studentsWithPct = validStudents.map(s => ({ ...s, focusedPercentage: getStudentFocusedStats(s).percentage }));
  const sortedDesc = [...studentsWithPct].sort((a, b) => b.focusedPercentage - a.focusedPercentage);
  const toppers = sortedDesc.slice(0, 5);
  const sortedAsc = [...studentsWithPct].sort((a, b) => a.focusedPercentage - b.focusedPercentage);
  const slowLearners = sortedAsc.slice(0, 5);

  // Course-wise absentees
  const getAbsenteesForSubject = (subIdx) => {
    return students.filter(s => isAbsent(s.marks[subIdx]));
  };

  // Students absent grouped by number of courses
  const getAbsentCounts = () => {
    const activeIndices = getActiveSubjectIndices();
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, all: 0 };
    students.forEach(s => {
      let abCount = 0;
      activeIndices.forEach(idx => { if (isAbsent(s.marks[idx])) abCount++; });
      if (abCount === 0) return;
      if (abCount >= activeIndices.length) counts.all++;
      else if (abCount >= 5) counts[5]++;
      else if (abCount >= 4) counts[4]++;
      else if (abCount >= 3) counts[3]++;
      else if (abCount >= 2) counts[2]++;
      else if (abCount >= 1) counts[1]++;
    });
    return counts;
  };

  // Students failed grouped by number of courses
  const getFailCounts = () => {
    const activeIndices = getActiveSubjectIndices();
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    students.forEach(s => {
      let failCount = 0;
      activeIndices.forEach(idx => {
        if (isFail(s.marks[idx])) failCount++;
      });
      if (failCount === 0) return;
      if (failCount >= 6) counts[6]++;
      else if (failCount >= 5) counts[5]++;
      else if (failCount >= 4) counts[4]++;
      else if (failCount >= 3) counts[3]++;
      else if (failCount >= 2) counts[2]++;
      else if (failCount >= 1) counts[1]++;
    });
    return counts;
  };

  // List of absentees (students who were absent in at least 1 active subject)
  const absenteeList = students.filter(s => {
    return getActiveSubjectIndices().some(idx => isAbsent(s.marks[idx]));
  }).map(s => {
    let abCount = 0;
    getActiveSubjectIndices().forEach(idx => { if (isAbsent(s.marks[idx])) abCount++; });
    return { ...s, absentCount: abCount };
  });

  // List of failed students (due to marks, not absence, in active subjects)
  const failedDueToMarks = students.filter(s => {
    let failCount = 0;
    getActiveSubjectIndices().forEach(idx => { if (isFail(s.marks[idx])) failCount++; });
    return failCount > 0;
  }).map(s => {
    let failCount = 0;
    getActiveSubjectIndices().forEach(idx => { if (isFail(s.marks[idx])) failCount++; });
    return { ...s, failCount };
  });

  const absentCounts = getAbsentCounts();
  const failCounts = getFailCounts();

  const handleExportExcel = () => {
    if (!classData) return;
    try {
      console.log("Excel export started...");
      const wb = XLSX.utils.book_new();

      // 1. Course Wise Results
      const activeCd = getActiveSubjectIndices().map(idx => ({ ...cd[idx], originalIndex: idx }));
      const courseWiseData = activeCd.map((c, i) => {
        const stats = getSubjectStats(c.originalIndex);
        return {
          "S.No": i + 1,
          "Course Code": c.courseCode,
          "Course Name": c.courseName,
          "Faculty": c.facultyName,
          "Total": stats.total,
          "Pass": stats.pass,
          "Fail": stats.fail,
          "AB": stats.ab,
          "Pass %": stats.passPercent
        };
      });
      const ws1 = XLSX.utils.json_to_sheet(courseWiseData);
      XLSX.utils.book_append_sheet(wb, ws1, "Course Wise Results");

      // 2. Toppers
      const toppersData = toppers.map((s, i) => ({ "Rank": i + 1, "Reg No": s.regNo, "Name": s.name, "Percentage": s.focusedPercentage }));
      const ws2 = XLSX.utils.json_to_sheet(toppersData);
      XLSX.utils.book_append_sheet(wb, ws2, "Toppers");

      // 3. Slow Learners
      const slowLearnersData = slowLearners.map((s, i) => ({ "S.No": i + 1, "Reg No": s.regNo, "Name": s.name, "Percentage": s.focusedPercentage }));
      const ws3 = XLSX.utils.json_to_sheet(slowLearnersData);
      XLSX.utils.book_append_sheet(wb, ws3, "Slow Learners");

      // 4. Absentees
      const absenteesData = absenteeList.map((s, i) => ({
        "S.No": i + 1,
        "Reg No": s.regNo,
        "Name": s.name,
        "Courses Absent": s.absentCount
      }));
      const ws4 = XLSX.utils.json_to_sheet(absenteesData);
      XLSX.utils.book_append_sheet(wb, ws4, "Absentees");

      // 5. Failed Students
      const failedData = failedDueToMarks.map((s, i) => ({
        "S.No": i + 1,
        "Reg No": s.regNo,
        "Name": s.name,
        "Courses Failed": s.failCount
      }));
      const ws5 = XLSX.utils.json_to_sheet(failedData);
      XLSX.utils.book_append_sheet(wb, ws5, "Failed Students");

      XLSX.writeFile(wb, `${classData.className}_Result_Analysis.xlsx`);
      console.log("Excel export completed.");
    } catch (err) {
      console.error("Excel Export Error:", err);
      alert("Failed to download excel: " + err.message);
    }
  };

  const getDisplayDate = () => {
    if (classData && classData.date) return classData.date;
    return new Date().toLocaleDateString('en-GB').replace(/\//g, '.');
  };

  const subjectCount = (classData.subjects || []).length;
  const effectiveQuickSubjectIdx =
    quickSubjectIdx === "ALL" || (Number(quickSubjectIdx) >= 0 && Number(quickSubjectIdx) < subjectCount)
      ? quickSubjectIdx
      : (subjectCount > 0 ? "0" : "ALL");

  const getSubjectDisplayTitle = (idx) => {
    const rawSub = (classData.subjects || [])[idx] || "";
    const detail = cd && cd[idx];
    if (detail?.courseCode && detail?.courseName) return `${detail.courseCode} - ${detail.courseName}`;
    return detail?.courseName || detail?.courseCode || rawSub;
  };

  const getQuickSubjectMatches = (statusMode = quickStatusFilter) => {
    const indices = effectiveQuickSubjectIdx === "ALL"
      ? (classData.subjects || []).map((_, i) => i)
      : [Number(effectiveQuickSubjectIdx)];

    const list = [];
    students.forEach((s) => {
      const matchedItems = [];
      indices.forEach((idx) => {
        const val = (s.marks || [])[idx];
        const absent = isAbsent(val);
        const fail = !absent && isFail(val);
        if (
          (statusMode === "absent" && absent) ||
          (statusMode === "fail" && fail) ||
          (statusMode === "both" && (absent || fail))
        ) {
          matchedItems.push({
            subject: getSubjectDisplayTitle(idx),
            mark: (val || "").toString().trim() || "-",
            status: absent ? "Absent" : "Fail"
          });
        }
      });
      if (matchedItems.length > 0) {
        list.push({
          regNo: s.regNo || "-",
          name: s.name || "-",
          matchedItems
        });
      }
    });
    return list;
  };

  const quickAbsentList = getQuickSubjectMatches("absent");
  const quickFailList = getQuickSubjectMatches("fail");
  const quickBothList = getQuickSubjectMatches("both");
  const activeQuickList =
    quickStatusFilter === "absent"
      ? quickAbsentList
      : quickStatusFilter === "fail"
      ? quickFailList
      : quickBothList;

  const quickStatusTitle =
    quickStatusFilter === "absent"
      ? "Absentees List"
      : quickStatusFilter === "fail"
      ? "Failed Students List"
      : "Absentees & Failed Students List";

  const quickSubjectTitle =
    effectiveQuickSubjectIdx === "ALL"
      ? "All Subjects"
      : getSubjectDisplayTitle(Number(effectiveQuickSubjectIdx));

  const handleCopyQuickNames = async () => {
    if (activeQuickList.length === 0) return;
    const text = activeQuickList
      .map((item, idx) =>
        quickShowDetails
          ? `${idx + 1}. ${item.name} (${item.regNo}) - ${item.matchedItems.map(m => `${m.status}: ${m.mark}`).join(", ")}`
          : `${idx + 1}. ${item.name}`
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQuickList(true);
      setTimeout(() => setCopiedQuickList(false), 2000);
    } catch {
      alert("Copy failed. Please copy manually from the list.");
    }
  };

  const handleExportQuickExcel = () => {
    if (activeQuickList.length === 0) return;
    const rows = activeQuickList.map((item, idx) =>
      quickShowDetails
        ? {
            "S.No": idx + 1,
            "Reg No": item.regNo,
            "Student Name": item.name,
            "Subject": quickSubjectTitle,
            "Details": item.matchedItems.map(m => `${m.subject}: ${m.status} (${m.mark})`).join(" | ")
          }
        : {
            "S.No": idx + 1,
            "Student Name": item.name
          }
    );
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Student List");
    const safeSub = String(quickSubjectTitle).replace(/[^a-z0-9]+/gi, "_").slice(0, 30);
    XLSX.writeFile(wb, `${classData.yearSemSec.replace(/\//g, "-")}_${safeSub}_${quickStatusFilter}.xlsx`);
  };


  const tblStyle = { width: "100%", borderCollapse: "collapse", textAlign: "center", fontSize: "12px", borderColor: "black", color: "black" };
  const thStyle = { padding: "6px", background: "#f2f2f2", border: "1px solid black" };
  const tdStyle = { padding: "5px", border: "1px solid black" };

  return (
    <div className="page-layout">
      <h1>Result Analysis</h1>
      {renderFilterRow()}
      {renderClassSelector()}

      {/* Sub-View Switcher */}
      <div className="no-print" style={{
        display: "flex",
        gap: "10px",
        flexWrap: "wrap",
        marginBottom: "20px",
        paddingBottom: "12px",
        borderBottom: "1px solid var(--border-color)"
      }}>
        <button
          type="button"
          className={`btn ${analysisSubView === "report" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setAnalysisSubView("report")}
          style={{ padding: "0.55rem 1.15rem", fontSize: "0.88rem" }}
        >
          📊 Full Class Analysis Report
        </button>
        <button
          type="button"
          className={`btn ${analysisSubView === "quickList" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setAnalysisSubView("quickList")}
          style={{ padding: "0.55rem 1.15rem", fontSize: "0.88rem" }}
        >
          📋 Subject Absent / Fail List
        </button>
      </div>

      <style>{`
              @media print {
                @page { 
                  margin: 1cm; 
                  margin-bottom: 2cm; 
                  @bottom-center {
                    content: "Page " counter(page) " of " counter(pages);
                    font-size: 10px;
                    font-family: "Times New Roman", Times, serif;
                    color: black;
                  }
                }
                body { 
                  margin: 0 !important;
                  padding: 0 !important;
                }
                .no-print, select, button, h1 {
                  display: none !important;
                }
                .page-layout {
                  padding: 0 !important;
                  margin: 0 !important;
                  border: none !important;
                }
                .printable-analysis, .printable-quick-list { 
                  display: block !important;
                  width: 100% !important;
                  padding: 0 !important;
                  margin: 0 !important;
                  border: none !important;
                  box-shadow: none !important;
                  background: white !important;
                  color: black !important;
                }
                .print-bold-text, .print-bold-text th, .print-bold-text td, .print-bold-text span, .print-bold-text div, .print-bold-text p, .print-bold-text h3 {
                  font-weight: bold !important;
                }
              }
      `}</style>

      {analysisSubView === "quickList" ? (
        <div className="glass-card fade-in" style={{ padding: "1.5rem" }}>
          <div className="no-print" style={{
            display: "flex",
            flexDirection: "column",
            gap: "1rem",
            marginBottom: "1.5rem",
            paddingBottom: "1.25rem",
            borderBottom: "1px solid var(--border-color)"
          }}>
            <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ minWidth: "260px", flex: "1 1 280px" }}>
                <label className="input-label" style={{ marginBottom: "0.35rem" }}>Select Subject</label>
                <select
                  className="select-input"
                  value={effectiveQuickSubjectIdx}
                  onChange={e => setQuickSubjectIdx(e.target.value)}
                >
                  {(classData.subjects || []).map((_, idx) => (
                    <option key={idx} value={String(idx)}>
                      {getSubjectDisplayTitle(idx)}
                    </option>
                  ))}
                  <option value="ALL">📚 All Subjects ({(classData.subjects || []).length})</option>
                </select>
              </div>

              <div>
                <label className="input-label" style={{ marginBottom: "0.35rem" }}>Select Status</label>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={`btn ${quickStatusFilter === "absent" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setQuickStatusFilter("absent")}
                    style={{
                      padding: "0.55rem 1rem",
                      fontSize: "0.84rem",
                      ...(quickStatusFilter === "absent" ? { background: "linear-gradient(135deg, #f59e0b, #d97706)" } : {})
                    }}
                  >
                    🚫 Absentees ({quickAbsentList.length})
                  </button>
                  <button
                    type="button"
                    className={`btn ${quickStatusFilter === "fail" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setQuickStatusFilter("fail")}
                    style={{
                      padding: "0.55rem 1rem",
                      fontSize: "0.84rem",
                      ...(quickStatusFilter === "fail" ? { background: "linear-gradient(135deg, #ef4444, #dc2626)" } : {})
                    }}
                  >
                    ❌ Fail ({quickFailList.length})
                  </button>
                  <button
                    type="button"
                    className={`btn ${quickStatusFilter === "both" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setQuickStatusFilter("both")}
                    style={{ padding: "0.55rem 1rem", fontSize: "0.84rem" }}
                  >
                    ⚠️ Both ({quickBothList.length})
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.86rem", fontWeight: "600", color: "var(--text-main)" }}>
                <input
                  type="checkbox"
                  checked={quickShowDetails}
                  onChange={e => setQuickShowDetails(e.target.checked)}
                  style={{ width: "16px", height: "16px" }}
                />
                <span>Show Reg.No &amp; Mark / Status (Unchecked = Names Only)</span>
              </label>

              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={activeQuickList.length === 0}
                  onClick={handleCopyQuickNames}
                  style={{ padding: "0.45rem 0.95rem", fontSize: "0.82rem" }}
                >
                  {copiedQuickList ? "✅ Copied!" : "📋 Copy Names"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={activeQuickList.length === 0}
                  onClick={handleExportQuickExcel}
                  style={{ padding: "0.45rem 0.95rem", fontSize: "0.82rem" }}
                >
                  📥 Download Excel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={activeQuickList.length === 0}
                  onClick={() => window.print()}
                  style={{ padding: "0.45rem 0.95rem", fontSize: "0.82rem" }}
                >
                  🖨️ Print List
                </button>
              </div>
            </div>
          </div>

          <div className="printable-quick-list">
            <div style={{ marginBottom: "1rem" }}>
              <h3 style={{ margin: 0, fontSize: "1.15rem", color: "var(--text-main)" }}>
                {quickStatusTitle} — {quickSubjectTitle}
              </h3>
              <div style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginTop: "4px" }}>
                Class: <strong>{classData.yearSemSec}</strong> • Exam: <strong>{classData.examName}</strong> • Total: <strong>{activeQuickList.length} Student{activeQuickList.length === 1 ? "" : "s"}</strong>
              </div>
            </div>

            {activeQuickList.length === 0 ? (
              <div style={{
                padding: "2rem",
                textAlign: "center",
                borderRadius: "12px",
                background: "rgba(16, 185, 129, 0.08)",
                border: "1px dashed rgba(16, 185, 129, 0.35)",
                color: "#047857",
                fontWeight: "700",
                fontSize: "0.95rem"
              }}>
                🎉 Nil — No students found under {quickStatusTitle} for {quickSubjectTitle}.
              </div>
            ) : !quickShowDetails ? (
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
                gap: "0.65rem"
              }}>
                {activeQuickList.map((item, idx) => (
                  <div
                    key={item.regNo + idx}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "0.7rem 0.95rem",
                      borderRadius: "10px",
                      background: "var(--bg-main)",
                      border: "1px solid var(--border-color)",
                      fontWeight: "700",
                      fontSize: "0.92rem",
                      color: "var(--text-main)"
                    }}
                  >
                    <span style={{
                      minWidth: "26px",
                      height: "26px",
                      borderRadius: "50%",
                      background: quickStatusFilter === "fail" ? "rgba(239, 68, 68, 0.14)" : "rgba(245, 158, 11, 0.16)",
                      color: quickStatusFilter === "fail" ? "#dc2626" : "#b45309",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "0.76rem",
                      fontWeight: "800"
                    }}>
                      {idx + 1}
                    </span>
                    <span style={{ overflowWrap: "anywhere" }}>{item.name}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="table-container" style={{ marginTop: "0.5rem" }}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th style={{ width: "60px" }}>S.No</th>
                      <th>Reg. No</th>
                      <th>Student Name</th>
                      <th>{effectiveQuickSubjectIdx === "ALL" ? "Subjects & Status" : "Mark / Grade & Status"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeQuickList.map((item, idx) => (
                      <tr key={item.regNo + idx}>
                        <td style={{ fontWeight: "700" }}>{idx + 1}</td>
                        <td style={{ fontFamily: "monospace", fontWeight: "600" }}>{item.regNo}</td>
                        <td style={{ fontWeight: "700" }}>{item.name}</td>
                        <td>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                            {item.matchedItems.map((m, mIdx) => (
                              <span
                                key={mIdx}
                                style={{
                                  fontSize: "0.78rem",
                                  fontWeight: "700",
                                  padding: "3px 9px",
                                  borderRadius: "6px",
                                  background: m.status === "Absent" ? "rgba(245, 158, 11, 0.15)" : "rgba(239, 68, 68, 0.14)",
                                  color: m.status === "Absent" ? "#b45309" : "#dc2626"
                                }}
                              >
                                {effectiveQuickSubjectIdx === "ALL" ? `${m.subject}: ` : ""}{m.status} ({m.mark})
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>

      {/* Focus Mode Subject Selector */}
      <div className="no-print" style={{ 
        marginBottom: "20px", 
        padding: "15px", 
        background: "var(--bg-card)", 
        borderRadius: "12px", 
        border: "1px solid var(--border-color)",
        display: "inline-flex",
        alignItems: "center",
        gap: "15px",
        boxShadow: "var(--shadow-sm)"
      }}>
        <label style={{ fontWeight: "bold", color: "var(--primary)" }}>Focus Mode:</label>
        <div style={{ position: "relative" }}>
          <button 
            className="select-input"
            style={{ background: "white", cursor: "pointer", textAlign: "left", minWidth: "250px", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px" }}
            onClick={() => setFocusDropdownOpen(!focusDropdownOpen)}
          >
            {focusedSubjectIndices.length === 0 ? "Show All Subjects" : `${focusedSubjectIndices.length} Subject(s) Selected`}
            <span>▼</span>
          </button>
          {focusDropdownOpen && (
            <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "white", border: "1px solid #ccc", borderRadius: "4px", marginTop: "4px", zIndex: 100, maxHeight: "250px", overflowY: "auto", boxShadow: "0 4px 6px rgba(0,0,0,0.1)", textAlign: "left" }}>
              <div 
                style={{ padding: "8px 12px", cursor: "pointer", borderBottom: "1px solid #eee", background: "#f8f9fa", fontWeight: "bold", color: "black" }}
                onClick={() => { setFocusedSubjectIndices([]); setFocusDropdownOpen(false); }}
              >
                Show All Subjects
              </div>
              {(classData.subjects || []).map((sub, idx) => (
                <label key={idx} style={{ display: "flex", alignItems: "center", padding: "8px 12px", cursor: "pointer", borderBottom: "1px solid #eee", color: "black", margin: 0 }}>
                  <input 
                    type="checkbox" 
                    checked={focusedSubjectIndices.includes(idx)} 
                    onChange={() => toggleSubjectFocus(idx)} 
                    style={{ marginRight: "10px", width: "16px", height: "16px" }}
                  />
                  <span style={{ fontSize: "12px" }}>{(cd && cd[idx]) ? cd[idx].courseName || sub : sub} ({(cd && cd[idx]) ? cd[idx].courseCode || sub : sub})</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "15px", alignItems: "center" }}>
        <button onClick={() => window.print()} style={{ padding: "10px 20px", background: "#007bff", color: "white", border: "none", cursor: "pointer", borderRadius: "6px" }}>
          🖨 Print
        </button>
        <label style={{ display: "flex", alignItems: "center", gap: "5px", cursor: "pointer", fontWeight: "bold" }}>
          <input type="checkbox" checked={printBold} onChange={(e) => setPrintBold(e.target.checked)} style={{ width: "16px", height: "16px" }} />
          Print in Bold
        </label>
        <button onClick={handleExportExcel} style={{ padding: "10px 20px", background: "#28a745", color: "white", border: "none", cursor: "pointer", borderRadius: "6px" }}>
          📊 Download Excel
        </button>
        <button 
          onClick={() => {
            if (isEditingProgress) {
              saveProgress();
            } else {
              setIsEditingProgress(true);
            }
          }} 
          style={{ 
            padding: "10px 20px", 
            background: isEditingProgress ? "#4CAF50" : "#ff9800", 
            color: "white", 
            border: "none", 
            cursor: "pointer", 
            borderRadius: "6px" 
          }}
        >
          {isEditingProgress ? "💾 Save Progress" : "✏️ Edit Semester Progress"}
        </button>
        {isEditingProgress && (
          <button 
            onClick={autoFillCurrentExam}
            disabled={isAutoFilling}
            style={{ 
              padding: "10px 20px", 
              background: isAutoFilling ? "#64748b" : "#0284c7", 
              color: "white", 
              border: "none", 
              cursor: isAutoFilling ? "not-allowed" : "pointer", 
              borderRadius: "6px",
              fontWeight: "bold",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px"
            }}
          >
            {isAutoFilling ? "⏳ Fetching Marks..." : `🔄 Auto-fill ${classData.examName === "ESE" ? "End Semester Examination" : classData.examName}`}
          </button>
        )}
      </div>


      <div className={`printable-analysis ${printBold ? 'print-bold-text' : ''}`} style={{ background: "white", color: "black", padding: "30px", fontFamily: '"Times New Roman", Times, serif', minWidth: "800px" }}>
        {/* Header Section - Banner Update */}
        <div style={{ position: "relative", marginBottom: "10px", width: "100%" }}>
          <div style={{ textAlign: "right", fontSize: "12px", fontWeight: "bold", color: "black", marginBottom: "2px" }}>
            {classData.iqacPrefix || "MEC/IQAC/2026-27/COE/"}003
          </div>
          <img src={headerLogo} alt="MEC Header" style={{ width: "100%", height: "85px", display: "block" }} />

          <div style={{ textAlign: "center", marginTop: "8px" }}>
            <h2 style={{ margin: "5px 0 2px", fontSize: "14px", fontWeight: "bold", color: "black" }}>OFFICE OF THE CONTROLLER OF EXAMINATIONS</h2>
            <h3 style={{ margin: "0 0 2px", fontSize: "14px", color: "black" }}>RESULT ANALYSIS{classData.academicYearText || ""}</h3>
            <h3 style={{ margin: "0", fontSize: "14px", color: "black" }}>{classData.examName === "ESE" ? "End Semester Examination" : classData.examName}</h3>
          </div>
        </div>


        <div style={{ display: "flex", justifyContent: "space-between", margin: "12px 0", fontSize: "14px", fontWeight: "bold", color: "black" }}>
          <div>Prgm./Dept.: {classData.programme || "B.E"}/{classData.department || "CSE"}</div>
          <div>Year/Sem./Sec.: {classData.yearSemSec || "II/IV/A"}</div>
          <div>DATE: {getDisplayDate()}</div>
        </div>

        {/* A. SEMESTER PROGRESS */}
        <h3 style={{ fontSize: "14px", fontWeight: "bold", margin: "15px 0 8px", color: "black" }}>A. SEMESTER PROGRESS</h3>
        <table border="1" style={{ ...tblStyle, fontSize: "14px", fontWeight: "bold" }}>
          <thead>
            <tr style={{ background: "#f2f2f2" }}>
              <th style={thStyle}>S. No.</th>
              <th style={thStyle}>Description</th>
              {progressKeys.map(k => (
                <th key={k} style={thStyle}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={tdStyle}>1</td>
              <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>Total No. of Students (A)</td>
              {progressKeys.map((k, idx) => {
                const isFuture = currentIndex !== -1 && idx > currentIndex;
                return (
                  <td key={k} style={tdStyle}>
                    {isEditingProgress ? (
                      <input 
                        type="text" 
                        value={isFuture ? "" : (progressData[k]?.total || "")} 
                        onChange={e => handleProgressChange(k, "total", e.target.value)}
                        disabled={isFuture}
                        style={{ width: "100%", border: "none", textAlign: "center", background: isFuture ? "#f1f5f9" : "#fff9c4", cursor: isFuture ? "not-allowed" : "text" }}
                      />
                    ) : (
                      isFuture ? "" : (progressData[k]?.total || "")
                    )}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td style={tdStyle}>2</td>
              <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>No. of Students Pass (B)</td>
              {progressKeys.map((k, idx) => {
                const isFuture = currentIndex !== -1 && idx > currentIndex;
                return (
                  <td key={k} style={tdStyle}>
                    {isEditingProgress ? (
                      <input 
                        type="text" 
                        value={isFuture ? "" : (progressData[k]?.pass || "")} 
                        onChange={e => handleProgressChange(k, "pass", e.target.value)}
                        disabled={isFuture}
                        style={{ width: "100%", border: "none", textAlign: "center", background: isFuture ? "#f1f5f9" : "#fff9c4", cursor: isFuture ? "not-allowed" : "text" }}
                      />
                    ) : (
                      isFuture ? "" : (progressData[k]?.pass || "")
                    )}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td style={tdStyle}>3</td>
              <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>Pass % (B/A) × 100</td>
              {progressKeys.map((k, idx) => {
                const isFuture = currentIndex !== -1 && idx > currentIndex;
                return (
                  <td key={k} style={tdStyle}>
                    {isEditingProgress ? (
                      <input 
                        type="text" 
                        value={isFuture ? "" : (progressData[k]?.percentage || "")} 
                        onChange={e => handleProgressChange(k, "percentage", e.target.value)}
                        disabled={isFuture}
                        style={{ width: "100%", border: "none", textAlign: "center", background: isFuture ? "#f1f5f9" : "#fff9c4", cursor: isFuture ? "not-allowed" : "text" }}
                      />
                    ) : (
                      isFuture ? "" : (
                        progressData[k]?.percentage 
                          ? (String(progressData[k].percentage).includes("%") ? progressData[k].percentage : `${progressData[k].percentage} %`) 
                          : ""
                      )
                    )}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>

        {/* B. COURSE WISE RESULTS */}
        <h3 style={{ fontSize: "14px", fontWeight: "bold", margin: "20px 0 8px", color: "black" }}>B. COURSE WISE RESULTS</h3>

        <table border="1" style={{ ...tblStyle, fontSize: "14px", fontWeight: "bold" }}>
          <thead>
            <tr>
              <th rowSpan="2" style={thStyle}>S.No</th>
              <th rowSpan="2" style={thStyle}>COURSE<br />CODE</th>
              <th rowSpan="2" style={thStyle}>COURSE NAME</th>
              <th rowSpan="2" style={thStyle}>NAME OF THE FACULTY</th>
              <th colSpan="3" style={thStyle}>No.of Students</th>
              <th rowSpan="2" style={thStyle}>PASS<br />%</th>
            </tr>
            <tr>
              <th style={thStyle}>Total</th>
              <th style={thStyle}>PASS</th>
              <th style={thStyle}>FAIL</th>
            </tr>
          </thead>
          <tbody>
            {getActiveSubjectIndices().map((idx, i) => {
              const c = cd[idx] || { courseCode: "", courseName: "", facultyName: "" };
              const stats = getSubjectStats(idx);
              return (
                <tr key={i}>
                  <td style={tdStyle}>{i + 1}</td>
                  <td style={tdStyle}>{c.courseCode}</td>
                  <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>{c.courseName}</td>
                  <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>{c.facultyName}</td>
                  <td style={tdStyle}>{stats.total}</td>
                  <td style={tdStyle}>{stats.pass}</td>
                  <td style={tdStyle}>{stats.fail + stats.ab}</td>
                  <td style={tdStyle}>{stats.passPercent}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* C. PASS % TARGET */}
        <h3 style={{ fontSize: "16px", fontWeight: "bold", margin: "20px 0 5px", color: "black" }}>C. PASS % : TARGET : {classData.targetPassPercentage || 85} %</h3>
        <p style={{ fontSize: "16px", fontWeight: "bold", color: "black" }}>Over all Pass %: (No. of students Pass = {passStudents.length} /Total No. of students = {totalStudents})*100 = <span style={{ fontSize: "18px" }}>{overallPassPercent} %</span></p>

        {/* D. FAST LEARNERS AND SLOW LEARNERS */}
        <h3 style={{ fontSize: "13px", margin: "20px 0 8px", color: "black" }}>D. FAST LEARNERS (TOPPERS) AND SLOW LEARNERS</h3>
        <div style={{ display: "flex", gap: "20px" }}>
          <div style={{ flex: 1 }}>
            <table border="1" style={{ ...tblStyle, width: "100%" }}>
              <thead>
                <tr style={{ fontSize: "12px" }}><th colSpan="4" style={thStyle}>Toppers</th></tr>
                <tr style={{ fontSize: "12px" }}>
                  <th style={thStyle}>S.No</th>
                  <th style={thStyle}>Reg.No.</th>
                  <th style={thStyle}>Name of the Student</th>
                  <th style={thStyle}>Percentage %</th>
                </tr>
              </thead>
              <tbody>
                {toppers.map((s, i) => (
                  <tr key={i}>
                    <td style={tdStyle}>{i + 1}</td>
                    <td style={tdStyle}>{s.regNo}</td>
                    <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>{s.name}</td>
                    <td style={tdStyle}>{s.focusedPercentage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ flex: 1 }}>
            <table border="1" style={{ ...tblStyle, width: "100%" }}>
              <thead>
                <tr style={{ fontSize: "12px" }}><th colSpan="4" style={thStyle}>Slow Learners</th></tr>
                <tr style={{ fontSize: "12px" }}>
                  <th style={thStyle}>S.No</th>
                  <th style={thStyle}>Reg.No.</th>
                  <th style={thStyle}>Name of the Student</th>
                  <th style={thStyle}>Percentage %</th>
                </tr>
              </thead>
              <tbody>
                {slowLearners.map((s, i) => (
                  <tr key={i}>
                    <td style={tdStyle}>{i + 1}</td>
                    <td style={tdStyle}>{s.regNo}</td>
                    <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>{s.name}</td>
                    <td style={tdStyle}>{s.focusedPercentage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
 
        {/* Page Break after Section D */}
        <div style={{ pageBreakAfter: "always" }}></div>


        {/* E. DAY SCHOLARS AND HOSTELLERS */}
        <h3 style={{ fontSize: "13px", margin: "20px 0 8px", color: "black" }}>E. DAY SCHOLARS AND HOSTELLERS</h3>
        <table border="1" style={tblStyle}>
          <thead>
            <tr>
              <th rowSpan="2" style={thStyle}></th>
              <th rowSpan="2" style={thStyle}>Details</th>
              <th colSpan="2" style={thStyle}>Day Scholar</th>
              <th colSpan="2" style={thStyle}>Hosteller</th>
            </tr>
            <tr>
              <th style={thStyle}>Boys</th>
              <th style={thStyle}>Girls</th>
              <th style={thStyle}>Boys</th>
              <th style={thStyle}>Girls</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={tdStyle}>1</td>
              <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>Total No. of Students (A=B+C+D)</td>
              <td style={tdStyle}>{dsB.length}</td>
              <td style={tdStyle}>{dsG.length}</td>
              <td style={tdStyle}>{hB.length}</td>
              <td style={tdStyle}>{hG.length}</td>
            </tr>
            <tr>
              <td style={tdStyle}>2</td>
              <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>No. of Students Pass (B)</td>
              <td style={tdStyle}>{catPass(dsB)}</td>
              <td style={tdStyle}>{catPass(dsG)}</td>
              <td style={tdStyle}>{catPass(hB)}</td>
              <td style={tdStyle}>{catPass(hG)}</td>
            </tr>
            <tr>
              <td style={tdStyle}>3</td>
              <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>No. of Students Fail (C)</td>
              <td style={tdStyle}>{catFail(dsB)}</td>
              <td style={tdStyle}>{catFail(dsG)}</td>
              <td style={tdStyle}>{catFail(hB)}</td>
              <td style={tdStyle}>{catFail(hG)}</td>
            </tr>
            <tr>
              <td style={tdStyle}>4</td>
              <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>No. of Students Absent (D)</td>
              <td style={tdStyle}>{catAb(dsB)}</td>
              <td style={tdStyle}>{catAb(dsG)}</td>
              <td style={tdStyle}>{catAb(hB)}</td>
              <td style={tdStyle}>{catAb(hG)}</td>
            </tr>
            <tr>
              <td style={tdStyle}>5</td>
              <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>Pass % (B/A) × 100</td>
              <td style={tdStyle}>{catPassPct(dsB)} %</td>
              <td style={tdStyle}>{catPassPct(dsG)} %</td>
              <td style={tdStyle}>{catPassPct(hB)} %</td>
              <td style={tdStyle}>{catPassPct(hG)} %</td>
            </tr>
          </tbody>
        </table>

        {/* F. COURSE WISE ABSENTEES */}
        <h3 style={{ fontSize: "13px", margin: "20px 0 8px", color: "black" }}>F. COURSE WISE ABSENTEES (Mention in Red Color)</h3>
        <table border="1" style={tblStyle}>
          <thead>
            <tr>
              <th style={thStyle}></th>
              {getActiveSubjectIndices().map((idx, i) => {
                const c = cd[idx] || { shortName: "", courseCode: "" };
                return <th key={i} style={thStyle}>{c.shortName || c.courseCode}</th>
              })}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ ...tdStyle, fontWeight: "bold" }}>No. of Absent</td>
              {getActiveSubjectIndices().map((idx, i) => <td key={i} style={{ ...tdStyle, color: "red" }}>{getAbsenteesForSubject(idx).length}</td>)}
            </tr>
          </tbody>
        </table>

        {/* F.1 NO. OF STUDENTS ABSENT */}
        <h3 style={{ fontSize: "13px", margin: "16px 0 8px", color: "black" }}>F.1 NO. OF STUDENTS ABSENT (Mention in Red Color)</h3>
        <table border="1" style={tblStyle}>
          <thead>
            <tr>
              <th style={thStyle}>One Course</th>
              <th style={thStyle}>Two Courses</th>
              <th style={thStyle}>Three Courses</th>
              <th style={thStyle}>Four Courses</th>
              <th style={thStyle}>Five Courses</th>
              <th style={thStyle}>All the Courses</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ ...tdStyle, color: "red" }}>{absentCounts[1]}</td>
              <td style={{ ...tdStyle, color: "red" }}>{absentCounts[2]}</td>
              <td style={{ ...tdStyle, color: "red" }}>{absentCounts[3]}</td>
              <td style={{ ...tdStyle, color: "red" }}>{absentCounts[4]}</td>
              <td style={{ ...tdStyle, color: "red" }}>{absentCounts[5]}</td>
              <td style={{ ...tdStyle, color: "red" }}>{absentCounts.all}</td>
            </tr>
          </tbody>
        </table>

        {/* F.2 LIST OF STUDENTS FAIL DUE TO ABSENT */}
        <h3 style={{ fontSize: "13px", margin: "16px 0 8px", color: "black" }}>F.2. List of Students Fail due to Absent (Mention in Red Color)</h3>
        <table border="1" style={tblStyle}>
          <thead>
            <tr>
              <th style={thStyle}>S.No.</th>
              <th style={thStyle}>Reg. No.</th>
              <th style={thStyle}>Name of the Student</th>
              <th style={thStyle}>No. of Courses<br />Absent</th>
              <th style={thStyle}>Reason for Absent</th>
              <th style={thStyle}>Signature of<br />Student with Date</th>
            </tr>
          </thead>
          <tbody>
            {absenteeList.length === 0 && <tr><td colSpan="6" style={tdStyle}>Nil</td></tr>}
            {absenteeList.map((s, i) => (
              <tr key={i} style={{ color: "red" }}>
                <td style={tdStyle}>{i + 1}</td>
                <td style={tdStyle}>{s.regNo}</td>
                <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>{s.name}</td>
                <td style={tdStyle}>{s.absentCount}</td>
                <td style={{ ...tdStyle, minWidth: "100px" }}></td>
                <td style={{ ...tdStyle, minWidth: "100px" }}></td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* G. DETAILS OF FAIL DUE TO MARK */}
        <h3 style={{ fontSize: "13px", margin: "20px 0 8px", color: "black" }}>G. DETAILS OF FAIL DUE TO MARK</h3>
        <p style={{ fontSize: "12px", fontWeight: "bold", color: "black", margin: "0 0 8px" }}>Total No. of Students fail in</p>
        <table border="1" style={tblStyle}>
          <thead>
            <tr>
              <th style={thStyle}>One Course</th>
              <th style={thStyle}>Two Courses</th>
              <th style={thStyle}>Three Courses</th>
              <th style={thStyle}>Four Courses</th>
              <th style={thStyle}>Five Courses</th>
              <th style={thStyle}>Six Courses</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={tdStyle}>{failCounts[1]}</td>
              <td style={tdStyle}>{failCounts[2]}</td>
              <td style={tdStyle}>{failCounts[3]}</td>
              <td style={tdStyle}>{failCounts[4]}</td>
              <td style={tdStyle}>{failCounts[5]}</td>
              <td style={tdStyle}>{failCounts[6]}</td>
            </tr>
          </tbody>
        </table>

        {/* G.1 LIST OF STUDENTS FAIL DUE TO MARK */}
        <h3 style={{ fontSize: "13px", margin: "16px 0 8px", color: "black" }}>G.1. List of Students Fail due to Mark (Mention in Red Color)</h3>
        <table border="1" style={tblStyle}>
          <thead>
            <tr>
              <th style={thStyle}>S.No.</th>
              <th style={thStyle}>Reg. No.</th>
              <th style={thStyle}>Name of the Student</th>
              <th style={thStyle}>No. of Courses<br />Fail</th>
              <th style={thStyle}>Reason for Fail</th>
              <th style={thStyle}>Signature of Student<br />with Date</th>
            </tr>
          </thead>
          <tbody>
            {failedDueToMarks.length === 0 && <tr><td colSpan="6" style={tdStyle}>Nil</td></tr>}
            {failedDueToMarks.map((s, i) => (
              <tr key={i} style={{ color: "red" }}>
                <td style={tdStyle}>{i + 1}</td>
                <td style={tdStyle}>{s.regNo}</td>
                <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px" }}>{s.name}</td>
                <td style={tdStyle}>{s.failCount}</td>
                <td style={{ ...tdStyle, minWidth: "100px" }}></td>
                <td style={{ ...tdStyle, minWidth: "100px" }}></td>
              </tr>
            ))}
          </tbody>
        </table>
          
        {/* H. ACTION TAKEN REPORT and subsequent sections start on a new page */}
        <div style={{ pageBreakBefore: "always", minHeight: "280mm", display: "flex", flexDirection: "column", padding: "10px 0", fontWeight: "bold" }}>
          <h3 style={{ fontSize: "14px", fontWeight: "bold", margin: "10px 0", color: "black" }}>H. ACTION TAKEN REPORT</h3>

          <div style={{ flex: 1 }}>
            {getActiveSubjectIndices().map((idx, displayIndex) => {
              const c = cd[idx];
              if (!c) return null;
              if (classData.actionTakenSubjects && classData.actionTakenSubjects.length > 0 && !classData.actionTakenSubjects.includes(c.courseCode)) {
                return null;
              }
              return (
              <div key={idx} style={{ border: "1px solid black", padding: "10px", marginBottom: "12px", fontSize: "12px", color: "black", minHeight: "90px", fontWeight: "bold" }}>
                <div style={{ display: "flex", justifyContent: "space-between", margin: "0 0 5px" }}>
                  <strong>Course {displayIndex + 1}: {c.courseCode} - {c.courseName}</strong>
                  <span>Pass %: <strong>{getSubjectStats(idx).passPercent}%</strong></span>
                </div>
                <p style={{ margin: "10px 0 5px", minHeight: "45px", borderBottom: "1px dotted gray" }}></p>
                <div style={{ display: "flex", justifyContent: "space-between", margin: "5px 0 0", fontSize: "11px" }}>
                  <span>Faculty Name: {c.facultyName}</span>
                  <strong>Faculty Signature</strong>
                </div>
              </div>
              );
            })}

          </div>

          <div style={{ marginTop: "auto" }}>
            {/* I. REMARKS */}
            <h3 style={{ fontSize: "14px", fontWeight: "bold", margin: "20px 0 10px", color: "black" }}>I. REMARKS</h3>
            <table border="1" style={tblStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Coordinators</th>
                  <th style={thStyle}>Name and Designation</th>
                  <th style={thStyle}>Remarks</th>
                  <th style={thStyle}>Signature with Date</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px", height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}>Mentor 2 (Exam Coordinator)</td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                </tr>
                <tr>
                  <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px", height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}>Mentor 1 (Class Adviser)</td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                </tr>
                <tr>
                  <td style={{ ...tdStyle, textAlign: "left", paddingLeft: "8px", height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}>Dept. Exam Coordinator (PAC)</td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                  <td style={{ ...tdStyle, height: "80px", verticalAlign: "bottom", fontWeight: "bold" }}></td>
                </tr>
              </tbody>
            </table>

            <table style={{ width: "100%", marginTop: "80px", borderCollapse: "collapse", color: "black" }}>
              <tbody>
                <tr style={{ fontWeight: "bold", fontSize: "14px" }}>
                  <td style={{ textAlign: "left", width: "25%" }}>DATE: {getDisplayDate()}</td>
                  <td style={{ textAlign: "center", width: "25%" }}>HOD</td>
                  <td style={{ textAlign: "center", width: "25%" }}>COE</td>
                  <td style={{ textAlign: "right", width: "25%" }}>PRINCIPAL</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>
        </>
      )}
    </div>
  );
}
