// Maestro runScript (GraalJS): as "another device", sign in as EMAIL over the API and log N glasses of water
// DAYS_AGO days back. Outputs the days and month titles the month flow looks for.
const API = "http://localhost:3000/api/v1";
const login = http.post(`${API}/auth/login`, {
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: "calm-water-42" }),
});
if (login.status !== 200) throw new Error(`login ${login.status}: ${login.body}`);
const token = json(login.body).accessToken;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n) => (n < 10 ? "0" + n : "" + n);
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date();
const old = new Date(now.getFullYear(), now.getMonth(), now.getDate() - Number(DAYS_AGO));
const id = "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
const res = http.post(`${API}/me/logs`, {
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ id, activityId: "water", day: iso(old), at: now.toISOString(), value: { n: Number(N) } }),
});
if (res.status !== 201) throw new Error(`log ${res.status}: ${res.body}`);
output.today = iso(now);
output.thisTitle = `${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
output.oldDay = iso(old);
output.oldTitle = `${MONTHS[old.getMonth()]} ${old.getFullYear()}`;
output.monthsBack = String((now.getFullYear() - old.getFullYear()) * 12 + now.getMonth() - old.getMonth());
