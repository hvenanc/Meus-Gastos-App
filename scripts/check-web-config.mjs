const required = [
  "EXPO_PUBLIC_FIREBASE_API_KEY",
  "EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "EXPO_PUBLIC_FIREBASE_PROJECT_ID",
  "EXPO_PUBLIC_FIREBASE_APP_ID",
];

const missing = required.filter((key) => !process.env[key]?.trim());
if (missing.length) {
  console.error(
    `Configure as variáveis do Firebase na Vercel: ${missing.join(", ")}`,
  );
  process.exitCode = 1;
}
