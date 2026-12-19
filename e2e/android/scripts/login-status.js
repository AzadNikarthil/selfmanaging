// Maestro runScript: try to sign in as EMAIL with PASSWORD over the API; output.loginStatus = HTTP status.
const r = http.post("http://localhost:3000/api/v1/auth/login", {
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
output.loginStatus = String(r.status);
