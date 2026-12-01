import "dotenv/config";

export const config = {
  port: Number(process.env.PORT || 3300),
  production: process.env.NODE_ENV === "production",
  origins: (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")
    .map((value) => value.trim()),
  secret: process.env.ACCESS_TOKEN_SECRET,
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
};

export function validateConfig() {
  if (
    !config.secret ||
    config.secret.length < 32 ||
    config.secret.includes("replace-me")
  ) {
    const reason = config.secret?.includes("replace-me")
      ? "még a .env.example mintaértéke van benne"
      : "hiányzik vagy rövidebb 32 karakternél";
    throw new Error(
      `Az ACCESS_TOKEN_SECRET a backend/.env fájlban ${reason}. ` +
        "Generálj egy véletlenszerű titkot ezzel a paranccsal, és másold be az egyenlőségjel után: " +
        `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`,
    );
  }
}
