// Times are minutes after midnight on the party's date. 1500 is 01:00 the next day.
export const hm = (m) => {
  const t = ((m % 1440) + 1440) % 1440;
  const text = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  return m > 1440 ? `${text} the next day` : m === 1440 ? "midnight" : text;
};
export const clock = (m) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const DIETS = { vegetarian: "vegetarian", vegan: "vegan", gluten_free: "gluten-free", nut_free: "nut-free" };
