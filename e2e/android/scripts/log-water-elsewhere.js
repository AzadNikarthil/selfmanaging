// Maestro runScript (GraalJS): sign in as EMAIL over the API and log one glass of water for today.
// The laptop's API is reached at localhost from Maestro itself (not from the emulator).
const API = "http://localhost:3000/api/v1";
const login = http.post(`${API}/auth/login`, {
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: "calm-water-42" }),
});
if (login.status !== 200) throw new Error(`login ${login.status}: ${login.body}`);
const token = json(login.body).accessToken;
const d = new Date();
const pad = (n) => (n < 10 ? "0" + n : "" + n);
const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const id = "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
const res = http.post(`${API}/me/logs`, {
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ id, activityId: "water", day, at: d.toISOString(), value: { n: 1 } }),
});
if (res.status !== 201) throw new Error(`log ${res.status}: ${res.body}`);
output.elsewhere = id;
