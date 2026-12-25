export function Score({
  value,
  unit = "",
  empty = "—",
}: {
  value: number | null | undefined;
  unit?: "" | "%" | "/100";
  empty?: string;
}) {
  if (value == null) return <span>{empty}</span>;
  const band = value > 85 ? "green" : value >= 70 ? "yellow" : "red";
  return (
    <b
      className={"score score-" + band}
      title="Green above 85 · Yellow 70–85 · Red below 70"
    >
      {value}
      {unit}
    </b>
  );
}
