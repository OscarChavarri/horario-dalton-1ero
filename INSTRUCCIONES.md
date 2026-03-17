# Guía de configuración — Horario Dalton 1ERO
### Actualización automática instantánea para los papás del salón

---

## Cómo funciona

```
Dalton envía correo (jueves 8pm)
        ↓  segundos después
Google Apps Script lo detecta
        ↓
Llama a Claude para filtrar y clasificar
        ↓
Publica en Netlify
        ↓
Todos ven el horario actualizado (link público)
```

**Tú no haces nada. Configuras una sola vez y corre solo para siempre.**

---

## PASO 1 — Subir el sitio a Netlify

1. Crear cuenta en **netlify.com** (gratis)
2. Dashboard → **"Add new site" → "Deploy manually"**
3. Arrastra el archivo `horario-dalton-deploy.zip`
4. Netlify da un link tipo `https://abc123.netlify.app`
   → En "Site settings → Site details" puedes cambiarlo a algo como `horario-dalton-danna`

---

## PASO 2 — Crear variables en Netlify

1. En tu sitio → **Site configuration → Environment variables → Add variable**
2. Crear **solo esta variable**:

   | Nombre | Valor |
   |--------|-------|
   | `UPDATE_TOKEN` | Cualquier contraseña que inventes, ej: `dalton2026` |

3. Clic **Save** → luego **Deploys → Trigger deploy → Deploy site**

---

## PASO 3 — Obtener API key de Anthropic

1. Ve a **console.anthropic.com** → crea cuenta si no tienes
2. **Settings → API Keys → Create Key**
3. Copia la key (empieza con `sk-ant-...`) — guárdala bien, solo se ve una vez
4. Costo real: ~$0.01 por semana con los correos del colegio

---

## PASO 4 — Configurar Google Apps Script

1. Ve a **script.google.com** con tu cuenta `oscarchavarric@gmail.com`
2. Clic en **"Nuevo proyecto"** → renómbralo "Horario Dalton 1ERO"
3. Borra el código que aparece y pega todo el contenido del archivo `Code.gs`
4. Edita las 3 líneas de configuración al inicio:

```javascript
const CONFIG = {
  NETLIFY_URL:   "https://TU-SITIO.netlify.app",  // ← tu URL real
  UPDATE_TOKEN:  "dalton2026",                      // ← el que creaste
  ANTHROPIC_KEY: "sk-ant-...",                      // ← tu API key
};
```

5. Guarda con **Ctrl+S**

---

## PASO 5 — Activar el monitor (1 clic)

1. En el selector de funciones (arriba), elige **`setupTrigger`**
2. Clic en **▶ Ejecutar**
3. Google pide autorización → **"Revisar permisos" → "Avanzado" → "Ir a Horario Dalton" → "Permitir"**
4. Espera ~10 segundos. Verás en los logs:

```
✅ Triggers configurados:
   • Instantáneo: se activa con cada correo nuevo
   • Fallback: cada 15 minutos
Ejecutando primera búsqueda ahora...
✅ Semana 2026-03-16 publicada — 4 cursos, 5 avisos
```

**¡Listo!** Ya está corriendo solo.

---

## Compartir el link

```
https://horario-dalton-danna.netlify.app
```

Comparte por WhatsApp del salón. Funciona en cualquier celular sin login.
Cuando llegue el correo de Dalton el jueves a las 8pm, en menos de 1 minuto
el horario ya está actualizado para todos.

---

## Si necesitas forzar una actualización manual

En script.google.com → elige `actualizarAhora` → ▶ Ejecutar

---

## Preguntas frecuentes

**¿Qué pasa con mis correos personales?**
El script solo lee correos de `dalton@sieweb.edu.pe`. No toca ningún otro correo.

**¿Es seguro poner mi API key en el script?**
Sí. El script vive en tu cuenta de Google, nadie más tiene acceso. Es exactamente
igual a guardar una contraseña en tu propio Google Drive.

**¿Cuánto cuesta realmente?**
- Netlify: **gratis** (plan gratuito suficiente)
- Google Apps Script: **gratis**
- Anthropic API: ~**$0.01/semana** (el colegio manda ~10 correos/semana, cada uno cuesta fracciones de centavo)

**¿Cómo veo si está funcionando?**
script.google.com → menú izquierdo → **Ejecuciones** → ves el historial completo con logs.

**¿Qué pasa si cambia el horario del colegio?**
Escríbeme en Claude y actualizo el archivo del horario. El script sigue funcionando igual.
