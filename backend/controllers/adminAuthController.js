import {
  createAdminToken,
  credentialsMatch,
  getAdminCredentials,
  TOKEN_TTL_SECONDS,
} from "../middleware/adminAuth.js";

export function loginAdmin(req, res) {
  const credentials = getAdminCredentials();
  if (!credentials) {
    return res.status(503).json({
      success: false,
      message: "Admin login is not configured on the server",
    });
  }

  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password || email.length > 254 || password.length > 1024) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email address and password",
    });
  }

  if (!credentialsMatch(email, password, credentials)) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
  }

  res.set("Cache-Control", "no-store");
  return res.json({
    success: true,
    token: createAdminToken(credentials.email),
    expiresIn: TOKEN_TTL_SECONDS,
  });
}
