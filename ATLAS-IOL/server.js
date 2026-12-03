const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const API_URL = "https://api.iolinversiones.com";
let tokenIOL = null;
let venceToken = 0;

const archivos = {
  "/": { nombre: "index.html", tipo: "text/html; charset=utf-8" },
  "/styles.css": { nombre: "styles.css", tipo: "text/css; charset=utf-8" },
  "/app.js": { nombre: "app.js", tipo: "text/javascript; charset=utf-8" }
};

async function obtenerToken() {
  if (tokenIOL && Date.now() < venceToken) {
    return tokenIOL;
  }

  const respuesta = await fetch(`${API_URL}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "password",
      username: process.env.IOL_USERNAME,
      password: process.env.IOL_PASSWORD
    })
  });

  const resultado = await respuesta.json();

  if (!respuesta.ok || !resultado.data?.access_token) {
    throw new Error("IOL no autorizó el acceso. Revisa las credenciales.");
  }

  tokenIOL = resultado.data.access_token;
  venceToken = Date.now() +
    (Number(resultado.data.expires_in || 900) - 30) * 1000;

  return tokenIOL;
}

async function consultarGGAL() {
  const token = await obtenerToken();
  const url =
    `${API_URL}/broker/market-data/GGAL/quote?market=BCBA&term=T0`;

  const respuesta = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });

  const resultado = await respuesta.json();

  if (!respuesta.ok || !resultado.data) {
    throw new Error("IOL no pudo devolver la cotización de GGAL.");
  }

  return {
    simbolo: "GGAL",
    precio: Number(resultado.data.prices.current),
    variacion: Number(resultado.data.change.percent),
    actualizado: new Date().toISOString()
  };
}

function responderJSON(respuesta, codigo, datos) {
  respuesta.writeHead(codigo, {
    "Content-Type": "application/json; charset=utf-8"
  });
  respuesta.end(JSON.stringify(datos));
}

const servidor = http.createServer(async (solicitud, respuesta) => {
  const url = new URL(solicitud.url, "http://localhost");
  const ruta = url.pathname;

  if (solicitud.method !== "GET") {
    respuesta.writeHead(405);
    respuesta.end("Método no permitido");
    return;
  }

  if (ruta === "/api/estado") {
    responderJSON(respuesta, 200, {
      modo: "simulación",
      conexionIOL: "lista para consultar cotizaciones"
    });
    return;
  }

  if (ruta === "/api/cotizacion") {
    if (url.searchParams.get("simbolo") !== "GGAL") {
      responderJSON(respuesta, 400, {
        error: "Por ahora solo está habilitada la consulta de GGAL."
      });
      return;
    }

    try {
      const cotizacion = await consultarGGAL();
      responderJSON(respuesta, 200, cotizacion);
    } catch (error) {
      console.error(error.message);
      responderJSON(respuesta, 502, { error: error.message });
    }
    return;
  }

  const archivo = archivos[ruta];

  if (!archivo) {
    respuesta.writeHead(404);
    respuesta.end("No encontrado");
    return;
  }

  fs.readFile(path.join(__dirname, archivo.nombre), (error, contenido) => {
    if (error) {
      respuesta.writeHead(404);
      respuesta.end("No se encontró el archivo");
      return;
    }

    respuesta.writeHead(200, { "Content-Type": archivo.tipo });
    respuesta.end(contenido);
  });
});

servidor.listen(3000, "127.0.0.1", () => {
  console.log("ATLAS-IOL disponible en http://127.0.0.1:3000");
});