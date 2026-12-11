import AsyncStorage from "@react-native-async-storage/async-storage";

type LocalCredential = { hash: string; id: string; publicKey: string };

const storageKey = (user: string) => `@meus-gastos/device-unlock/${user}`;
const encode = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));
const decode = (value: string) =>
  Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
const challenge = () => crypto.getRandomValues(new Uint8Array(32));
const timeout = 60_000;

async function loadCredential(user: string, hash: string) {
  const raw = await AsyncStorage.getItem(storageKey(user));
  if (!raw) return null;
  const credential: LocalCredential | null = JSON.parse(raw);
  return credential?.hash === hash &&
    typeof credential.id === "string" &&
    typeof credential.publicKey === "string"
    ? credential
    : null;
}

export async function biometricAvailable() {
  return (
    window.isSecureContext &&
    typeof PublicKeyCredential !== "undefined" &&
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ===
      "function" &&
    (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  );
}

export async function biometricEnabled(user: string, hash: string) {
  return Boolean(
    (await biometricAvailable()) && (await loadCredential(user, hash)),
  );
}

export async function enableBiometrics(user: string, hash: string) {
  const credential = await navigator.credentials.create({
    publicKey: {
      rp: { name: "Meus Gastos" },
      user: {
        id: challenge(),
        name: "Investimentos",
        displayName: "Meus Gastos · Investimentos",
      },
      challenge: challenge(),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "discouraged",
        userVerification: "required",
      },
      attestation: "none",
      timeout,
    },
  });
  if (!(credential instanceof PublicKeyCredential))
    throw new Error("Credencial do dispositivo indisponível.");
  const response = credential.response;
  if (!(response instanceof AuthenticatorAttestationResponse))
    throw new Error("Resposta de cadastro inválida.");
  const publicKey = response.getPublicKey();
  if (!publicKey || response.getPublicKeyAlgorithm() !== -7)
    throw new Error("Chave do dispositivo incompatível.");
  const entry = {
    hash,
    id: encode(credential.rawId),
    publicKey: encode(publicKey),
  };
  await AsyncStorage.setItem(storageKey(user), JSON.stringify(entry));
}

export async function disableBiometrics(user: string, hash: string) {
  if (await loadCredential(user, hash))
    await AsyncStorage.removeItem(storageKey(user));
}

// WebAuthn returns DER for ES256. Web Crypto expects two fixed-width integers.
function decodeSignature(signature: ArrayBuffer) {
  const der = new Uint8Array(signature);
  if (der[0] !== 0x30 || der[1] !== der.length - 2 || der.length > 72)
    return null;
  const raw = new Uint8Array(64);
  let offset = 2;
  for (const target of [0, 32]) {
    if (der[offset++] !== 0x02) return null;
    const size = der[offset++];
    if (size < 1 || size > 33 || offset + size > der.length) return null;
    const integer = der.subarray(offset, offset + size);
    const value = integer[0] === 0 ? integer.subarray(1) : integer;
    if (value.length > 32) return null;
    raw.set(value, target + 32 - value.length);
    offset += size;
  }
  return offset === der.length ? raw : null;
}

export async function authenticateBiometrics(user: string, hash: string) {
  const entry = await loadCredential(user, hash);
  if (!entry) return false;
  const nonce = challenge();
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: nonce,
      allowCredentials: [
        { type: "public-key", id: decode(entry.id), transports: ["internal"] },
      ],
      userVerification: "required",
      timeout,
    },
  });
  if (
    !(credential instanceof PublicKeyCredential) ||
    encode(credential.rawId) !== entry.id ||
    !(credential.response instanceof AuthenticatorAssertionResponse)
  )
    return false;

  const response = credential.response;
  const client = JSON.parse(new TextDecoder().decode(response.clientDataJSON));
  const expectedChallenge = encode(nonce.buffer)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  if (
    client.type !== "webauthn.get" ||
    client.origin !== location.origin ||
    client.challenge !== expectedChallenge ||
    client.crossOrigin === true ||
    document.visibilityState !== "visible"
  )
    return false;

  const authData = new Uint8Array(response.authenticatorData);
  const rpHash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(location.hostname),
  );
  if (
    authData.length < 37 ||
    (authData[32] & 0x05) !== 0x05 ||
    encode(authData.slice(0, 32).buffer) !== encode(rpHash)
  )
    return false;
  const signature = decodeSignature(response.signature);
  if (!signature) return false;

  const clientHash = await crypto.subtle.digest(
    "SHA-256",
    response.clientDataJSON,
  );
  const signed = new Uint8Array(authData.length + clientHash.byteLength);
  signed.set(authData);
  signed.set(new Uint8Array(clientHash), authData.length);
  const key = await crypto.subtle.importKey(
    "spki",
    decode(entry.publicKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    signature,
    signed,
  );
}
