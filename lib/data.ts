export const money = (centavos: number) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
  }).format(centavos / 100);

export const shortDate = (date: string) => {
  const clean = date.trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(clean)
    ? new Date(`${clean}T12:00:00`)
    : new Date(clean);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};
