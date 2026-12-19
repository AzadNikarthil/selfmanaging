// Maestro runScript: the 6-digit code from the newest reset email to EMAIL, read from mailpit (dev mail catcher).
const r = http.get(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:"${EMAIL}"`)}`);
const m = json(r.body).messages[0];
if (!m) throw new Error(`no reset email for ${EMAIL}`);
output.code = /(\d{6})/.exec(m.Subject)[1];
output.wrongCode = output.code === "000000" ? "111111" : "000000";
