import { blank, stages, priorities, modes } from "./model.mjs";
export const examples = [
  ["Orbit", "Senior QA Engineer", "Toronto, ON", 0, 0, 0, 125],
  ["Lattice Bay", "SDET II", "Seattle, WA", 0, 1, 1, 140],
  ["Mosaic", "Automation Engineer", "Montréal, QC", 0, 2, 1, 105],
  ["Northstar", "Quality Engineering Lead", "Ottawa, ON", 0, 0, 0, 135],
  ["Vertex", "Senior SDET", "Boston, MA", 1, 0, 1, 155],
  ["Canopy", "Software Test Engineer", "Vancouver, BC", 1, 1, 0, 110],
  ["Relay", "QA Automation Lead", "Calgary, AB", 1, 0, 2, 130],
  ["Forma", "Staff QA Engineer", "Austin, TX", 2, 0, 0, 165],
  ["Juniper Labs", "Test Automation Engineer", "Toronto, ON", 2, 1, 1, 115],
  ["Beacon", "Senior QA Analyst", "Ottawa, ON", 3, 1, 0, 100],
  ["Arcwell", "Software Engineer in Test", "New York, NY", 3, 0, 1, 150],
  ["Prism", "QA Engineer", "Chicago, IL", 3, 2, 2, 105],
  ["Everpine", "Lead SDET", "Vancouver, BC", 4, 0, 1, 145],
].map(([company, title, location, s, p, m, n], i) => ({
  ...blank,
  company,
  title,
  location,
  stage: stages[s],
  priority: priorities[p],
  mode: modes[m],
  market: [1, 4, 7, 10, 11].includes(i) ? "US" : "Canada",
  salary: "$" + n + "k – $" + (n + 20) + "k",
  description:
    "Fictional opening for testing the board. Build automated test suites for web and API services.",
}));
