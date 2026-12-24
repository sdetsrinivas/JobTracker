export const stages = [
  "New",
  "Can Do",
  "Review",
  "Applied",
  "Interview Landed",
  "Interview Rejected",
  "Offer Received",
  "Archived",
  "Trash",
];
export const priorities = ["High", "Medium", "Low"],
  markets = ["Canada", "US"],
  modes = ["Remote", "Hybrid", "On-site", "Unspecified"];
export const blank = {
  master: "",
  pdfLayout: "",
  model: "",
  effort: "",
  company: "",
  title: "",
  stage: "New",
  market: "Canada",
  priority: "Medium",
  mode: "Unspecified",
  location: "",
  salary: "",
  ask: "",
  url: "",
  applyUrl: "",
  domain: "",
  contactRole: "",
  contactLimit: "1",
  description: "",
  manager: "",
  linkedin: "",
  email: "",
  applied: "",
};
export function validate(data) {
  const job = { ...blank };
  for (const key of Object.keys(blank)) {
    const value = data[key] ?? blank[key];
    if (
      typeof value !== "string" ||
      value.length > (key === "description" ? 80000 : 1500)
    )
      throw Error("Invalid " + key);
    job[key] = value.trim();
  }
  for (const [key, options] of Object.entries({
    stage: stages,
    contactLimit: ["1", "2", "3"],
    priority: priorities,
    market: markets,
    mode: modes,
  }))
    if (!options.includes(job[key])) throw Error("Invalid " + key);
  if (!job.company || !job.title) throw Error("Enter a company and title");
  for (const url of [job.url, job.applyUrl, job.linkedin])
    if (url && (!URL.canParse(url) || !/^https?:\/\//i.test(url)))
      throw Error("Use a full web address");
  return job;
}
