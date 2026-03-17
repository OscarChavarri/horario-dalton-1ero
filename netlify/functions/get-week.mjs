// netlify/functions/get-week.mjs
// Lee los datos de una semana desde Netlify Blobs (público, sin token)

import { getStore } from "@netlify/blobs";

export default async (req, context) => {
  const url = new URL(req.url);
  const weekKey = url.searchParams.get("week");

  if (!weekKey || !/^\d{4}-\d{2}-\d{2}$/.test(weekKey)) {
    return new Response(
      JSON.stringify({ error: "Param ?week=YYYY-MM-DD requerido" }),
      { status: 400, headers: corsHeaders() }
    );
  }

  try {
    const store = getStore("horario-semanas");
    const data = await store.get(weekKey, { type: "json" });

    if (!data) {
      return new Response(
        JSON.stringify({ found: false }),
        { status: 200, headers: corsHeaders() }
      );
    }

    return new Response(
      JSON.stringify({ found: true, data }),
      { status: 200, headers: corsHeaders() }
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e.message }),
      { status: 500, headers: corsHeaders() }
    );
  }
};

function corsHeaders() {
  return {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  };
}

export const config = { path: "/api/get-week" };
