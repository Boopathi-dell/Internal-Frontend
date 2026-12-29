export function getTimeGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return { emoji: "☀️", label: "Good Morning" };
  if (hour < 17) return { emoji: "🌤️", label: "Good Afternoon" };
  return { emoji: "🌙", label: "Good Evening" };
}
