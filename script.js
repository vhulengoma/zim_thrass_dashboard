// Robust dashboard script.js
// Defensive parsing, tolerant field name handling, debug logs

// Vivid dark theme for Plotly
Plotly.defaults = {
  layout: {
    paper_bgcolor: "#1e293b",
    plot_bgcolor: "#1e293b",
    font: {
      color: "#e2e8f0",
      family: "Segoe UI, sans-serif",
    },
  },
};

const TOTAL_EXPECTED_SCHOOLS = 2266;

// Helpers ------------------------------------------------
function safeInt(v) {
  if (v === null || v === undefined) return 0;
  const n = parseInt(String(v).replace(/[, ]+/g, ""), 10);
  return isNaN(n) ? 0 : n;
}

function findField(row, candidates) {
  for (const c of candidates) {
    if (Object.prototype.hasOwnProperty.call(row, c)) return c;
    // try case-insensitive
    const found = Object.keys(row).find(
      (k) => k.toLowerCase() === c.toLowerCase()
    );
    if (found) return found;
  }
  return null;
}

function showEmptyMessage(divId, text = "No data") {
  const el = document.getElementById(divId);
  if (!el) return;
  el.innerHTML = `<div style="padding:18px;color:#666">${text}</div>`;
}

// Main ---------------------------------------------------
Promise.all([
  fetch("register-data.csv").then((r) => r.text()),
  fetch("kobo-data.csv").then((r) => r.text()),
])
  .then(([regCsv, koboCsv]) => {
    try {
      if (typeof Papa === "undefined") {
        console.error("PapaParse not loaded.");
        return;
      }
      if (typeof Plotly === "undefined") {
        console.error("Plotly not loaded.");
        return;
      }

      const reg = Papa.parse(regCsv, {
        header: true,
        skipEmptyLines: true,
      }).data;
      const kobo = Papa.parse(koboCsv, {
        header: true,
        skipEmptyLines: true,
      }).data;

      console.log("Rows parsed — register:", reg.length, "kobo:", kobo.length);

      // Identify fields for common columns (tolerant)
      const sexField = findField(reg[0] || {}, [
        "Sex",
        "sex",
        "Gender",
        "gender",
      ]);
      const schoolField_reg = findField(reg[0] || {}, [
        "Name of school",
        "School",
        "School Name",
        "school",
      ]);
      const schoolField_kobo = findField(kobo[0] || {}, [
        "School Name",
        "School",
        "school",
        "Name of school",
      ]);
      const levelField = findField(reg[0] || {}, [
        "Level Taught",
        "Level",
        "level taught",
        "LevelTaught",
      ]);
      const learnersField_reg = findField(reg[0] || {}, [
        "LearnersReached",
        "Learners Reached",
        "Learners",
        "learners",
        "LearnerCount",
      ]);
      const locationField = findField(reg[0] || {}, [
        "School Location",
        "Location",
        "school location",
        "Location Type",
        "site",
      ]);

      console.log("Detected fields:", {
        sexField,
        schoolField_reg,
        schoolField_kobo,
        levelField,
        learnersField_reg,
        locationField,
      });

      // ---------- Gender counts ----------
      let male = 0,
        female = 0;
      for (const row of reg) {
        const v = sexField
          ? (row[sexField] || "").toString().trim().toLowerCase()
          : "";
        if (v.startsWith("m")) male++;
        else if (v.startsWith("f")) female++;
      }
      document.getElementById(
        "genderCard"
      ).textContent = `${male} M | ${female} F`;
      console.log("Gender totals:", { male, female });

      // ---------- Unique schools (registers) ----------
      const regSchools = new Set();
      if (!schoolField_reg) console.warn("Register school field not detected.");
      for (const row of reg) {
        if (!schoolField_reg) break;
        const s = (row[schoolField_reg] || "").toString().trim();
        if (s) regSchools.add(s);
      }
      const registerCount = regSchools.size;
      const registerPct = Math.round(
        (registerCount / TOTAL_EXPECTED_SCHOOLS) * 100
      );
      document.getElementById(
        "registerCard"
      ).textContent = `${registerPct}% (${registerCount})`;
      console.log("Register unique schools:", registerCount);

      // ---------- Unique schools (kobo) ----------
      const koboSchools = new Set();
      if (!schoolField_kobo) console.warn("Kobo school field not detected.");
      for (const row of kobo) {
        if (!schoolField_kobo) break;
        const s = (row[schoolField_kobo] || "").toString().trim();
        if (s) koboSchools.add(s);
      }
      const koboCount = koboSchools.size;
      const koboPct = Math.round((koboCount / TOTAL_EXPECTED_SCHOOLS) * 100);
      document.getElementById(
        "koboCard"
      ).textContent = `${koboPct}% (${koboCount})`;
      console.log("Kobo unique schools:", koboCount);

      // ---------- Learners reached (from register) ----------
      let learnersSum = 0;
      if (!learnersField_reg)
        console.warn(
          "Learners field not detected in register; trying common alternatives."
        );
      for (const row of reg) {
        const v = learnersField_reg ? row[learnersField_reg] : null;
        learnersSum += safeInt(v);
      }
      document.getElementById("reachCard").textContent =
        learnersSum.toLocaleString();
      console.log("Learners sum:", learnersSum);

      // ---------- Doughnuts ----------
      function drawDoughnut(divId, count, total) {
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        const isLow = pct < 50;
        const container = document.getElementById(divId);
        if (!container) return;
        if (total <= 0) {
          showEmptyMessage(divId, "No target set");
          return;
        }

        const data = [
          {
            values: [count, Math.max(total - count, 0)],
            labels: ["Submitted", "Remaining"],
            type: "pie",
            hole: 0.6,
            marker: { colors: [isLow ? "#d9534f" : "#2ca02c", "#e6e6e6"] },
            textinfo: "label+percent",
            textposition: "inside",
          },
        ];

        const layout = {
          showlegend: true,
          margin: { t: 10, b: 10, l: 10, r: 10 },
          height: 220,
        };
        Plotly.newPlot(divId, data, layout, { displayModeBar: false });
        console.log(`Doughnut ${divId} drawn: ${count}/${total} (${pct}%)`);
      }

      drawDoughnut("registerDoughnut", registerCount, TOTAL_EXPECTED_SCHOOLS);
      drawDoughnut("koboDoughnut", koboCount, TOTAL_EXPECTED_SCHOOLS);

      // ---------- Row 3 charts ----------
      // 1) Gender distribution across levels (stacked horizontal)
      // Build level list from data (but prefer common levels)
      const expectedLevels = [
        "ECD A",
        "ECD B",
        "Grade 1",
        "Grade 2",
        "ECD A & ECD B",
        "ECD A_Grade 2",
        "Grade 1 & Grade 2",
        "Not Specified",
      ];
      // get unique levels present
      const levelsSeen = new Set();
      for (const row of reg) {
        const lvl = levelField ? (row[levelField] || "").toString().trim() : "";
        if (lvl) levelsSeen.add(lvl);
      }
      // pick ordering: use expectedLevels that are present, then any others
      const presentLevels = expectedLevels
        .filter((l) => levelsSeen.has(l))
        .concat([...levelsSeen].filter((l) => !expectedLevels.includes(l)));

      if (presentLevels.length === 0) {
        showEmptyMessage("genderLevelChart", 'No "Level Taught" data found');
        console.warn("No Level Taught data found in registers.");
      } else {
        const maleCounts = [];
        const femaleCounts = [];
        presentLevels.forEach((lvl) => {
          let m = 0,
            f = 0;
          for (const row of reg) {
            const rowLvl = levelField
              ? (row[levelField] || "").toString().trim()
              : "";
            if (rowLvl !== lvl) continue;
            const s = (row[sexField] || "").toString().trim().toLowerCase();
            if (s.startsWith("m")) m++;
            else if (s.startsWith("f")) f++;
          }
          maleCounts.push(m);
          femaleCounts.push(f);
        });

        const traceMale = {
          x: maleCounts,
          y: presentLevels,
          name: "Male",
          type: "bar",
          orientation: "h",
        };
        const traceFemale = {
          x: femaleCounts,
          y: presentLevels,
          name: "Female",
          type: "bar",
          orientation: "h",
        };
        Plotly.newPlot("genderLevelChart", [traceMale, traceFemale], {
          barmode: "stack",
          margin: { l: 150 },
        });
        console.log("Gender by level plotted:", {
          presentLevels,
          maleCounts,
          femaleCounts,
        });
      }

      // 2) Learners reached by level (pie)
      const levelBuckets = {
        "ECD A": 0,
        "ECD B": 0,
        "Grade 1": 0,
        "Grade 2": 0,
      };
      for (const row of reg) {
        const lvl = levelField ? (row[levelField] || "").toString().trim() : "";
        const val = safeInt(row[learnersField_reg]);
        if (lvl in levelBuckets) levelBuckets[lvl] += val;
      }
      const pieLabels = Object.keys(levelBuckets);
      const pieValues = pieLabels.map((k) => levelBuckets[k]);
      const pieHasData = pieValues.some((v) => v > 0);
      if (!pieHasData) {
        showEmptyMessage("learnersLevelChart", "No learners-by-level data");
        console.warn(
          "No learners-by-level data (learnersField:",
          learnersField_reg,
          ")"
        );
      } else {
        Plotly.newPlot(
          "learnersLevelChart",
          [{ labels: pieLabels, values: pieValues, type: "pie", hole: 0.35 }],
          { title: "Learners by Level" }
        );
        console.log("Learners by level:", levelBuckets);
      }

      // 3) Learners by location (column)
      const locCandidates = [
        "Rural",
        "Urban",
        "Peri-urban",
        "Peri urban",
        "Periurban",
        "Farm",
        "Mine",
      ];
      const locBuckets = {
        Rural: 0,
        Urban: 0,
        "Peri-urban": 0,
        Farm: 0,
        Mine: 0,
      };
      for (const row of reg) {
        const locRaw = locationField
          ? (row[locationField] || "").toString().trim()
          : "";
        const v = safeInt(row[learnersField_reg]);
        if (!locRaw) continue;
        const locKey = locRaw.toLowerCase();
        if (locKey.includes("rural")) locBuckets["Rural"] += v;
        else if (locKey.includes("urban") && !locKey.includes("peri"))
          locBuckets["Urban"] += v;
        else if (
          locKey.includes("peri") ||
          locKey.includes("peri-urban") ||
          locKey.includes("peri urban")
        )
          locBuckets["Peri-urban"] += v;
        else if (locKey.includes("farm")) locBuckets["Farm"] += v;
        else if (locKey.includes("mine")) locBuckets["Mine"] += v;
        else {
          // if unknown, attempt to map by exact match keys
          if (locBuckets.hasOwnProperty(locRaw)) locBuckets[locRaw] += v;
        }
      }
      const locLabels = Object.keys(locBuckets);
      const locValues = locLabels.map((k) => locBuckets[k]);
      const locHasData = locValues.some((v) => v > 0);
      if (!locHasData) {
        showEmptyMessage(
          "learnersLocationChart",
          "No learners-by-location data"
        );
        console.warn(
          "No learners-by-location data found. Location field was:",
          locationField
        );
      } else {
        Plotly.newPlot(
          "learnersLocationChart",
          [
            {
              x: locLabels,
              y: locValues,
              type: "bar",
              text: locValues.map(String),
              textposition: "auto",
            },
          ],
          { title: "Learners by School Location", margin: { l: 50 } }
        );
        console.log("Learners by location:", locBuckets);
      }
    } catch (err) {
      console.error("Unexpected error in dashboard script:", err);
    }

    // ---------- Row 4 Charts ----------

    // 1) Teacher Confidence Pie Chart
    const confidenceData = [
      { level: "Moderately confident", count: 890 },
      { level: "Very confident", count: 863 },
      { level: "Slightly confident", count: 120 },
      { level: "Extremely confident", count: 43 },
      { level: "Not at all confident", count: 27 },
      { level: "Missing (No response)", count: 16 },
    ];

    Plotly.newPlot(
      "confidence-chart",
      [
        {
          labels: confidenceData.map((d) => d.level),
          values: confidenceData.map((d) => d.count),
          type: "pie",
          hole: 0.4,
          marker: { line: { width: 2 } },
        },
      ],
      {
        title: "Confidence Level of Teachers",
        margin: { t: 40, b: 10 },
      }
    );

    // 2) Frequency of THRASS Strategy Use (Bar Chart)
    const frequencyData = [
      { frequency: "Often", count: 1027 },
      { frequency: "Very Often", count: 603 },
      { frequency: "Sometimes", count: 271 },
      { frequency: "Rarely", count: 28 },
      { frequency: "Never", count: 18 },
    ];

    Plotly.newPlot(
      "frequency-chart",
      [
        {
          x: frequencyData.map((d) => d.frequency),
          y: frequencyData.map((d) => d.count),
          type: "bar",
          text: frequencyData.map((d) => d.count.toLocaleString()),
          textposition: "auto",
        },
      ],
      {
        title: "Frequency of THRASS Strategy Use",
        margin: { t: 40, b: 30 },
      }
    );

    // 3) Most Common THRASS Strategy Used (Pie Chart)
    const strategyData = [
      { strategy: "Phoneme segmentation", count: 1427 },
      { strategy: "Grapheme–phoneme correspondence (GPC)", count: 1323 },
      { strategy: "Syllable division", count: 915 },
      { strategy: "Morphology", count: 329 },
      { strategy: "Etymology", count: 151 },
      { strategy: "Other", count: 18 },
    ];

    Plotly.newPlot(
      "strategy-chart",
      [
        {
          labels: strategyData.map((d) => d.strategy),
          values: strategyData.map((d) => d.count),
          type: "pie",
          hole: 0.4,
          marker: { line: { width: 2 } },
        },
      ],
      {
        title: "Common THRASS Strategies",
        margin: { t: 40, b: 10 },
      }
    );
  })

  .catch((err) => {
    console.error("Failed to load CSVs:", err);
  });
