// CallMeBot WhatsApp notification utility — fire and forget.
// Nunca bloquea al usuario. Todas las funciones son void.

export function buildLeadMessage(params: {
  name: string;
  whatsapp: string;
  email: string | null;
  subject: string | null;
  event_date: string | null;
  guest_count: string | null;
  message: string;
  asesorName?: string;
  isResend?: boolean;
}): string {
  return [
    "*Hacienda El Encanto te informa:*",
    params.isResend ? "📩 *Reenvío de contacto*" : "📩 *Nuevo contacto*",
    `👤 Nombre: ${params.name}`,
    `📱 WhatsApp: ${params.whatsapp}`,
    `📧 Email: ${params.email || "No proporcionó"}`,
    `🎉 Tipo de evento: ${params.subject || "No especificado"}`,
    `📅 Fecha estimada: ${params.event_date || "No especificada"}`,
    `👥 Invitados: ${params.guest_count || "No especificado"}`,
    `💬 Mensaje: ${params.message}`,
    ...(params.asesorName ? [`🤝 Asignado a: ${params.asesorName}`] : []),
    "",
    "ℹ️ Al continuar esta conversación aceptas nuestra Política de Tratamiento de Datos: https://www.hacienda-encanto.com/politica-de-privacidad",
  ].join("\n");
}

const CALLMEBOT_TIMEOUT_MS = 10_000;

// CallMeBot puede responder HTTP 200 aunque el envío haya fallado; el error viene en el body.
const CALLMEBOT_ERROR_PATTERN = /invalid|not registered|error|not allowed|paused|blocked|limit/i;

// Normaliza a formato 57XXXXXXXXXX (sin espacios, guiones, paréntesis ni +).
export function normalizarTelefono(phone: string): string {
  const digits = phone.replace(/[\s\-()+]/g, "");
  return digits.startsWith("3") ? `57${digits}` : digits;
}

// Nunca lanza: los fallos se registran con console.error. Los logs no incluyen datos del cliente.
async function callMeBot(phone: string, apiKey: string, message: string, label: string): Promise<void> {
  const url = new URL("https://api.callmebot.com/whatsapp.php");
  url.searchParams.set("phone", normalizarTelefono(phone));
  url.searchParams.set("text", message);
  url.searchParams.set("apikey", apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CALLMEBOT_TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    const body = await res.text();
    if (!res.ok || CALLMEBOT_ERROR_PATTERN.test(body)) {
      throw new Error(`CallMeBot respondió ${res.status}: ${body.replace(/<[^>]*>/g, " ").trim().slice(0, 200)}`);
    }
    console.log(`[callmebot] ${label}: enviado`);
  } catch (err) {
    const reason =
      err instanceof Error && err.name === "AbortError"
        ? `timeout tras ${CALLMEBOT_TIMEOUT_MS / 1000}s`
        : err instanceof Error
          ? err.message
          : String(err);
    console.error(`[callmebot] ${label}: fallido —`, reason);
  } finally {
    clearTimeout(timeout);
  }
}

// Envía al número central. Sin fallback: si faltan las credenciales centrales no se envía nada.
export async function sendWhatsAppNotification(message: string): Promise<void> {
  const phone = process.env.CALLMEBOT_PHONE_CENTRAL;
  const apiKey = process.env.CALLMEBOT_API_KEY_CENTRAL;

  if (!phone || !apiKey) {
    console.error(
      "[callmebot] central: no enviado — faltan variables de entorno:",
      [!phone && "CALLMEBOT_PHONE_CENTRAL", !apiKey && "CALLMEBOT_API_KEY_CENTRAL"].filter(Boolean).join(", ")
    );
    return;
  }

  await callMeBot(phone, apiKey, message, "central");
}

// Envía directamente al número personal de un asesor (requiere su API key registrada en CallMeBot).
export async function sendWhatsAppToPhone(
  phone: string,
  apiKey: string,
  message: string
): Promise<void> {
  await callMeBot(phone, apiKey, message, "asesor");
}
