// netlify/functions/save-week.mjs
// Guarda los datos de una semana en Netlify Blobs
// Solo acepta requests con el token secreto correcto

import { getStore } from "@netlify/blobs";

export default async (req, context) => {
  // Solo POST
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  // Verificar token de seguridad
  const auth = req.headers.get("x-update-token");
  if (auth !== process.env.UPDATE_TOKEN) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const body = await req.json();
    const { weekKey, data } = body;

    if (!weekKey || !data) {
      return new Response("Missing weekKey or data", { status: 400 });
    }

    // Validar formato YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekKey)) {
      return new Response("Invalid weekKey format", { status: 400 });
    }

    const store = getStore("horario-semanas");
    await store.setJSON(weekKey, {
      ...data,
      _savedAt: new Date().toISOString()
    });

    return new Response(
      JSON.stringify({ ok: true, weekKey, savedAt: new Date().toISOString() }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e.message }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};

export const config = { path: "/api/save-week" };
